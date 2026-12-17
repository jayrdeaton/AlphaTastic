import { useAutoPaperTheme } from '@rific/auto-paper'
import { Button, Pressable } from '@rific/feedback-press'
import { WELL_SHADOW } from '@tastic/hud/chrome'
import { useIsFocused } from 'expo-router'
import { JSX, memo, type Ref, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type LayoutChangeEvent, type LayoutRectangle, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { Text } from 'react-native-paper'
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { JUMBLE_GAME_ID } from '@/constants/games'
import { useGameHaptics } from '@/hooks/useGameHaptics'
import { usePackSelection } from '@/hooks/usePackSelection'
import { usePhysicalKeys } from '@/hooks/usePhysicalKeys'
import { usePuzzleOptions } from '@/hooks/usePuzzleOptions'
import { usePuzzleSlot } from '@/hooks/usePuzzleSlot'
import { useRecordPuzzleSolve } from '@/hooks/usePuzzleStats'
import { useSoundEffects } from '@/hooks/useSoundEffects'
import { KEYBOARD_SWEEP_DELAY_MS, PIECE_STAGGER_MS, SCENE_START_DELAY_MS, WORD_SWEEP_DELAY_MS } from '@/modes/shared/sceneReveal'
import { clearJumbleSlot, clearJumbleSlots, drawJumbleRound, dropJumbleTile, emptyJumbleSlots, isJumbleFull, isJumbleSolved, type JumblePuzzle, type JumbleRound, type JumbleSlots, nextOpenJumbleSlot, placeJumbleTile, revealJumbleLetter } from '@/utils/jumble'
import { createPlayClock } from '@/utils/playClock'
import { newPuzzleBoardId, puzzleShapeOf } from '@/utils/puzzleBoards'
import { turnDurationMs } from '@/utils/puzzleOptions'

import type { PuzzleTurnProps } from './PuzzlePnpRound'
import { formatClock, formatElapsed, PuzzleBoardFrame, type PuzzleHintHandle, PuzzleSolvedCelebration, PuzzleStopwatch, PuzzleTurnClock, PuzzleUnavailable, usePuzzleBoardCovered } from './PuzzleScreenParts'
import { SketchGlyph } from './SketchGlyph'
import { WipeIn } from './WipeIn'

const COLUMN_MAX_WIDTH = 480
const GUTTER = 16
const TILE_GAP = 6
const MAX_TILE = 46
const MIN_TILE = 26
const MIN_TILES_ACROSS = 7
// Long enough to see the word finished before the next one comes up.
const NEXT_WORD_DELAY_MS = 800
// Room around a tile for its shadow while it wipes in (WipeIn's bleed).
const TILE_SHADOW_BLEED = 8

type TileProps = { id: number; letter: string; size: number; disabled: boolean; onPress: (id: number) => void }

const PoolTile = memo(({ id, letter, size, disabled, onPress }: TileProps): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  return (
    <Pressable testID={`jumble-tile-${id}`} onPress={() => onPress(id)} disabled={disabled} accessibilityRole='button' accessibilityLabel={`Letter ${letter}`} style={[styles.tile, { width: size, height: size, backgroundColor: colors.surface }]}>
      <SketchGlyph letter={letter} size={size} color={colors.onSurface} />
    </Pressable>
  )
})
PoolTile.displayName = 'PoolTile'

// `target` is the blank the next letter goes into, or the one a dragged letter is over.
type SlotState = 'open' | 'target' | 'filled' | 'fixed' | 'solved' | 'wrong'
type SlotProps = { index: number; letter: string | null; state: SlotState; size: number; disabled: boolean; onPress: (index: number) => void }

