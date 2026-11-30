import { useAutoPaperTheme } from '@rific/auto-paper'
import { Button, Pressable } from '@rific/feedback-press'
import { WELL_SHADOW } from '@tastic/hud/chrome'
import { useIsFocused } from 'expo-router'
import { JSX, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { Text } from 'react-native-paper'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { JUMBLE_GAME_ID } from '@/constants/games'
import { useGameHaptics } from '@/hooks/useGameHaptics'
import { usePackSelection } from '@/hooks/usePackSelection'
import { usePhysicalKeys } from '@/hooks/usePhysicalKeys'
import { usePuzzleOptions } from '@/hooks/usePuzzleOptions'
import { useRecordPuzzleSolve } from '@/hooks/usePuzzleStats'
import { useSoundEffects } from '@/hooks/useSoundEffects'
import { clearJumbleSlot, clearJumbleSlots, drawJumbleRound, emptyJumbleSlots, isJumbleFull, isJumbleSolved, type JumblePuzzle, type JumbleRound, type JumbleSlots, placeJumbleTile, revealJumbleLetter } from '@/utils/jumble'
import { createPlayClock } from '@/utils/playClock'
import { turnDurationMs } from '@/utils/puzzleOptions'

import type { PuzzleTurnProps } from './PuzzlePnpRound'
import { formatClock, formatElapsed, PuzzleBoardFrame, PuzzleSolvedCelebration, PuzzleStopwatch, PuzzleTurnClock, PuzzleUnavailable, usePuzzleSettingsOpen } from './PuzzleScreenParts'
import { SketchGlyph } from './SketchGlyph'

const COLUMN_MAX_WIDTH = 480
const GUTTER = 16
const TILE_GAP = 6
const MAX_TILE = 46
const MIN_TILE = 26
const MIN_TILES_ACROSS = 7
// Long enough to see the word finished before the next one comes up.
const NEXT_WORD_DELAY_MS = 800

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

type SlotState = 'open' | 'filled' | 'fixed' | 'solved' | 'wrong'
type SlotProps = { index: number; letter: string | null; state: SlotState; size: number; disabled: boolean; onPress: (index: number) => void }

const AnswerSlot = memo(({ index, letter, state, size, disabled, onPress }: SlotProps): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  const look = {
    open: { backgroundColor: 'transparent', borderColor: colors.outline, ink: colors.onSurface },
    filled: { backgroundColor: colors.surface, borderColor: colors.primary, ink: colors.onSurface },
    fixed: { backgroundColor: colors.surfaceVariant, borderColor: colors.outline, ink: colors.onSurfaceVariant },
    solved: { backgroundColor: colors.success, borderColor: colors.success, ink: colors.onSuccess },
    wrong: { backgroundColor: colors.dangerContainer, borderColor: colors.danger, ink: colors.onDangerContainer }
  }[state]
  return (
    <Pressable testID={`jumble-slot-${index}`} onPress={() => onPress(index)} disabled={disabled || letter === null} accessibilityRole='button' accessibilityLabel={letter ? `Answer letter ${index + 1}, ${letter}` : `Answer letter ${index + 1}, empty`} style={[styles.slot, { width: size, height: size, backgroundColor: look.backgroundColor, borderColor: look.borderColor }]}>
      {letter ? <SketchGlyph letter={letter} size={size - 4} color={look.ink} /> : null}
    </Pressable>
  )
})
AnswerSlot.displayName = 'AnswerSlot'

// `canReveal` is false in a Pass & Play turn: revealing letter after letter would win the race.
type JumbleBoardProps = { puzzle: JumblePuzzle; frozen: boolean; canReveal: boolean; onSolved: () => void; onHint: () => void }

