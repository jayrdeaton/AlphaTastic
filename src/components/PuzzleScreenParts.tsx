import { useAutoPaperTheme } from '@rific/auto-paper'
import { Button } from '@rific/feedback-press'
import { ConfirmDialog, CornerActionButtons } from '@tastic/hud/chrome'
import { SettingsDialog, useGuideCovering } from '@tastic/shell'
import { useIsFocused } from 'expo-router'
import { createContext, JSX, type ReactNode, type RefObject, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Portal, Text, useTheme } from 'react-native-paper'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { DEFAULT_CELEBRATION } from '@/effects/registry'
import { useRunPlayClock } from '@/hooks/useRunPlayClock'
import { safeBack } from '@/utils/navigation'
import { createPlayClock, type PlayClock } from '@/utils/playClock'
import { useGoodMoment } from '@/utils/reviewPrompt'
import { gameShell } from '@/utils/webLayout'

import { type BoardHint, HintCornerButton } from './BoardHint'
import { PuzzleInfoRow, type PuzzleInfoRowProps } from './PuzzleInfoRow'
import { ReadableAccent } from './ReadableAccent'

// A win's fireworks get a moment before the card covers them, as a solved Hangman puzzle's do.
const SOLVED_CARD_DELAY_MS = 2000
const CelebrationView = DEFAULT_CELEBRATION.Component

export const formatElapsed = (ms: number): string => {
  const seconds = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

// How a puzzle game ends: fireworks, then a card with Next Puzzle and Back (to its setup screen, as the
// header's arrow goes), the fireworks going on behind it until one is picked, as in Hangman (Jay,
// 2026-11-30). Mounted once it's solved, and gone with Next Puzzle's new board.
export const PuzzleSolvedCelebration = ({ message, onNext }: { message: string; onNext: () => void }): JSX.Element => {
  const theme = useTheme()
  const [cardVisible, setCardVisible] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [celebrationCycle, setCelebrationCycle] = useState(0)

  useEffect(() => {
    const timeout = setTimeout(() => setCardVisible(true), SOLVED_CARD_DELAY_MS)
    return () => clearTimeout(timeout)
  }, [])

  // A solved puzzle counts toward asking for a rating, once its card is up.
  useGoodMoment(cardVisible && !leaving)

  // The web keeps a left screen mounted, so leaving takes the fireworks down itself.
  const handleBack = () => {
    setLeaving(true)
    safeBack()
  }

  return (
    <>
      {!leaving ? (
        <Portal>
          <CelebrationView key={celebrationCycle} colors={[theme.colors.primary, theme.colors.secondary, theme.colors.tertiary]} dark={theme.dark} onComplete={() => setCelebrationCycle((cycle) => cycle + 1)} />
        </Portal>
      ) : null}
      <ReadableAccent>
        <ConfirmDialog visible={cardVisible && !leaving} icon='trophy' title='Puzzle Solved!' message={message} confirmLabel='Next Puzzle' cancelLabel='Back' onConfirm={onNext} onCancel={handleBack} />
      </ReadableAccent>
    </>
  )
}

// Whether the board is under the frame's Settings sheet or the game's How to Play cards, so it stops
// taking a computer's keys and its clock waits.
const BoardCoveredContext = createContext(false)
export const usePuzzleBoardCovered = (): boolean => useContext(BoardCoveredContext)

// A Pass & Play turn's clock (see PuzzlePnpRound), the line a board shows over itself while it's timed.
export const PUZZLE_CLOCK_HEIGHT = 32
const CLOCK_TICK_MS = 250
// The clock is in the board's ink, and its last seconds in the danger color. Not the player's own color:
// for a red player (Player 1's default) the warning wouldn't show.
const CLOCK_WARNING_MS = 10_000

// How long is left, whole seconds rounded up, so the clock reads 0:00 only once time is really up.
export const formatClock = (ms: number): string => formatElapsed(Math.ceil(Math.max(0, ms) / 1000) * 1000)

type PuzzleTurnClockProps = {
  durationMs: number
  // False once the turn is over another way (everything found), which stops the clock.
  running: boolean
  onTimeUp: () => void
  // Kept up to date with the time left, for a turn that ends early to say how much it had to spare.
  remainingRef?: RefObject<number>
}

// Runs a solve's clock while the board is in front of the player: not with the Settings sheet or How to
// Play over it, the screen not the one showing, or the app in the background. Inside the board's frame,
// which says when it's covered. `onStop` hears the time whenever it stops, for the saved puzzle.
export const PuzzleStopwatch = ({ clock, running, onStop }: { clock: PlayClock; running: boolean; onStop?: (elapsedMs: number) => void }): null => {
  const covered = usePuzzleBoardCovered()
  const focused = useIsFocused()
  useRunPlayClock(clock, running && focused && !covered, onStop)
  return null
}

// Counts a turn down and calls onTimeUp once, when it runs out. It waits while the board is covered, the
// screen isn't the one showing or the app is in the background, so a turn never loses time to any of
// them. Inside the board's frame, which says when it's covered.
export const PuzzleTurnClock = ({ durationMs, running, onTimeUp, remainingRef }: PuzzleTurnClockProps): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  const covered = usePuzzleBoardCovered()
  const focused = useIsFocused()
  const [clock] = useState(createPlayClock)
  const [remainingMs, setRemainingMs] = useState(durationMs)
  const ticking = running && focused && !covered && remainingMs > 0
  useRunPlayClock(clock, ticking)
  const onTimeUpRef = useRef(onTimeUp)
  const firedRef = useRef(false)

  useEffect(() => {
    onTimeUpRef.current = onTimeUp
  })

  useEffect(() => {
    if (!ticking) return
    const interval = setInterval(() => setRemainingMs(Math.max(0, durationMs - clock.elapsedMs())), CLOCK_TICK_MS)
    return () => clearInterval(interval)
  }, [ticking, clock, durationMs])

  useEffect(() => {
    if (remainingRef) remainingRef.current = remainingMs
    if (remainingMs > 0 || !running || firedRef.current) return
    firedRef.current = true
    onTimeUpRef.current()
  }, [remainingMs, running, remainingRef])

  const seconds = Math.ceil(remainingMs / 1000)
  return (
    <Text testID='puzzle-turn-clock' variant='titleLarge' accessibilityLabel={seconds === 1 ? '1 second left' : `${seconds} seconds left`} style={[styles.clock, { color: remainingMs <= CLOCK_WARNING_MS ? colors.danger : colors.onSurface }]}>
      {formatClock(remainingMs)}
    </Text>
  )
}

