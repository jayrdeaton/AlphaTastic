import { FadingScrollView, useAutoPaperTheme } from '@rific/auto-paper'
import { Button } from '@rific/feedback-press'
import { DialogHeader, overlayActionStyles, OverlayBackdrop, OverlayCard, useCompactDialog } from '@tastic/hud/chrome'
import { type GameRulesProps, useAtComputer } from '@tastic/shell'
import { type ComponentType, JSX, useEffect, useRef } from 'react'
import { BackHandler, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Portal, Text } from 'react-native-paper'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { gameRulesFor } from '@/constants/gameRules'
import type { GameId } from '@/constants/games'
import { labelType } from '@/constants/typography'

// The backdrop's side gutter, as on ConfirmDialog and the result card.
const OVERLAY_GUTTER = 24

const Rules = ({ lines, color }: { lines: string[]; color: string }): JSX.Element => (
  <View>
    {lines.map((line) => (
      <View key={line} style={styles.row}>
        <Text style={[styles.bullet, { color }]}>{'•'}</Text>
        <Text style={[styles.rule, { color }]}>{line}</Text>
      </View>
    ))}
  </View>
)

// A game's rules: a bulleted list, then how it plays in Pass & Play, from its tile's rules button on Home
// (GameDefinition.Rules) and Settings' How to Play row on its setup page. CardTastic's rules sheet, built
// from the fleet's dialog parts (hud's backdrop, card and header, the single-button row), so it matches
// Settings and every confirm. A long list scrolls inside the card, Done pinned below it; a tap outside
// the card or Android back closes it, as Settings does. Worded for the device: tap on a touch screen,
// click at a computer, where typing works too (constants/gameRules.ts).
export const RulesSheet = ({ game, visible, onDismiss }: GameRulesProps & { game: GameId }): JSX.Element | null => {
  const { colors } = useAutoPaperTheme()
  const { compact, onLayout } = useCompactDialog()
  const atComputer = useAtComputer()
  const { height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  // A number, never a percentage: the window less its safe area and the backdrop's gutters.
  const maxHeight = Math.max(0, height - insets.top - insets.bottom - OVERLAY_GUTTER * 2)
  const onDismissRef = useRef(onDismiss)

  useEffect(() => {
    onDismissRef.current = onDismiss
  })
  useEffect(() => {
    if (!visible) return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onDismissRef.current()
      return true
    })
    return () => subscription.remove()
  }, [visible])

  if (!visible) return null

  const { title, rules, passAndPlay } = gameRulesFor(game, { atComputer })
  return (
    <Portal>
      <OverlayBackdrop style={styles.overlay} onLayout={onLayout}>
        <Pressable accessibilityLabel='Close rules' accessibilityRole='button' onPress={onDismiss} style={StyleSheet.absoluteFill} />
        <OverlayCard accessibilityViewIsModal style={[styles.card, { maxHeight }]}>
          {/* No scroll bar: on the web it sat over the ends of the lines, and the fade says there's more. */}
          <FadingScrollView testID='rules-scroll' style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <DialogHeader icon='information-outline' title={title} compact={compact} />
            <Rules lines={rules} color={colors.onSurfaceVariant} />
            <Text accessibilityRole='header' style={[styles.heading, labelType, { color: colors.onSurface }]}>
              Pass & Play
            </Text>
            <Rules lines={passAndPlay} color={colors.onSurfaceVariant} />
          </FadingScrollView>
          <View style={overlayActionStyles.actions}>
            <Button testID='rules-done' mode='contained' onPress={onDismiss} style={overlayActionStyles.actionButtonSingle} buttonColor={colors.primary} textColor={colors.onPrimary}>
              Done
            </Button>
          </View>
        </OverlayCard>
      </OverlayBackdrop>
    </Portal>
  )
}

// A game definition's Rules (the shell's GameRulesProps): its sheet, for its tile on Home.
export const gameRules = (game: GameId): ComponentType<GameRulesProps> => {
  const GameRulesSheet = (props: GameRulesProps): JSX.Element | null => <RulesSheet game={game} {...props} />
  GameRulesSheet.displayName = `${game}Rules`
  return GameRulesSheet
}

const styles = StyleSheet.create({
  bullet: { fontSize: 15, lineHeight: 22, width: 16 },
  // The card claims its full width, and the list runs to its top edge (its content carries the inset),
  // meeting the Done row with no gap of its own, as the Settings sheet's does.
  card: { gap: 0, paddingTop: 0, width: '100%' },
  heading: { marginBottom: -4 },
  overlay: { paddingHorizontal: OVERLAY_GUTTER },
  row: { flexDirection: 'row', gap: 4, marginBottom: 10 },
  rule: { flex: 1, fontSize: 15, lineHeight: 22 },
  scroll: { alignSelf: 'stretch', flexGrow: 0, flexShrink: 1 },
  scrollContent: { gap: 16, paddingBottom: 16, paddingTop: 24 }
})