// One scrambled answer. Keyed on the word, so each starts clean.
const JumbleBoard = ({ puzzle, frozen, canReveal, onSolved, onHint }: JumbleBoardProps): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  const window = useWindowDimensions()
  const focused = useIsFocused()
  const settingsOpen = usePuzzleSettingsOpen()
  const { wrongGuess } = useGameHaptics()
  const { playWrong } = useSoundEffects()
  const [slots, setSlots] = useState<JumbleSlots>(() => emptyJumbleSlots(puzzle))
  const [locked, setLocked] = useState<number[]>([])
  const solved = isJumbleSolved(puzzle, slots)
  const wrong = isJumbleFull(slots) && !solved
  const disabled = frozen || solved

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

  const handleTile = useCallback((id: number) => commit(placeJumbleTile(slots, id)), [commit, slots])
  const handleSlot = useCallback(
    (index: number) => {
      if (!locked.includes(index)) setSlots(clearJumbleSlot(slots, index))
    },
    [locked, slots]
  )
  const handleLetter = useCallback(
    (letter: string) => {
      const tile = puzzle.tiles.find((candidate) => candidate.letter === letter && !slots.includes(candidate.id))
      if (tile) commit(placeJumbleTile(slots, tile.id))
    },
    [puzzle, slots, commit]
  )
  const handleBackspace = useCallback(() => {
    const index = slots.findLastIndex((slot, i) => slot !== null && !locked.includes(i))
    if (index >= 0) setSlots(clearJumbleSlot(slots, index))
  }, [slots, locked])
  usePhysicalKeys(focused && !settingsOpen && !disabled, handleLetter, handleBackspace)

  const handleHint = () => {
    const reveal = revealJumbleLetter(puzzle, slots)
    if (!reveal) return
    onHint()
    setLocked((current) => [...current, reveal.index])
    commit(reveal.slots)
  }

  const letterAt = (index: number) => puzzle.tiles.find((tile) => tile.id === slots[index])?.letter ?? null
  const slotState = (index: number): SlotState => {
    if (solved) return 'solved'
    if (slots[index] === null) return 'open'
    if (locked.includes(index)) return 'fixed'
    return wrong ? 'wrong' : 'filled'
  }

  const available = Math.min(window.width, COLUMN_MAX_WIDTH) - GUTTER * 2
  const across = Math.max(MIN_TILES_ACROSS, ...puzzle.words.map((word) => word.length))
  const size = Math.max(MIN_TILE, Math.min(MAX_TILE, Math.floor((available - TILE_GAP * (across - 1)) / across)))
  const wordStarts = puzzle.words.map((_word, i) => puzzle.words.slice(0, i).join('').length)

  return (
    <View style={styles.board}>
      <View style={styles.answer}>
        {puzzle.words.map((word, wordIndex) => (
          <View key={wordStarts[wordIndex]} style={styles.tileRow}>
            {[...word].map((_letter, offset) => {
              const index = wordStarts[wordIndex] + offset
              return <AnswerSlot key={index} index={index} letter={letterAt(index)} state={slotState(index)} size={size} disabled={disabled || locked.includes(index)} onPress={handleSlot} />
            })}
          </View>
        ))}
      </View>
      <Text testID='jumble-status' variant='bodyMedium' style={[styles.status, styles.centerText, { color: colors.danger }]}>
        {wrong ? 'Not quite. Tap a letter to take it back.' : ' '}
      </Text>
      <View style={styles.pool}>{puzzle.tiles.map((tile) => (slots.includes(tile.id) ? <View key={tile.id} style={{ width: size, height: size }} /> : <PoolTile key={tile.id} id={tile.id} letter={tile.letter} size={size} disabled={disabled} onPress={handleTile} />))}</View>
      <View style={styles.actions}>
        {canReveal ? (
          <Button mode='outlined' icon='format-letter-case' onPress={handleHint} disabled={disabled}>
            Reveal Letter
          </Button>
        ) : null}
        <Button mode='outlined' icon='backspace-outline' onPress={() => setSlots(clearJumbleSlots(slots, locked))} disabled={disabled || slots.every((slot, i) => slot === null || locked.includes(i))}>
          Clear
        </Button>
      </View>
    </View>
  )
}

type Game = { round: JumbleRound | null; startedAt: number }

