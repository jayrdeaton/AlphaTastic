import { IconButton } from '@rific/feedback-press'
import { createContext, JSX, useCallback, useContext, useEffect, useLayoutEffect, useRef } from 'react'
import { StyleSheet } from 'react-native'

// Hint, in every game (Jay, 2026-12-16: "Maybe it should just be an icon button by the settings cog"):
// a lightbulb in the corners' plain-glyph look, just inside the Settings cog. Each press reveals a letter
// on the board (Hangman's for a miss). Off while it can't (`disabled`), and left out where there's no
// Hint (a puzzle game's Pass & Play turn).
export type BoardHint = { onHint: () => void; disabled: boolean; accessibilityHint?: string }

// The cog's box with Paper's margins (hud's CornerActionButtons: a 40pt IconButton, 6pt margin each
// side), so the lightbulb's box sits right beside it, the two glyphs 12pt apart.
const COG_WIDTH = 52

export const HintCornerButton = ({ hint, fg, insets }: { hint: BoardHint | null; fg: string; insets: { top: number; right: number } }): JSX.Element | null => (hint ? <IconButton testID='board-hint' icon='lightbulb-outline' iconColor={fg} size={24} disabled={hint.disabled} onPress={hint.onHint} accessibilityLabel='Hint' accessibilityHint={hint.accessibilityHint} hitSlop={4} style={[styles.button, { top: 8 + insets.top, right: 8 + insets.right + COG_WIDTH }]} /> : null)

// Hangman's board keeps its Hint (its letters and misses are Game's), but the screen draws the corners,
// so the board hands its Hint up: GameScreen provides the setter and draws HintCornerButton from it.
const BoardHintContext = createContext<(hint: BoardHint | null) => void>(() => {})
export const BoardHintProvider = BoardHintContext.Provider

// The board's side: the latest press handler behind one stable callback, so the screen only re-renders
// when the button's state changes, and nothing left behind once the board goes.
export const useRegisterBoardHint = (onHint: () => void, disabled: boolean, accessibilityHint?: string): void => {
  const setHint = useContext(BoardHintContext)
  const latest = useRef(onHint)
  useLayoutEffect(() => {
    latest.current = onHint
  })
  const press = useCallback(() => latest.current(), [])
  useEffect(() => setHint({ onHint: press, disabled, accessibilityHint }), [setHint, press, disabled, accessibilityHint])
  useEffect(() => () => setHint(null), [setHint])
}

const styles = StyleSheet.create({
  button: { position: 'absolute' }
})
