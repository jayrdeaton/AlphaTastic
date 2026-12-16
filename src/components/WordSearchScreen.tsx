import { JSX, useCallback, useEffect, useRef, useState } from 'react'
import { type LayoutChangeEvent, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Text, useTheme } from 'react-native-paper'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { WORD_SEARCH_GAME_ID } from '@/constants/games'
import { useGameHaptics } from '@/hooks/useGameHaptics'
import { usePackSelection } from '@/hooks/usePackSelection'
import { usePuzzleOptions } from '@/hooks/usePuzzleOptions'
import { usePuzzleSlot } from '@/hooks/usePuzzleSlot'
import { useRecordPuzzleSolve } from '@/hooks/usePuzzleStats'
import { useSoundEffects } from '@/hooks/useSoundEffects'
import { createPlayClock } from '@/utils/playClock'
import { newPuzzleBoardId, puzzleShapeOf } from '@/utils/puzzleBoards'
import { turnDurationMs } from '@/utils/puzzleOptions'
import { drawWordSearch, findSelectedWord, type FoundWord, type GridCell, type WordSearchBoard } from '@/utils/wordSearch'

import type { PuzzleTurnProps } from './PuzzlePnpRound'
import { formatClock, formatElapsed, PUZZLE_CLOCK_HEIGHT, PUZZLE_TOP_HEIGHT, PuzzleBoardFrame, PuzzleSolvedCelebration, PuzzleStopwatch, PuzzleTurnClock, PuzzleUnavailable } from './PuzzleScreenParts'
import { WordSearchGrid } from './WordSearchGrid'

// The grid on the board, and the settings it was drawn with (saved with it).
type Game = { id: string; board: WordSearchBoard | null; options: Record<string, string> }

const COLUMN_MAX_WIDTH = 480
const GUTTER = 16
const WORD_ROW_HEIGHT = 26
const WORD_COLUMNS = 2
const PROGRESS_HEIGHT = 36