const AnswerSlot = memo(({ index, letter, state, size, disabled, onPress }: SlotProps): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  const look = {
    open: { backgroundColor: 'transparent', borderColor: colors.outline, ink: colors.onSurface },
    target: { backgroundColor: colors.primaryContainer, borderColor: colors.primary, ink: colors.onPrimaryContainer },
    filled: { backgroundColor: colors.surface, borderColor: colors.primary, ink: colors.onSurface },
    fixed: { backgroundColor: colors.surfaceVariant, borderColor: colors.outline, ink: colors.onSurfaceVariant },
    solved: { backgroundColor: colors.success, borderColor: colors.success, ink: colors.onSuccess },
    wrong: { backgroundColor: colors.dangerContainer, borderColor: colors.danger, ink: colors.onDangerContainer }
  }[state]
  const label = letter ? `Answer letter ${index + 1}, ${letter}${state === 'fixed' ? ', fixed' : ''}` : `Answer letter ${index + 1}, empty`
  return (
    <Pressable testID={`jumble-slot-${index}`} onPress={() => onPress(index)} disabled={disabled} accessibilityRole='button' accessibilityLabel={label} accessibilityHint={letter ? 'Takes the letter back' : 'Puts the next letter here'} accessibilityState={{ disabled, selected: state === 'target' }} style={[styles.slot, { width: size, height: size, backgroundColor: look.backgroundColor, borderColor: look.borderColor }]}>
      {letter ? <SketchGlyph letter={letter} size={size - 4} color={look.ink} /> : null}
    </Pressable>
  )
})
AnswerSlot.displayName = 'AnswerSlot'

type Point = { x: number; y: number }
const ORIGIN: Point = { x: 0, y: 0 }
// Where each piece was laid out, each relative to its parent, as onLayout gives it.
type Frames = { answer: Point; rows: Point[]; slots: LayoutRectangle[]; pool: Point; tiles: Record<number, LayoutRectangle> }
const centerOf = (parent: Point, box: LayoutRectangle | undefined): Point | null => (box ? { x: parent.x + box.x + box.width / 2, y: parent.y + box.y + box.height / 2 } : null)

// How far a finger moves before a press turns into a drag.
const DRAG_MIN_DISTANCE = 8
// How far past a blank's edge a dragged letter still lands in it.
const DROP_REACH = 10
// A press this soon after a drop is the drop's own (the web clicks at pointer-up), not a tap.
const DROP_PRESS_GUARD_MS = 300
// A letter follows the finger a little larger, picked up off the board.
const LIFTED_SCALE = 1.12

type DragHandlers = { pickUp: (start: Point, at: Point) => boolean; move: (at: Point) => void; drop: () => void; cancel: () => void }

// The drag that moves a letter into any blank (Jay, 2026-12-17: filling them only in order kept a word
// worked out from going in first). One pan over the whole board, so a tap still reaches the tile or blank
// under it, and the finger's place comes in the board's own coordinates. Its state lives in an object, as
// Word Search's does (WordSearchGrid's createSelectionPan): the worklets Babel plugin copies the variables
// a gesture callback closes over, even with runOnJS, and a new gesture would have to be attached again, so
// the board hands it new handlers instead. Where the finger went down is kept from onBegin: Gesture Handler
// starts a pan's translation over as it takes hold (on the web and Android), so at onStart it can't say how
// far the finger has come (a drag in the web preview picked up nothing, or the wrong letter).
const createLetterDrag = (enabled: boolean) => {
  const drag: { handlers: DragHandlers | null; active: boolean; down: Point } = { handlers: null, active: false, down: { x: 0, y: 0 } }
  const setHandlers = (handlers: DragHandlers) => {
    drag.handlers = handlers
  }
  const gesture = Gesture.Pan()
    .runOnJS(true)
    .enabled(enabled)
    .maxPointers(1)
    .minDistance(DRAG_MIN_DISTANCE)
    .shouldCancelWhenOutside(false)
    .onBegin(({ x, y }) => {
      drag.down = { x, y }
    })
    .onStart(({ x, y }) => {
      drag.active = drag.handlers?.pickUp(drag.down, { x, y }) ?? false
    })
    .onUpdate(({ x, y }) => {
      if (drag.active) drag.handlers?.move({ x, y })
    })
    .onFinalize((_event, success) => {
      if (!drag.active) return
      drag.active = false
      if (success) drag.handlers?.drop()
      else drag.handlers?.cancel()
    })
  return { gesture, setHandlers }
}

