import { useAutoPaperTheme } from '@rific/auto-paper'
import { Pressable } from '@rific/feedback-press'
import { useIsFocused } from 'expo-router'
import { JSX, memo, type Ref, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Text } from 'react-native-paper'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { CRYPTOGRAM_GAME_ID } from '@/constants/games'
import { useGameHaptics } from '@/hooks/useGameHaptics'
import { usePackSelection } from '@/hooks/usePackSelection'
import { usePhysicalKeys } from '@/hooks/usePhysicalKeys'
import { usePuzzleOptions } from '@/hooks/usePuzzleOptions'
import { usePuzzleSlot } from '@/hooks/usePuzzleSlot'
import { useRecordPuzzleSolve } from '@/hooks/usePuzzleStats'
import { useSoundEffects } from '@/hooks/useSoundEffects'
import { PIECE_STAGGER_MS, WORD_SWEEP_DELAY_MS } from '@/modes/shared/sceneReveal'
import { assignGuess, cipherToErase, type CryptogramBoard, type CryptogramGuesses, drawCryptogram, eraseGuess, isCryptogramFull, isCryptogramSolved, nextOpenCipher, revealCipher, startingGuesses } from '@/utils/cryptogram'
import { createPlayClock } from '@/utils/playClock'
import { newPuzzleBoardId, puzzleShapeOf } from '@/utils/puzzleBoards'
import { turnDurationMs } from '@/utils/puzzleOptions'

import { PuzzleKeyboard } from './PuzzleKeyboard'
import type { PuzzleTurnProps } from './PuzzlePnpRound'
import { formatClock, formatElapsed, PuzzleBoardFrame, type PuzzleHintHandle, PuzzleSolvedCelebration, PuzzleStopwatch, PuzzleTurnClock, PuzzleUnavailable, usePuzzleBoardCovered } from './PuzzleScreenParts'
import { SketchGlyph } from './SketchGlyph'
import { WipeIn } from './WipeIn'

const COLUMN_MAX_WIDTH = 480
const GUTTER = 12
const CELL_GAP = 2
const MAX_CELL = 34
const MIN_CELL = 20
const MIN_LETTERS_ACROSS = 10

type CellState = 'plain' | 'selected' | 'fixed' | 'solved'
type CellProps = { cipher: string; guess: string | undefined; state: CellState; size: number; disabled: boolean; onPress: (cipher: string) => void }

// A letter the puzzle gave or a hint fixed sits on a shaded tile with no blank under it, as a hinted
// letter does in Jumble, so it reads as one that can't be erased or written over (Jay, 2026-12-17).
const CipherCell = memo(({ cipher, guess, state, size, disabled, onPress }: CellProps): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  const fixed = state === 'fixed'
  const background = { plain: 'transparent', selected: colors.primaryContainer, fixed: colors.surfaceVariant, solved: colors.successContainer }[state]
  const ink = fixed ? colors.onSurfaceVariant : colors.onSurface
  const label = guess ? `Code letter ${cipher}, ${fixed ? 'fixed' : 'written'} as ${guess}` : `Code letter ${cipher}, empty`
  return (
    <Pressable onPress={() => onPress(cipher)} disabled={disabled} accessibilityRole='button' accessibilityLabel={label} accessibilityState={{ disabled, selected: state === 'selected' }} style={[styles.cell, { width: size, backgroundColor: background }]}>
      <View style={[styles.guess, { width: size, height: size, borderBottomColor: fixed ? background : colors.outline }]}>{guess ? <SketchGlyph letter={guess} size={size} color={ink} /> : null}</View>
      <Text variant='labelSmall' style={[styles.cipher, { color: colors.onSurfaceVariant }]}>
        {cipher}
      </Text>
    </Pressable>
  )
})
CipherCell.displayName = 'CipherCell'

// The letters written and the ones Hint fixed, for the saved puzzle and a turn's score.
type CodeProgress = { guesses: CryptogramGuesses; locked: string[] }

// Every change to the letters written is reported (onProgress), for the saved puzzle and for a turn's
// score when time runs out. `initial` is the code as it was left, on a saved puzzle picked back up. `ref`
// hands the top pill's Hint its reveal (PuzzleHintHandle); it's off in a Pass & Play turn, where
// revealing letter after letter would win the race.
type BoardProps = { board: CryptogramBoard; initial?: CodeProgress; frozen: boolean; onSolved: () => void; onHint: () => void; onProgress?: (progress: CodeProgress) => void; ref?: Ref<PuzzleHintHandle> }