// How the top pill's Hint reaches a board that keeps its own state (Jumble's and Cryptogram's): the
// board hands its reveal up through a ref (useImperativeHandle).
export type PuzzleHintHandle = { reveal: () => void }

// The band the pills sit in under the corners (PuzzleInfoRow's hintSlot: 15 above, at least 38 tall, 4
// below), held open when there's nothing in it, so every board starts at the same place. A theme whose
// pack name or clue wraps makes the band taller (PuzzleInfoRow's room).
export const PUZZLE_TOP_HEIGHT = 57

// `onHint` is Hint's press (left out in a Pass & Play turn, where there's no Hint), `hintDisabled` while
// there's nothing left to reveal, and `hintAccessibilityHint` what a press does in that game.
// boardId is the puzzle on the board: a new one wipes the header in again with the rest of the board.
type PuzzleBoardFrameProps = Partial<Pick<PuzzleInfoRowProps, 'difficultyTier' | 'packLabel' | 'hint' | 'clueShown' | 'reserveFor'>> & { boardId?: string; onHint?: () => void; hintDisabled?: boolean; hintAccessibilityHint?: string; children: ReactNode }

// A puzzle game's board, framed as Hangman's is (Jay, 2026-11-19): the back arrow and the Settings cog in
// the corners, Hint's lightbulb beside the cog (BoardHint), and Hangman's header: the puzzle's theme (its
// pack and any clue, the difficulty as a caption under them), in place of a title and a New puzzle
// button. Hint, counted, shows the clue first on a puzzle with one (`clueShown` false until it does), then
// reveals a letter on the board (Jay, 2026-12-16), and is left out in a Pass & Play turn (no onHint),
// where the clue shows from the start. Back goes to the setup screen, the puzzle saved as it stands (Ready picks it back up,
// New Puzzle there abandons it). The board sits in the game's column; the corners are the screen's, as on
// Hangman's board. Each board opens with Hangman's bottom-to-top sweep (sceneReveal.ts), the header last.
export const PuzzleBoardFrame = ({ boardId, difficultyTier, packLabel, hint, clueShown, reserveFor, onHint, hintDisabled, hintAccessibilityHint, children }: PuzzleBoardFrameProps): JSX.Element => {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const guideCovering = useGuideCovering()
  const openSettings = useCallback(() => setSettingsOpen(true), [])
  const closeSettings = useCallback(() => setSettingsOpen(false), [])
  const boardHint: BoardHint | null = onHint ? { onHint, disabled: hintDisabled ?? false, accessibilityHint: hintAccessibilityHint } : null
  return (
    <BoardCoveredContext.Provider value={settingsOpen || guideCovering}>
      <View style={styles.screen}>
        <View style={[styles.screen, gameShell, { paddingTop: insets.top }]}>
          <View style={styles.top}>
            <PuzzleInfoRow key={boardId} difficultyTier={difficultyTier} packLabel={packLabel} hint={hint} clueShown={clueShown} reserveFor={reserveFor} />
          </View>
          {children}
        </View>
        <View style={[StyleSheet.absoluteFill, styles.corners]} pointerEvents='box-none'>
          <CornerActionButtons onBack={safeBack} onSettings={openSettings} fg={theme.colors.onSurface} insets={insets} hitSlop={4} />
          <HintCornerButton hint={boardHint} fg={theme.colors.onSurface} insets={insets} />
        </View>
        <SettingsDialog visible={settingsOpen} onDismiss={closeSettings} />
      </View>
    </BoardCoveredContext.Provider>
  )
}

// What a puzzle game shows when none of the player's selected packs can make a puzzle for it. In a Pass
// & Play turn it says so (onShown), so the setup screen it leads back to is that player's.
export const PuzzleUnavailable = ({ message, onShown }: { message: string; onShown?: () => void }): JSX.Element => {
  const theme = useTheme()
  useEffect(() => onShown?.(), [onShown])
  return (
    <PuzzleBoardFrame>
      <View style={styles.empty}>
        <Text variant='bodyLarge' style={[styles.emptyText, { color: theme.colors.onSurface }]}>
          {message}
        </Text>
        <Button mode='contained' icon='cards-outline' onPress={safeBack}>
          Choose Packs
        </Button>
      </View>
    </PuzzleBoardFrame>
  )
}

const styles = StyleSheet.create({
  clock: { fontVariant: ['tabular-nums'], lineHeight: PUZZLE_CLOCK_HEIGHT, textAlign: 'center' },
  corners: { zIndex: 10 },
  empty: { alignItems: 'center', flex: 1, gap: 24, justifyContent: 'center', padding: 32 },
  emptyText: { textAlign: 'center' },
  screen: { flex: 1 },
  top: { minHeight: PUZZLE_TOP_HEIGHT }
})