// The letter under the finger, drawn over the board while it's dragged.
const LiftedTile = ({ letter, size, x, y }: { letter: string; size: number; x: SharedValue<number>; y: SharedValue<number> }): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  const follow = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: LIFTED_SCALE }] }))
  return (
    <Animated.View testID='jumble-lifted' pointerEvents='none' accessibilityElementsHidden importantForAccessibility='no-hide-descendants' style={[styles.tile, styles.lifted, { width: size, height: size, backgroundColor: colors.surface }, follow]}>
      <SketchGlyph letter={letter} size={size} color={colors.onSurface} />
    </Animated.View>
  )
}

// The letters placed on an answer and the ones Hint fixed there, for the saved puzzle.
type WordProgress = { slots: JumbleSlots; locked: number[] }

// `initial` is the answer as it was left, on a saved puzzle picked back up. `ref` hands the top pill's
// Hint its reveal (PuzzleHintHandle); it's off in a Pass & Play turn, where revealing letter after letter
// would win the race.
type JumbleBoardProps = { puzzle: JumblePuzzle; initial?: WordProgress; frozen: boolean; entrance: boolean; onSolved: () => void; onHint: () => void; onProgress?: (progress: WordProgress) => void; ref?: Ref<PuzzleHintHandle> }

// A letter being dragged, from the pool (`from` null) or from the blank it was placed in.
type Drag = { tileId: number; from: number | null }