// A prototype: a run of scrambled answers from one of the active player's packs. Their settings say how
// many and how long (see jumble.ts). Nothing is saved yet, and it adds to no stats.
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
  const draw = useCallback((): Game => ({ round: drawJumbleRound(selectedPackKeys, options), startedAt: Date.now() }), [selectedPackKeys, options])
  const [game, setGame] = useState(draw)
  const [index, setIndex] = useState(0)
  const [hints, setHints] = useState(0)
  // The same count, current the moment a hint is taken: a hint that places the last letter solves the
  // puzzle in the same press, before the state above has caught up, and the stats must count it.
  const hintsRef = useRef(0)
  // Hangman's Hint pill: the pack, then each answer's clue, once pressed (it stays open for the round).
  const [clueShown, setClueShown] = useState(false)
  const [advancing, setAdvancing] = useState(false)
  const [elapsedMs, setElapsedMs] = useState<number | null>(null)
  // The solve's time, only while the board is in front of the player (PuzzleStopwatch).
  const [stopwatch] = useState(createPlayClock)
  const [solvedCount, setSolvedCount] = useState(0)
  const [turnOver, setTurnOver] = useState(false)
  const remainingRef = useRef(turnDurationMs(options))
  const { round, startedAt } = game
  const total = round?.puzzles.length ?? 0

  useEffect(() => {
    if (!advancing) return
    const timeout = setTimeout(() => {
      setIndex((current) => current + 1)
      setAdvancing(false)
    }, NEXT_WORD_DELAY_MS)
    return () => clearTimeout(timeout)
  }, [advancing])

  const newRound = useCallback(() => {
    setGame(draw())
    setIndex(0)
    setHints(0)
    hintsRef.current = 0
    setClueShown(false)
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
    setElapsedMs(elapsed)
  }, [index, total, stopwatch, correctGuess, playCorrect, turn, endTurn, win, playWin, recordSolve])
  // Time's up: the answer on the board, unless it was just unscrambled, is shown with the score.
  const handleTimeUp = useCallback(() => {
    const unfinished = !advancing ? round?.puzzles[index] : undefined
    endTurn(solvedCount, `unscrambled ${solvedCount} of ${total}`, unfinished ? `The last one was ${unfinished.answer}.` : undefined)
  }, [advancing, round, index, solvedCount, total, endTurn])
  const handleHint = useCallback(() => {
    hintsRef.current += 1
    setHints((count) => count + 1)
  }, [])
  // Opening the clue is a hint too, as Hangman's is.
  const showClue = useCallback(() => {
    setClueShown(true)
    hintsRef.current += 1
    setHints((count) => count + 1)
  }, [])
  const message = useMemo(() => {
    const help = hints === 0 ? '' : hints === 1 ? ' with 1 hint' : ` with ${hints} hints`
    return `You unscrambled all ${total}${help} in ${formatElapsed(elapsedMs ?? 0)}.`
  }, [hints, total, elapsedMs])

  if (!round) return <PuzzleUnavailable message='None of your selected packs has enough answers of the right length.' onShown={turn?.onUnavailable} />

  const puzzle = round.puzzles[index]
  return (
    <PuzzleBoardFrame difficultyTier={puzzle.difficultyTier} packLabel={round.packLabel} hint={puzzle.hint} hintRevealed={clueShown} onRevealHint={showClue}>
      <View style={[styles.body, { paddingBottom: insets.bottom + GUTTER }]}>
        {turn ? <PuzzleTurnClock durationMs={turnDurationMs(options)} running={!turnOver} onTimeUp={handleTimeUp} remainingRef={remainingRef} /> : null}
        <Text testID='jumble-progress' variant='labelLarge' style={[styles.centerText, { color: colors.onSurfaceVariant }]}>
          Answer {index + 1} of {total}
        </Text>
        <JumbleBoard key={`${startedAt}:${puzzle.id}`} puzzle={puzzle} frozen={advancing || elapsedMs !== null || turnOver} canReveal={!turn} onSolved={handleSolved} onHint={handleHint} />
      </View>
      <PuzzleStopwatch clock={stopwatch} running={elapsedMs === null && !turnOver} />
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
  pool: { flexDirection: 'row', flexWrap: 'wrap', gap: TILE_GAP, justifyContent: 'center' },
  slot: { alignItems: 'center', borderRadius: 8, borderWidth: 2, justifyContent: 'center' },
  status: { minHeight: 20 },
  tile: { alignItems: 'center', borderRadius: 8, boxShadow: WELL_SHADOW, justifyContent: 'center' },
  tileRow: { flexDirection: 'row', gap: TILE_GAP, justifyContent: 'center' }
})