// The code words written out right: those whose every letter is, among the words that count (a turn's
// words not already finished by the head start, see crackableWords).
export const crackedWords = (board: CryptogramBoard, guesses: CryptogramGuesses, words: number[]): number => words.filter((index) => [...board.cipherWords[index]].every((cipher) => guesses[cipher] === board.plainByCipher[cipher])).length

// The code words a turn can score: every one the head start's letters don't already finish.
export const crackableWords = (board: CryptogramBoard): number[] => {
  const given = startingGuesses(board)
  return board.cipherWords.flatMap((word, index) => ([...word].every((cipher) => given[cipher] === board.plainByCipher[cipher]) ? [] : [index]))
}

// The coded answer and the keyboard. Keyed on the puzzle, so each starts clean, and comes in with the
// opening sweep (sceneReveal.ts): the keys column by column, then each word's cells one after another.
const CryptogramBoardView = ({ board, initial, frozen, onSolved, onHint, onProgress, ref }: BoardProps): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  const window = useWindowDimensions()
  const focused = useIsFocused()
  const covered = usePuzzleBoardCovered()
  const { wrongGuess, correctGuess } = useGameHaptics()
  const { playWrong, playCorrect } = useSoundEffects()
  const [guesses, setGuesses] = useState<CryptogramGuesses>(() => initial?.guesses ?? startingGuesses(board))
  const [locked, setLocked] = useState<string[]>(() => initial?.locked ?? board.given)
  const [selected, setSelected] = useState<string | null>(() => nextOpenCipher(board, guesses, null))
  // The code letters written, the latest last, so Erase takes back the last letter typed.
  const written = useRef<string[]>([])
  const solved = isCryptogramSolved(board, guesses)
  const wrong = isCryptogramFull(board, guesses) && !solved
  const disabled = frozen || solved

  useEffect(() => {
    onProgress?.({ guesses, locked })
  }, [guesses, locked, onProgress])

  const commit = useCallback(
    (next: CryptogramGuesses, from: string | null) => {
      setGuesses(next)
      setSelected(nextOpenCipher(board, next, from) ?? from)
      if (!isCryptogramFull(board, next)) return
      if (isCryptogramSolved(board, next)) {
        onSolved()
        return
      }
      wrongGuess()
      playWrong()
    },
    [board, onSolved, wrongGuess, playWrong]
  )

  const handleLetter = useCallback(
    (letter: string) => {
      const cipher = selected ?? nextOpenCipher(board, guesses, null)
      if (!cipher) return
      const next = assignGuess(board, guesses, locked, cipher, letter)
      if (next === guesses) return
      written.current = [...written.current.filter((code) => code !== cipher), cipher]
      commit(next, cipher)
    },
    [board, guesses, locked, selected, commit]
  )
  // Backspace: the selected code letter's letter, or the last one typed, which is then selected, so the
  // next letter typed goes back in its place.
  const handleErase = useCallback(() => {
    const cipher = cipherToErase(board, guesses, locked, selected, written.current)
    if (!cipher) return
    written.current = written.current.filter((code) => code !== cipher)
    setGuesses(eraseGuess(guesses, locked, cipher))
    setSelected(cipher)
  }, [board, guesses, locked, selected])
  const handleCell = useCallback(
    (cipher: string) => {
      if (!locked.includes(cipher)) setSelected(cipher)
    },
    [locked]
  )
  usePhysicalKeys(focused && !covered && !disabled, handleLetter, handleErase)

  // A code letter picked at random (revealCipher). The selection stays where the player left it while
  // it's still open, else moves on to the next open one.
  const handleHint = () => {
    if (disabled) return
    const reveal = revealCipher(board, guesses, locked)
    if (!reveal) return
    onHint()
    correctGuess()
    playCorrect()
    setLocked(reveal.locked)
    commit(reveal.guesses, reveal.cipher)
    if (selected && !reveal.guesses[selected]) setSelected(selected)
    else if (selected) setSelected(nextOpenCipher(board, reveal.guesses, selected) ?? selected)
  }
  useImperativeHandle(ref, () => ({ reveal: handleHint }))

  const used = useMemo(() => new Set(Object.values(guesses)), [guesses])
  const fixed = useMemo(() => new Set(locked.map((cipher) => board.plainByCipher[cipher])), [board, locked])
  const available = Math.min(window.width, COLUMN_MAX_WIDTH) - GUTTER * 2
  const across = Math.max(MIN_LETTERS_ACROSS, ...board.words.map((word) => word.length))
  const size = Math.max(MIN_CELL, Math.min(MAX_CELL, Math.floor((available - CELL_GAP * (across - 1)) / across)))
  const stateOf = (cipher: string): CellState => {
    if (solved) return 'solved'
    if (locked.includes(cipher)) return 'fixed'
    return cipher === selected ? 'selected' : 'plain'
  }

  return (
    <>
      <ScrollView style={styles.phraseScroll} contentContainerStyle={styles.phrase} showsVerticalScrollIndicator={false}>
        <View testID='cryptogram-phrase' style={styles.words}>
          {board.cipherWords.map((word, wordIndex) => (
            <View key={`${word}:${wordIndex}`} style={styles.word}>
              {[...word].map((cipher, letterIndex) => (
                <WipeIn key={letterIndex} delayMs={WORD_SWEEP_DELAY_MS + letterIndex * PIECE_STAGGER_MS}>
                  <CipherCell cipher={cipher} guess={guesses[cipher]} state={stateOf(cipher)} size={size} disabled={disabled || locked.includes(cipher)} onPress={handleCell} />
                </WipeIn>
              ))}
            </View>
          ))}
        </View>
        <Text testID='cryptogram-status' variant='bodyMedium' style={[styles.status, styles.centerText, { color: colors.danger }]}>
          {wrong ? 'Not quite. Some letters are wrong.' : ' '}
        </Text>
      </ScrollView>
      <PuzzleKeyboard used={used} fixed={fixed} disabled={disabled} onLetter={handleLetter} onErase={handleErase} entrance />
    </>
  )
}