// A prototype of Word Search, built to find out whether grids themed by the packs are fun. A grid comes
// from one of the active player's selected packs, and their settings set its size and directions
// (see wordSearch.ts). It's saved as it's played (usePuzzleSlot): leaving keeps it for later, and the
// next board picks it back up.
//
// A Pass & Play turn (`turn`, see PuzzlePnpRound) is a race: a point for every word found before the
// turn player's timer runs out, and finding them all ends it early.
export const WordSearchScreen = ({ turn }: { turn?: PuzzleTurnProps } = {}): JSX.Element => {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const { selectedPackKeys } = usePackSelection()
  const { options } = usePuzzleOptions(WORD_SEARCH_GAME_ID)
  const { correctGuess, win } = useGameHaptics()
  const { playCorrect, playWin } = useSoundEffects()
  const recordSolve = useRecordPuzzleSolve(WORD_SEARCH_GAME_ID)
  const slot = usePuzzleSlot(WORD_SEARCH_GAME_ID, !turn)

  // A new grid, with the settings it's drawn with, saved with it.
  const draw = useCallback((): Game => ({ id: newPuzzleBoardId(), board: drawWordSearch(selectedPackKeys, options), options: puzzleShapeOf(options) }), [selectedPackKeys, options])
  // The player's waiting puzzle, if there's one to pick back up (never in a Pass & Play turn).
  const [saved] = useState(() => slot.pickUp(options, selectedPackKeys))
  const [game, setGame] = useState<Game>(() => (saved ? { id: saved.id, board: saved.progress.board, options: saved.options } : draw()))
  const [found, setFound] = useState<FoundWord[]>(() => saved?.progress.found ?? [])
  // Hangman's Hint pill, holding the grid's pack once pressed, which counts as a hint as it does in every
  // game (Jay, 2026-12-15: "Hint should behave the same in every game"; until then it was always open).
  const [clueShown, setClueShown] = useState(() => saved?.clueShown ?? false)
  const [hints, setHints] = useState(() => saved?.hints ?? 0)
  const [elapsedMs, setElapsedMs] = useState<number | null>(null)
  // The solve's time, only while the board is in front of the player (PuzzleStopwatch).
  const [stopwatch] = useState(() => createPlayClock(saved?.elapsedMs))
  const { board } = game
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null)
  const [turnOver, setTurnOver] = useState(false)
  const remainingRef = useRef(turnDurationMs(options))

  const solved = elapsedMs !== null || turnOver

  const endTurn = useCallback(
    (points: number, summary: string) => {
      if (!turn || turnOver) return
      setTurnOver(true)
      turn.onEnd({ points, summary })
    },
    [turn, turnOver]
  )
  const handleTimeUp = useCallback(() => endTurn(found.length, `found ${found.length} of ${board?.words.length ?? 0} words`), [endTurn, found.length, board])

  const newPuzzle = useCallback(() => {
    setGame(draw())
    setFound([])
    setClueShown(false)
    setHints(0)
    setElapsedMs(null)
    stopwatch.reset()
  }, [draw, stopwatch])

  // Kept as it's played, until it's solved.
  useEffect(() => {
    if (!board || elapsedMs !== null) return
    slot.keep({ id: game.id, options: game.options, elapsedMs: stopwatch.elapsedMs(), hints, clueShown, progress: { board, found } })
  }, [slot, game, board, found, hints, clueShown, elapsedMs, stopwatch])
  const keepTime = useCallback((ms: number) => slot.keepTime(game.id, ms), [slot, game.id])
  const showClue = useCallback(() => {
    setClueShown(true)
    setHints((count) => count + 1)
  }, [])

  const handleSelect = useCallback(
    (start: GridCell, end: GridCell) => {
      if (!board) return
      const word = findSelectedWord(
        board,
        found.map(({ id }) => id),
        start,
        end
      )
      if (!word) return
      const next = [...found, { id: word.id, start, end }]
      setFound(next)
      if (next.length < board.words.length) {
        correctGuess()
        playCorrect()
        return
      }
      win()
      playWin()
      if (turn) {
        endTurn(next.length, `found all ${next.length} words with ${formatClock(remainingRef.current)} to spare`)
        return
      }
      const elapsed = stopwatch.elapsedMs()
      recordSolve(elapsed, hints)
      slot.clear(game.id)
      setElapsedMs(elapsed)
    },
    [board, found, hints, stopwatch, correctGuess, playCorrect, turn, endTurn, win, playWin, recordSolve, slot, game.id]
  )

  const handleLayout = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => setMeasured({ width: layout.width, height: layout.height }), [])

  if (!board) return <PuzzleUnavailable message='None of your selected packs has enough short answers for a grid.' onShown={turn?.onUnavailable} />

  // The list keeps its full height, and the grid takes what's left, in whole points per cell so its
  // letters and bands stay crisp. Until the body has been measured, the window stands in for it.
  const { size, words } = board
  const width = measured?.width ?? Math.min(window.width, COLUMN_MAX_WIDTH)
  const height = measured?.height ?? window.height - insets.top - insets.bottom - PUZZLE_TOP_HEIGHT
  const listHeight = Math.ceil(words.length / WORD_COLUMNS) * WORD_ROW_HEIGHT + PROGRESS_HEIGHT + (turn ? PUZZLE_CLOCK_HEIGHT : 0)
  const cellSize = Math.max(16, Math.floor(Math.min(width - GUTTER * 2, height - listHeight) / size))
  const foundIds = new Set(found.map(({ id }) => id))

  return (
    // The grid's theme is its pack, in Hangman's Hint pill.
    <PuzzleBoardFrame packLabel={board.packLabel} hintRevealed={clueShown} onRevealHint={showClue}>
      <View style={[styles.body, { paddingBottom: insets.bottom }]}>
        <View style={styles.fill} onLayout={handleLayout}>
          <View style={styles.centered}>
            {turn ? <PuzzleTurnClock durationMs={turnDurationMs(options)} running={!solved} onTimeUp={handleTimeUp} remainingRef={remainingRef} /> : null}
            <WordSearchGrid board={board} cellSize={cellSize} found={found} disabled={solved} onSelect={handleSelect} />
            <Text testID='word-search-progress' variant='labelLarge' style={[styles.progress, { color: theme.colors.onSurfaceVariant }]}>
              {found.length} of {words.length} found
            </Text>
            <View style={[styles.words, { width: cellSize * size }]}>
              {words.map((word) => {
                const isFound = foundIds.has(word.id)
                return (
                  <Text key={word.id} testID={`word-search-word-${word.id}`} variant='bodyMedium' numberOfLines={1} accessibilityLabel={isFound ? `${word.answer}, found` : word.answer} style={[styles.word, { color: isFound ? theme.colors.onSurfaceVariant : theme.colors.onSurface }, isFound && styles.wordFound]}>
                    {word.answer}
                  </Text>
                )
              })}
            </View>
          </View>
        </View>
      </View>

      <PuzzleStopwatch clock={stopwatch} running={elapsedMs === null && !turnOver} onStop={keepTime} />
      {elapsedMs !== null ? <PuzzleSolvedCelebration message={`You found all ${words.length}${hints === 1 ? ' with 1 hint' : hints > 1 ? ` with ${hints} hints` : ''} in ${formatElapsed(elapsedMs)}.`} onNext={newPuzzle} /> : null}
    </PuzzleBoardFrame>
  )
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  centered: { alignItems: 'center' },
  fill: { flex: 1, justifyContent: 'center' },
  progress: { lineHeight: PROGRESS_HEIGHT },
  word: { lineHeight: WORD_ROW_HEIGHT, paddingRight: 8, width: `${100 / WORD_COLUMNS}%` },
  wordFound: { opacity: 0.6, textDecorationLine: 'line-through' },
  words: { flexDirection: 'row', flexWrap: 'wrap' }
})