// One scrambled answer. Keyed on the word, so each starts clean (or as it was left). The round's first
// answer on the board (`entrance`) comes in with the opening sweep (sceneReveal.ts): Clear and the tiles
// first, left to right, then each word's blanks; the answers after it come up as they are.
//
// A letter goes into the highlighted blank: the first open one, or one the player tapped, after which
// they fill on from there (Jay, 2026-12-17). Or it's dragged into any blank, a letter already there going
// where the dragged one came from, and a placed letter dragged off the answer goes back to the pool.
const JumbleBoard = ({ puzzle, initial, frozen, entrance, onSolved, onHint, onProgress, ref }: JumbleBoardProps): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  const window = useWindowDimensions()
  const focused = useIsFocused()
  const covered = usePuzzleBoardCovered()
  const { wrongGuess, pickUp } = useGameHaptics()
  const { playWrong } = useSoundEffects()
  const [slots, setSlots] = useState<JumbleSlots>(() => initial?.slots ?? emptyJumbleSlots(puzzle))
  const [locked, setLocked] = useState<number[]>(() => initial?.locked ?? [])
  // The blank the player last tapped or filled: the next letter goes there, or into the next open one.
  const [chosen, setChosen] = useState<number | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  // The same, current the moment it's picked up: a quick drop can come before the board renders it.
  const dragging = useRef<Drag | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  // The blanks letters went into, the latest last, so Backspace takes back the last one placed.
  const placed = useRef<number[]>([])
  const droppedAt = useRef(0)
  const frames = useRef<Frames>({ answer: ORIGIN, rows: [], slots: [], pool: ORIGIN, tiles: {} })
  // Where the finger holds the dragged letter, from its top left corner.
  const grab = useRef<Point>(ORIGIN)
  const liftedX = useSharedValue(0)
  const liftedY = useSharedValue(0)
  const solved = isJumbleSolved(puzzle, slots)
  const wrong = isJumbleFull(slots) && !solved
  const disabled = frozen || solved
  const target = disabled ? null : chosen !== null && slots[chosen] === null ? chosen : nextOpenJumbleSlot(slots, chosen ?? slots.length - 1)

  useEffect(() => {
    onProgress?.({ slots, locked })
  }, [slots, locked, onProgress])

  const commit = useCallback(
    (next: JumbleSlots) => {
      setSlots(next)
      if (!isJumbleFull(next)) return
      if (isJumbleSolved(puzzle, next)) {
        onSolved()
        return
      }
      wrongGuess()
      playWrong()
    },
    [puzzle, onSolved, wrongGuess, playWrong]
  )
  const notePlaced = (index: number) => {
    placed.current = [...placed.current.filter((i) => i !== index), index]
  }
  const takeBack = (index: number) => {
    placed.current = placed.current.filter((i) => i !== index)
    setSlots(clearJumbleSlot(slots, index))
    setChosen(index)
  }
  const justDropped = () => Date.now() - droppedAt.current < DROP_PRESS_GUARD_MS

  const place = (tileId: number) => {
    const next = placeJumbleTile(slots, tileId, target)
    if (next === slots) return
    const index = next.findIndex((slot, i) => slot !== slots[i])
    notePlaced(index)
    setChosen(index)
    commit(next)
  }
  const handleTile = (id: number) => {
    if (!justDropped()) place(id)
  }
  const handleSlot = (index: number) => {
    if (justDropped() || locked.includes(index)) return
    if (slots[index] === null) setChosen(index)
    else takeBack(index)
  }
  const handleLetter = (letter: string) => {
    const tile = puzzle.tiles.find((candidate) => candidate.letter === letter && !slots.includes(candidate.id))
    if (tile) place(tile.id)
  }
  const handleBackspace = () => {
    const erasable = (index: number) => slots[index] !== null && !locked.includes(index)
    const index = placed.current.findLast(erasable) ?? slots.findLastIndex((_slot, i) => erasable(i))
    if (index >= 0) takeBack(index)
  }
  usePhysicalKeys(focused && !covered && !disabled, handleLetter, handleBackspace)
  const handleClear = () => {
    placed.current = []
    setChosen(null)
    setSlots(clearJumbleSlots(slots, locked))
  }

  const handleHint = () => {
    if (disabled) return
    const reveal = revealJumbleLetter(puzzle, slots)
    if (!reveal) return
    onHint()
    setLocked((current) => [...current, reveal.index])
    commit(reveal.slots)
  }
  useImperativeHandle(ref, () => ({ reveal: handleHint }))

  const available = Math.min(window.width, COLUMN_MAX_WIDTH) - GUTTER * 2
  const across = Math.max(MIN_TILES_ACROSS, ...puzzle.words.map((word) => word.length))
  const size = Math.max(MIN_TILE, Math.min(MAX_TILE, Math.floor((available - TILE_GAP * (across - 1)) / across)))
  const wordStarts = puzzle.words.map((_word, i) => puzzle.words.slice(0, i).join('').length)
  const wordOf = puzzle.words.flatMap((word, wordIndex) => [...word].map(() => wordIndex))

  // Where each blank and tile sits on the board, from the layouts reported as it's laid out.
  const slotCenter = (index: number) => centerOf({ x: frames.current.answer.x + (frames.current.rows[wordOf[index]]?.x ?? 0), y: frames.current.answer.y + (frames.current.rows[wordOf[index]]?.y ?? 0) }, frames.current.slots[index])
  const tileCenter = (id: number) => centerOf(frames.current.pool, frames.current.tiles[id])
  const isOver = (point: Point, center: Point | null, reach: number) => center !== null && Math.abs(point.x - center.x) <= reach && Math.abs(point.y - center.y) <= reach
  // The blank a dragged letter would land in: the nearest within reach of the letter's middle.
  const blankUnder = (point: Point): number | null => {
    let best: number | null = null
    let bestDistance = Infinity
    for (let index = 0; index < slots.length; index++) {
      const center = slotCenter(index)
      if (!center || locked.includes(index) || !isOver(point, center, size / 2 + TILE_GAP / 2 + DROP_REACH)) continue
      const distance = Math.hypot(point.x - center.x, point.y - center.y)
      if (distance < bestDistance) {
        best = index
        bestDistance = distance
      }
    }
    return best
  }
  const liftedCenter = (): Point => ({ x: liftedX.value + size / 2, y: liftedY.value + size / 2 })
  const follow = (at: Point) => {
    liftedX.value = at.x - grab.current.x
    liftedY.value = at.y - grab.current.y
  }
  const finishDrag = () => {
    droppedAt.current = Date.now()
    dragging.current = null
    setDrag(null)
    setHover(null)
  }

  const { gesture, setHandlers } = useMemo(() => createLetterDrag(!disabled), [disabled])
  // The board's latest state, for the drag that's under way: the gesture stays, as Word Search's does.
  useLayoutEffect(() =>
    setHandlers({
      pickUp: (start, at) => {
        const tile = puzzle.tiles.find(({ id }) => !slots.includes(id) && isOver(start, tileCenter(id), size / 2))
        const from = tile ? null : slots.findIndex((slot, index) => slot !== null && !locked.includes(index) && isOver(start, slotCenter(index), size / 2))
        const tileId = tile ? tile.id : from !== null && from >= 0 ? slots[from] : null
        const center = tile ? tileCenter(tile.id) : from !== null && from >= 0 ? slotCenter(from) : null
        if (tileId === null || !center) return false
        grab.current = { x: start.x - (center.x - size / 2), y: start.y - (center.y - size / 2) }
        follow(at)
        pickUp()
        dragging.current = { tileId, from: tile ? null : from }
        setDrag(dragging.current)
        setHover(null)
        return true
      },
      move: (at) => {
        follow(at)
        const over = blankUnder(liftedCenter())
        if (over !== hover) setHover(over)
      },
      drop: () => {
        const dropped = dragging.current
        const over = blankUnder(liftedCenter())
        finishDrag()
        if (!dropped) return
        if (over !== null) {
          const next = dropJumbleTile(slots, dropped.tileId, over, locked)
          if (next === slots) return
          notePlaced(over)
          if (dropped.from !== null && next[dropped.from] !== null) notePlaced(dropped.from)
          commit(next)
        } else if (dropped.from !== null) takeBack(dropped.from)
      },
      cancel: finishDrag
    })
  )

  const letterOfTile = (id: number | null) => puzzle.tiles.find((tile) => tile.id === id)?.letter ?? null
  const slotState = (index: number): SlotState => {
    if (solved) return 'solved'
    const shown = drag?.from === index ? null : slots[index]
    if (index === (drag ? hover : target)) return 'target'
    if (shown === null) return 'open'
    if (locked.includes(index)) return 'fixed'
    return wrong ? 'wrong' : 'filled'
  }

  return (
    <GestureDetector gesture={gesture}>
      <View testID='jumble-board' style={styles.board}>
        <View
          testID='jumble-answer'
          style={styles.answer}
          onLayout={({ nativeEvent }: LayoutChangeEvent) => {
            frames.current.answer = nativeEvent.layout
          }}
        >
          {puzzle.words.map((word, wordIndex) => (
            <View
              key={wordStarts[wordIndex]}
              testID={`jumble-word-${wordIndex}`}
              style={styles.tileRow}
              onLayout={({ nativeEvent }: LayoutChangeEvent) => {
                frames.current.rows[wordIndex] = nativeEvent.layout
              }}
            >
              {[...word].map((_letter, offset) => {
                const index = wordStarts[wordIndex] + offset
                return (
                  <WipeIn
                    key={index}
                    testID={`jumble-slot-box-${index}`}
                    enabled={entrance}
                    delayMs={WORD_SWEEP_DELAY_MS + offset * PIECE_STAGGER_MS}
                    onLayout={({ nativeEvent }: LayoutChangeEvent) => {
                      frames.current.slots[index] = nativeEvent.layout
                    }}
                  >
                    <AnswerSlot index={index} letter={drag?.from === index ? null : letterOfTile(slots[index])} state={slotState(index)} size={size} disabled={disabled || locked.includes(index)} onPress={handleSlot} />
                  </WipeIn>
                )
              })}
            </View>
          ))}
        </View>
        <Text testID='jumble-status' variant='bodyMedium' style={[styles.status, styles.centerText, { color: colors.danger }]}>
          {wrong ? 'Not quite. Tap a letter to take it back.' : ' '}
        </Text>
        {/* The wipe holds each tile's place, placed or not, so a tile taken back doesn't wipe in again. */}
        <View
          testID='jumble-pool'
          style={styles.pool}
          onLayout={({ nativeEvent }: LayoutChangeEvent) => {
            frames.current.pool = nativeEvent.layout
          }}
        >
          {puzzle.tiles.map((tile, order) => (
            <WipeIn
              key={tile.id}
              testID={`jumble-tile-box-${tile.id}`}
              enabled={entrance}
              delayMs={KEYBOARD_SWEEP_DELAY_MS + order * PIECE_STAGGER_MS}
              bleed={TILE_SHADOW_BLEED}
              onLayout={({ nativeEvent }: LayoutChangeEvent) => {
                frames.current.tiles[tile.id] = nativeEvent.layout
              }}
            >
              {slots.includes(tile.id) || drag?.tileId === tile.id ? <View style={{ width: size, height: size }} /> : <PoolTile id={tile.id} letter={tile.letter} size={size} disabled={disabled} onPress={handleTile} />}
            </WipeIn>
          ))}
        </View>
        <WipeIn enabled={entrance} delayMs={KEYBOARD_SWEEP_DELAY_MS} style={styles.actions}>
          <Button mode='outlined' icon='backspace-outline' onPress={handleClear} disabled={disabled || slots.every((slot, i) => slot === null || locked.includes(i))}>
            Clear
          </Button>
        </WipeIn>
        {drag ? <LiftedTile letter={letterOfTile(drag.tileId) ?? ''} size={size} x={liftedX} y={liftedY} /> : null}
      </View>
    </GestureDetector>
  )
}