// The code on the board, and the settings it was drawn with (saved with it).
type Game = { id: string; board: CryptogramBoard | null; options: Record<string, string> }

// A prototype: one answer from the active player's packs in a letter-for-letter code. Their settings say
// how long it can run and how many letters start solved (see cryptogram.ts). It's saved as it's played
// (usePuzzleSlot): leaving keeps it, every letter as it was written, and the next board picks it back up.
//
// A Pass & Play turn (`turn`, see PuzzlePnpRound) is a race: a point for every code word cracked when the
// turn player's timer runs out (the head start's own words don't count), and cracking the whole code
// ends it early.
export const CryptogramScreen = ({ turn }: { turn?: PuzzleTurnProps } = {}): JSX.Element => {
  const insets = useSafeAreaInsets()
  const { selectedPackKeys } = usePackSelection()
  const { options } = usePuzzleOptions(CRYPTOGRAM_GAME_ID)
  const { correctGuess, win } = useGameHaptics()
  const { playCorrect, playWin } = useSoundEffects()
  const recordSolve = useRecordPuzzleSolve(CRYPTOGRAM_GAME_ID)
  const slot = usePuzzleSlot(CRYPTOGRAM_GAME_ID, !turn)
  const draw = useCallback((): Game => ({ id: newPuzzleBoardId(), board: drawCryptogram(selectedPackKeys, options), options: puzzleShapeOf(options) }), [selectedPackKeys, options])
  // The player's waiting puzzle, if there's one to pick back up (never in a Pass & Play turn).
  const [saved] = useState(() => slot.pickUp(options, selectedPackKeys))
  const [game, setGame] = useState<Game>(() => (saved ? { id: saved.id, board: saved.progress.board, options: saved.options } : draw()))
  const [hints, setHints] = useState(() => saved?.hints ?? 0)
  // Whether Hint has shown the clue: the first Hint on a puzzle with one (Jay, 2026-12-16). Always shown in
  // a Pass & Play turn, which has no Hint.
  const [clueShown, setClueShown] = useState(() => saved?.progress.clueShown ?? false)
  // The same count, current the moment a hint is taken: a hint that places the last letter solves the
  // puzzle in the same press, before the state above has caught up, and the stats must count it.
  const hintsRef = useRef(hints)
  const [elapsedMs, setElapsedMs] = useState<number | null>(null)
  // The solve's time, only while the board is in front of the player (PuzzleStopwatch).
  const [stopwatch] = useState(() => createPlayClock(saved?.elapsedMs))
  const [turnOver, setTurnOver] = useState(false)
  const remainingRef = useRef(turnDurationMs(options))
  const guessesRef = useRef<CryptogramGuesses>({})
  // The code as the board reports it, and how a saved one was left.
  const [code, setCode] = useState<CodeProgress | null>(() => (saved ? { guesses: saved.progress.guesses, locked: saved.progress.locked } : null))
  const { board } = game
  const crackable = useMemo(() => (board ? crackableWords(board) : []), [board])
  const handleProgress = useCallback(
    (progress: CodeProgress) => {
      guessesRef.current = progress.guesses
      if (!turn) setCode(progress)
    },
    [turn]
  )

  const newPuzzle = useCallback(() => {
    setGame(draw())
    setCode(null)
    setClueShown(false)
    setHints(0)
    hintsRef.current = 0
    setElapsedMs(null)
    stopwatch.reset()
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
    win()
    playWin()
    if (turn) {
      endTurn(crackable.length, `cracked the whole code with ${formatClock(remainingRef.current)} to spare`)
      return
    }
    const elapsed = stopwatch.elapsedMs()
    recordSolve(elapsed, hintsRef.current)
    slot.clear(game.id)
    setElapsedMs(elapsed)
  }, [stopwatch, turn, endTurn, crackable, win, playWin, recordSolve, slot, game.id])
  // Time's up: the words written out right so far score, and the answer is shown.
  const handleTimeUp = useCallback(() => {
    if (!board) return
    const cracked = crackedWords(board, guessesRef.current, crackable)
    endTurn(cracked, `cracked ${cracked} of ${crackable.length} ${crackable.length === 1 ? 'word' : 'words'}`, `It was ${board.answer}.`)
  }, [board, crackable, endTurn])
  const handleHint = useCallback(() => {
    hintsRef.current += 1
    setHints((count) => count + 1)
  }, [])
  // Hint: the clue first, on a puzzle with one, then a letter, which the code on the board carries out.
  const boardRef = useRef<PuzzleHintHandle>(null)
  const clueHidden = !turn && Boolean(board?.hint) && !clueShown
  const takeHint = useCallback(() => {
    if (!clueHidden) {
      boardRef.current?.reveal()
      return
    }
    setClueShown(true)
    handleHint()
    correctGuess()
    playCorrect()
  }, [clueHidden, handleHint, correctGuess, playCorrect])

  // Kept as it's played, until it's solved.
  useEffect(() => {
    if (!board || elapsedMs !== null) return
    slot.keep({ id: game.id, options: game.options, elapsedMs: stopwatch.elapsedMs(), hints, progress: { board, guesses: code?.guesses ?? startingGuesses(board), locked: code?.locked ?? board.given, clueShown } })
  }, [slot, game, board, code, hints, clueShown, elapsedMs, stopwatch])
  const keepTime = useCallback((ms: number) => slot.keepTime(game.id, ms), [slot, game.id])

  if (!board) return <PuzzleUnavailable message='None of your selected packs has enough longer answers for a code.' onShown={turn?.onUnavailable} />

  const help = hints === 0 ? '' : hints === 1 ? ' with 1 hint' : ` with ${hints} hints`
  return (
    <PuzzleBoardFrame boardId={game.id} difficultyTier={board.difficultyTier} packLabel={board.packLabel} hint={board.hint} clueShown={!clueHidden} onHint={turn ? undefined : takeHint} hintDisabled={elapsedMs !== null} hintAccessibilityHint={clueHidden ? 'Shows the clue' : 'Solves a code letter'}>
      <View style={[styles.body, { paddingBottom: insets.bottom + 8 }]}>
        {turn ? <PuzzleTurnClock durationMs={turnDurationMs(options)} running={!turnOver} onTimeUp={handleTimeUp} remainingRef={remainingRef} /> : null}
        <CryptogramBoardView key={game.id} ref={turn ? undefined : boardRef} board={board} initial={game.id === saved?.id ? saved.progress : undefined} frozen={elapsedMs !== null || turnOver} onSolved={handleSolved} onHint={handleHint} onProgress={handleProgress} />
      </View>
      <PuzzleStopwatch clock={stopwatch} running={elapsedMs === null && !turnOver} onStop={keepTime} />
      {elapsedMs !== null ? <PuzzleSolvedCelebration message={`${board.answer}, cracked${help} in ${formatElapsed(elapsedMs)}.`} onNext={newPuzzle} /> : null}
    </PuzzleBoardFrame>
  )
}

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: GUTTER },
  cell: { alignItems: 'center', borderRadius: 4, paddingBottom: 2 },
  centerText: { textAlign: 'center' },
  cipher: { lineHeight: 14 },
  guess: { alignItems: 'center', borderBottomWidth: 1.5, justifyContent: 'center' },
  phrase: { flexGrow: 1, gap: 16, justifyContent: 'center', paddingVertical: 8 },
  phraseScroll: { flex: 1 },
  status: { minHeight: 20 },
  word: { flexDirection: 'row', gap: CELL_GAP },
  words: { columnGap: 14, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: 10 }
})
