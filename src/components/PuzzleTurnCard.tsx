import { Button } from '@rific/feedback-press'
import { overlayActionStyles, OverlayBackdrop, OverlayCard, SecondaryButton, useCompactDialog, useOverlayCardColors } from '@tastic/hud/chrome'
import type { Profile } from '@tastic/profile'
import { JSX, useEffect, useRef } from 'react'
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native'
import { Portal, Text, useTheme } from 'react-native-paper'

import type { PuzzleStandingRow } from '@/utils/puzzleSession'

import { HandoffHeader } from './PnpHandoffDialog'
import { PnpStandingsList, STANDINGS_ONE_COLUMN_MAX } from './PnpStandings'
import { ReadableAccent } from './ReadableAccent'

export type PuzzleTurnCardProps = {
  visible: boolean
  // Who plays next, their chip heading the card when they sit as a profile.
  name: string
  profile: Profile | null
  // How the last turn went, or what a turn is before the first.
  message: string
  // The session's points, once anyone has played; the last turn's player in bold.
  standings: PuzzleStandingRow[] | null
  highlightId?: string
  onReady: () => void
  onBack: () => void
}

// The beat between a puzzle game's Pass & Play turns, while the device changes hands: whose turn it is,
// how the last one went and everyone's points, then Back (to the setup screen, the session kept) and
// Ready. Hangman's hand-off card's look (hud's card, its header), with Back, since the board isn't
// behind it to leave from. Android back is Back. No backdrop dismissal, so a stray touch during the
// hand-off can't start the turn.
const PuzzleTurnCardBody = ({ visible, name, profile, message, standings, highlightId, onReady, onBack }: PuzzleTurnCardProps): JSX.Element | null => {
  const theme = useTheme()
  const { fg } = useOverlayCardColors()
  const { compact, onLayout } = useCompactDialog()
  const onBackRef = useRef(onBack)

  useEffect(() => {
    onBackRef.current = onBack
  })
  useEffect(() => {
    if (!visible) return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBackRef.current()
      return true
    })
    return () => subscription.remove()
  }, [visible])

  if (!visible) return null

  return (
    <Portal>
      <OverlayBackdrop style={styles.overlay} onLayout={onLayout}>
        <OverlayCard style={styles.card}>
          <HandoffHeader title={`${name}'s Turn`} profile={profile} compact={compact} />
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <Text testID='puzzle-turn-message' variant='bodyLarge' style={[styles.message, { color: fg }]}>
              {message}
            </Text>
            {standings ? <PnpStandingsList rows={standings} columns={standings.length > STANDINGS_ONE_COLUMN_MAX ? 2 : 1} color={fg} mutedColor={theme.colors.onSurfaceVariant} highlightId={highlightId} /> : null}
          </ScrollView>
          <View style={overlayActionStyles.actions}>
            <SecondaryButton onPress={onBack}>Back</SecondaryButton>
            <Button mode='contained' onPress={onReady} style={overlayActionStyles.actionButton} buttonColor={theme.colors.primary} textColor={theme.colors.onPrimary}>
              Ready
            </Button>
          </View>
        </OverlayCard>
      </OverlayBackdrop>
    </Portal>
  )
}

// In a shade of the next player's color that reads on the card, as every gameplay card is.
export const PuzzleTurnCard = (props: PuzzleTurnCardProps): JSX.Element => (
  <ReadableAccent>
    <PuzzleTurnCardBody {...props} />
  </ReadableAccent>
)

const styles = StyleSheet.create({
  card: { maxHeight: '100%', width: '100%' },
  content: { alignItems: 'center', gap: 16 },
  message: { textAlign: 'center' },
  overlay: { paddingHorizontal: 24 },
  scroll: { alignSelf: 'stretch', flexGrow: 0 }
})