// The round on the board, and the settings it was drawn with (saved with it).
type Game = { id: string; round: JumbleRound | null; options: Record<string, string> }
// The answer on the board as it stands, by its place in the round.
type BoardWord = WordProgress & { index: number }

// A prototype: a run of scrambled answers from one of the active player's packs. Their settings say how
// many and how long (see jumble.ts). It's saved as it's played (usePuzzleSlot): leaving keeps it, the
// answer on the board as it was, and the next board picks it back up.
//
// A Pass & Play turn (`turn`, see PuzzlePnpRound) is a race: a point for every answer unscrambled before
// the turn player's timer runs out, and unscrambling them all ends it early.
export const JumbleScreen = ({ turn }: { turn?: PuzzleTurnProps } = {}): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  const insets = useSafeAreaInsets()
  const { selectedPackKeys } = usePackSelection()
  const { options } = usePuzzleOptions(JUMBLE_GAME_ID)
  const { correctGuess, win } = useGameHaptics()
  const { playCorrect, playWin } = useSoundEffects()
  const recordSolve = useRecordPuzzleSolve(JUMBLE_GAME_ID)
  const slot = usePuzzleSlot(JUMBLE_GAME_ID, !turn)
  const draw = useCallback((): Game => ({ id: newPuzzleBoardId(), round: drawJumbleRound(selectedPackKeys, options), options: puzzleShapeOf(options) }), [selectedPackKeys, options])
  // The player's waiting puzzle, if there's one to pick back up (never in a Pass & Play turn).
  const [saved] = useState(() => slot.pickUp(options, selectedPackKeys))
  const [game, setGame] = useState<Game>(() => (saved ? { id: saved.id, round: saved.progress.round, options: saved.options } : draw()))
  const [index, setIndex] = useState(() => saved?.progress.index ?? 0)
  const [hints, setHints] = useState(() => saved?.hints ?? 0)
  // Whether Hint has shown the answer on the board's clue: the first Hint on an answer with one (Jay,
  // 2026-12-16), hidden again as the next answer comes up. Always shown in a Pass & Play turn, which has no
  // Hint.
  const [clueShown, setClueShown] = useState(() => saved?.progress.clueShown ?? false)
  // The same count, current the moment a hint is taken: a hint that places the last letter solves the
  // puzzle in the same press, before the state above has caught up, and the stats must count it.
  const hintsRef = useRef(hints)
  const [advancing, setAdvancing] = useState(false)
  const [elapsedMs, setElapsedMs] = useState<number | null>(null)
  // The solve's time, only while the board is in front of the player (PuzzleStopwatch).
  const [stopwatch] = useState(() => createPlayClock(saved?.elapsedMs))
  const [solvedCount, setSolvedCount] = useState(() => saved?.progress.index ?? 0)
  const [turnOver, setTurnOver] = useState(false)
  const remainingRef = useRef(turnDurationMs(options))
  // The answer on the board as the board reports it, and how a saved one was left (its first board).
  const [word, setWord] = useState<BoardWord | null>(() => (saved ? { index: saved.progress.index, slots: saved.progress.slots, locked: saved.progress.locked } : null))
  // The answer the round opened on (its first, or where a saved one was left), the one that comes in with
  // the opening sweep. Answers only move forward, so it's the only one at that place.
  const [openingIndex, setOpeningIndex] = useState(index)
  const [resumedWord] = useState(word)
  const { round } = game
  const total = round?.puzzles.length ?? 0

  useEffect(() => {
    if (!advancing) return
    const timeout = setTimeout(() => {
      setIndex((current) => current + 1)
      setClueShown(false)
      setAdvancing(false)
    }, NEXT_WORD_DELAY_MS)
    return () => clearTimeout(timeout)
  }, [advancing])

  const newRound = useCallback(() => {
    setGame(draw())
    setWord(null)
    setIndex(0)
    setOpeningIndex(0)
    setClueShown(false)
    setHints(0)
    hintsRef.current = 0
    setAdvancing(false)
    setElapsedMs(null)
    stopwatch.reset()
    setSolvedCount(0)
  }, [draw, stopwatch])

  const endTurn = useCallback(
    (points: number, summary: string, detail?: string) => {
      if (!turn || turnOver) return
      setTurnOver(true)
      turn.onEnd({ points, summary, detail })
    },
    [turn, turnOver]
  )
  const handleSolved = useCallback(() => {
    setSolvedCount((count) => count + 1)
    if (index < total - 1) {
      correctGuess()
      playCorrect()
      setAdvancing(true)
      return
    }
    win()
    playWin()
    if (turn) {
      endTurn(total, `unscrambled all ${total} with ${formatClock(remainingRef.current)} to spare`)
      return
    }
    const elapsed = stopwatch.elapsedMs()
    recordSolve(elapsed, hintsRef.current)
    slot.clear(game.id)
    setElapsedMs(elapsed)
  }, [index, total, stopwatch, correctGuess, playCorrect, turn, endTurn, win, playWin, recordSolve, slot, game.id])
  // Time's up: the answer on the board, unless it was just unscrambled, is shown with the score.
  const handleTimeUp = useCallback(() => {
    const unfinished = !advancing ? round?.puzzles[index] : undefined
    endTurn(solvedCount, `unscrambled ${solvedCount} of ${total}`, unfinished ? `The last one was ${unfinished.answer}.` : undefined)
  }, [advancing, round, index, solvedCount, total, endTurn])
  const handleHint = useCallback(() => {
    hintsRef.current += 1
    setHints((count) => count + 1)
  }, [])
  // Hint: the clue first, on an answer with one, then a letter, which the answer on the board carries out.
  const boardRef = useRef<PuzzleHintHandle>(null)
  const clueHidden = !turn && Boolean(round?.puzzles[index]?.hint) && !clueShown
  const takeHint = useCallback(() => {
    if (!clueHidden) {
      boardRef.current?.reveal()
      return
    }
    setClueShown(true)
    handleHint()
  }, [clueHidden, handleHint])
  const handleProgress = useCallback((progress: WordProgress) => setWord({ index, ...progress }), [index])

  // Kept as it's played, until it's solved. An answer just unscrambled is saved as the next one, untouched,
  // so a puzzle picked back up never comes back on an answer already done.
  useEffect(() => {
    const puzzle = round?.puzzles[index]
    if (!round || !puzzle || elapsedMs !== null) return
    const next = advancing ? index + 1 : index
    const current = !advancing && word?.index === index ? word : null
    if (next >= total) return
    const progress = { round, index: next, slots: current?.slots ?? emptyJumbleSlots(round.puzzles[next]), locked: current?.locked ?? [], clueShown: !advancing && clueShown }
    slot.keep({ id: game.id, options: game.options, elapsedMs: stopwatch.elapsedMs(), hints, progress })
  }, [slot, game, round, index, advancing, word, total, hints, clueShown, elapsedMs, stopwatch])
  const keepTime = useCallback((ms: number) => slot.keepTime(game.id, ms), [slot, game.id])

  // Every answer's theme, so the header holds the tallest one's room for the whole round and the board
  // never moves from one answer to the next (PuzzleInfoRow's reserveFor).
  const themes = useMemo(() => round?.puzzles.map(({ difficultyTier, hint }) => ({ difficultyTier, hint })), [round])
  const message = useMemo(() => {
    const help = hints === 0 ? '' : hints === 1 ? ' with 1 hint' : ` with ${hints} hints`
    return `You unscrambled all ${total}${help} in ${formatElapsed(elapsedMs ?? 0)}.`
  }, [hints, total, elapsedMs])

  if (!round) return <PuzzleUnavailable message='None of your selected packs has enough answers of the right length.' onShown={turn?.onUnavailable} />

  const puzzle = round.puzzles[index]
  return (
    <PuzzleBoardFrame boardId={game.id} difficultyTier={puzzle.difficultyTier} packLabel={round.packLabel} hint={puzzle.hint} clueShown={!clueHidden} reserveFor={themes} onHint={turn ? undefined : takeHint} hintDisabled={advancing || elapsedMs !== null} hintAccessibilityHint={clueHidden ? 'Shows the clue' : 'Puts one right letter in place'}>
      <View style={[styles.body, { paddingBottom: insets.bottom + GUTTER }]}>
        {turn ? <PuzzleTurnClock durationMs={turnDurationMs(options)} running={!turnOver} onTimeUp={handleTimeUp} remainingRef={remainingRef} /> : null}
        <WipeIn key={game.id} delayMs={SCENE_START_DELAY_MS}>
          <Text testID='jumble-progress' variant='labelLarge' style={[styles.centerText, { color: colors.onSurfaceVariant }]}>
            Answer {index + 1} of {total}
          </Text>
        </WipeIn>
        <JumbleBoard key={`${game.id}:${index}`} ref={turn ? undefined : boardRef} entrance={index === openingIndex} puzzle={puzzle} initial={resumedWord?.index === index && game.id === saved?.id ? resumedWord : undefined} frozen={advancing || elapsedMs !== null || turnOver} onSolved={handleSolved} onHint={handleHint} onProgress={turn ? undefined : handleProgress} />
      </View>
      <PuzzleStopwatch clock={stopwatch} running={elapsedMs === null && !turnOver} onStop={keepTime} />
      {elapsedMs !== null ? <PuzzleSolvedCelebration message={message} onNext={newRound} /> : null}
    </PuzzleBoardFrame>
  )
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 12, justifyContent: 'center' },
  answer: { gap: TILE_GAP + 4 },
  board: { alignItems: 'center', alignSelf: 'stretch', gap: 20 },
  body: { flex: 1, gap: 12, justifyContent: 'center', paddingHorizontal: GUTTER },
  centerText: { textAlign: 'center' },
  lifted: { boxShadow: '0 6px 14px rgba(0, 0, 0, 0.35)', left: 0, position: 'absolute', top: 0 },
  pool: { flexDirection: 'row', flexWrap: 'wrap', gap: TILE_GAP, justifyContent: 'center' },
  slot: { alignItems: 'center', borderRadius: 8, borderWidth: 2, justifyContent: 'center' },
  status: { minHeight: 20 },
  tile: { alignItems: 'center', borderRadius: 8, boxShadow: WELL_SHADOW, justifyContent: 'center' },
  tileRow: { flexDirection: 'row', gap: TILE_GAP, justifyContent: 'center' }
})
