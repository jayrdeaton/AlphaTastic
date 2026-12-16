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
import { usePuzzleSlot } from '@/hooks/usePuzzleSlot'
import { useRecordPuzzleSolve } from '@/hooks/usePuzzleStats'
import { useSoundEffects } from '@/hooks/useSoundEffects'
import { clearJumbleSlot, clearJumbleSlots, drawJumbleRound, emptyJumbleSlots, isJumbleFull, isJumbleSolved, type JumblePuzzle, type JumbleRound, type JumbleSlots, placeJumbleTile, revealJumbleLetter } from '@/utils/jumble'
import { createPlayClock } from '@/utils/playClock'
import { newPuzzleBoardId, puzzleShapeOf } from '@/utils/puzzleBoards'
import { turnDurationMs } from '@/utils/puzzleOptions'

import type { PuzzleTurnProps } from './PuzzlePnpRound'
import { formatClock, formatElapsed, PuzzleBoardFrame, PuzzleSolvedCelebration, PuzzleStopwatch, PuzzleTurnClock, PuzzleUnavailable, usePuzzleBoardCovered } from './PuzzleScreenParts'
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

// The letters placed on an answer and the ones Reveal Letter fixed there, for the saved puzzle.
type WordProgress = { slots: JumbleSlots; locked: number[] }

// `canReveal` is false in a Pass & Play turn: revealing letter after letter would win the race.
// `initial` is the answer as it was left, on a saved puzzle picked back up.
type JumbleBoardProps = { puzzle: JumblePuzzle; initial?: WordProgress; frozen: boolean; canReveal: boolean; onSolved: () => void; onHint: () => void; onProgress?: (progress: WordProgress) => void }

// One scrambled answer. Keyed on the word, so each starts clean (or as it was left).
const JumbleBoard = ({ puzzle, initial, frozen, canReveal, onSolved, onHint, onProgress }: JumbleBoardProps): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  const window = useWindowDimensions()
  const focused = useIsFocused()
  const covered = usePuzzleBoardCovered()
  const { wrongGuess } = useGameHaptics()
  const { playWrong } = useSoundEffects()
  const [slots, setSlots] = useState<JumbleSlots>(() => initial?.slots ?? emptyJumbleSlots(puzzle))
  const [locked, setLocked] = useState<number[]>(() => initial?.locked ?? [])
  const solved = isJumbleSolved(puzzle, slots)
  const wrong = isJumbleFull(slots) && !solved
  const disabled = frozen || solved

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
  usePhysicalKeys(focused && !covered && !disabled, handleLetter, handleBackspace)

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
  // The same count, current the moment a hint is taken: a hint that places the last letter solves the
  // puzzle in the same press, before the state above has caught up, and the stats must count it.
  const hintsRef = useRef(hints)
  // Hangman's Hint pill: the pack, then the answer's clue, once pressed. It closes again for the next
  // answer, as it does for each of Hangman's words (Jay, 2026-12-15: it stayed open for the round).
  const [clueShown, setClueShown] = useState(() => saved?.clueShown ?? false)
  const [advancing, setAdvancing] = useState(false)
  const [elapsedMs, setElapsedMs] = useState<number | null>(null)
  // The solve's time, only while the board is in front of the player (PuzzleStopwatch).
  const [stopwatch] = useState(() => createPlayClock(saved?.elapsedMs))
  const [solvedCount, setSolvedCount] = useState(() => saved?.progress.index ?? 0)
  const [turnOver, setTurnOver] = useState(false)
  const remainingRef = useRef(turnDurationMs(options))
  // The answer on the board as the board reports it, and how a saved one was left (its first board).
  const [word, setWord] = useState<BoardWord | null>(() => (saved ? { index: saved.progress.index, slots: saved.progress.slots, locked: saved.progress.locked } : null))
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
  // Opening the clue is a hint too, as Hangman's is.
  const showClue = useCallback(() => {
    setClueShown(true)
    hintsRef.current += 1
    setHints((count) => count + 1)
  }, [])
  const handleProgress = useCallback((progress: WordProgress) => setWord({ index, ...progress }), [index])

  // Kept as it's played, until it's solved. An answer just unscrambled is saved as the next one, untouched
  // and its Hint closed, so a puzzle picked back up never comes back on an answer already done.
  useEffect(() => {
    const puzzle = round?.puzzles[index]
    if (!round || !puzzle || elapsedMs !== null) return
    const next = advancing ? index + 1 : index
    const current = !advancing && word?.index === index ? word : null
    if (next >= total) return
    const progress = { round, index: next, slots: current?.slots ?? emptyJumbleSlots(round.puzzles[next]), locked: current?.locked ?? [] }
    slot.keep({ id: game.id, options: game.options, elapsedMs: stopwatch.elapsedMs(), hints, clueShown: !advancing && clueShown, progress })
  }, [slot, game, round, index, advancing, word, total, hints, clueShown, elapsedMs, stopwatch])
  const keepTime = useCallback((ms: number) => slot.keepTime(game.id, ms), [slot, game.id])

  // Every answer's pills, so the Hint's room is the tallest clue's for the whole round and the board never
  // moves from one answer to the next (PuzzleInfoRow's reserveFor).
  const hintRoom = useMemo(() => round?.puzzles.map(({ difficultyTier, hint }) => ({ difficultyTier, hint })), [round])
  const message = useMemo(() => {
    const help = hints === 0 ? '' : hints === 1 ? ' with 1 hint' : ` with ${hints} hints`
    return `You unscrambled all ${total}${help} in ${formatElapsed(elapsedMs ?? 0)}.`
  }, [hints, total, elapsedMs])

  if (!round) return <PuzzleUnavailable message='None of your selected packs has enough answers of the right length.' onShown={turn?.onUnavailable} />

  const puzzle = round.puzzles[index]
  return (
    <PuzzleBoardFrame difficultyTier={puzzle.difficultyTier} packLabel={round.packLabel} hint={puzzle.hint} reserveFor={hintRoom} hintRevealed={clueShown} onRevealHint={showClue}>
      <View style={[styles.body, { paddingBottom: insets.bottom + GUTTER }]}>
        {turn ? <PuzzleTurnClock durationMs={turnDurationMs(options)} running={!turnOver} onTimeUp={handleTimeUp} remainingRef={remainingRef} /> : null}
        <Text testID='jumble-progress' variant='labelLarge' style={[styles.centerText, { color: colors.onSurfaceVariant }]}>
          Answer {index + 1} of {total}
        </Text>
        <JumbleBoard key={`${game.id}:${index}`} puzzle={puzzle} initial={resumedWord?.index === index && game.id === saved?.id ? resumedWord : undefined} frozen={advancing || elapsedMs !== null || turnOver} canReveal={!turn} onSolved={handleSolved} onHint={handleHint} onProgress={turn ? undefined : handleProgress} />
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
  pool: { flexDirection: 'row', flexWrap: 'wrap', gap: TILE_GAP, justifyContent: 'center' },
  slot: { alignItems: 'center', borderRadius: 8, borderWidth: 2, justifyContent: 'center' },
  status: { minHeight: 20 },
  tile: { alignItems: 'center', borderRadius: 8, boxShadow: WELL_SHADOW, justifyContent: 'center' },
  tileRow: { flexDirection: 'row', gap: TILE_GAP, justifyContent: 'center' }
})
