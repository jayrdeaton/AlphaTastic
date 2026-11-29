import { defaultColors, useAutoPaperTheme } from '@rific/auto-paper'
import { PREVIEW_ASPECT } from '@tastic/shell'
import { JSX, useState } from 'react'
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native'
import { Icon, Text, useTheme } from 'react-native-paper'

import { CRYPTOGRAM_GAME_ID, JUMBLE_GAME_ID, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { labelType } from '@/constants/typography'
import { HangmanPreview } from '@/games/hangmanPreview'
import { packGroupColors, packGroupIcon } from '@/utils/packGroupStyle'

import { PuzzleGameArt } from './PuzzleArt'

// The art over the pack's How to Play cards (constants/guideSteps.tsx). hud's card gives each a box the
// card's width and 132pt tall (88 in a short window), and the narrowest card is 264pt wide, on a 360pt
// phone. Decorative: a screen reader reads the card's title and body.
//
// The games are their Home pictures at the size Home's rows draw them (the shell's 92pt, at its
// PREVIEW_ASPECT: the puzzle games' pictures are laid out for that shape and don't shrink below it), two
// by two, scaled down to fit a compact card's box.
const PREVIEW_WIDTH = 92
const PREVIEW_HEIGHT = Math.round(PREVIEW_WIDTH / PREVIEW_ASPECT)
const GRID_GAP = 10
const GRID_HEIGHT = PREVIEW_HEIGHT * 2 + GRID_GAP
const BADGE = 52
const PLAYER = 44
const swatch = (label: string): string => defaultColors.find((color) => color.label === label)?.value ?? defaultColors[0].value

// The four games, as their Home cards show them, in the order the card names them.
export const GuideGames = (): JSX.Element => {
  const [boxHeight, setBoxHeight] = useState<number | null>(null)
  const scale = boxHeight === null ? 1 : Math.min(1, (boxHeight - 8) / GRID_HEIGHT)
  const handleLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => setBoxHeight(layout.height)
  return (
    <View testID='guide-games' style={styles.fill} onLayout={handleLayout} accessibilityElementsHidden importantForAccessibility='no-hide-descendants'>
      <View style={[styles.grid, { transform: [{ scale }] }]}>
        <View style={styles.gridRow}>
          <HangmanPreview width={PREVIEW_WIDTH} height={PREVIEW_HEIGHT} />
          <PuzzleGameArt game={WORD_SEARCH_GAME_ID} width={PREVIEW_WIDTH} height={PREVIEW_HEIGHT} />
        </View>
        <View style={styles.gridRow}>
          <PuzzleGameArt game={JUMBLE_GAME_ID} width={PREVIEW_WIDTH} height={PREVIEW_HEIGHT} />
          <PuzzleGameArt game={CRYPTOGRAM_GAME_ID} width={PREVIEW_WIDTH} height={PREVIEW_HEIGHT} />
        </View>
      </View>
    </View>
  )
}

// Three of the packs' categories, badged as Choose Packs shows them.
export const GuidePacks = (): JSX.Element => {
  const theme = useTheme()
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility='no-hide-descendants'>
      {['Media', 'Nature', 'Sports'].map((group) => {
        const { container, onContainer } = packGroupColors(group, theme)
        return (
          <View key={group} style={styles.pack}>
            <View style={[styles.badge, { backgroundColor: container }]}>
              <Icon source={packGroupIcon(group)} size={28} color={onContainer} />
            </View>
            <Text style={[labelType, styles.caption, { color: theme.colors.onSurfaceVariant }]}>{group}</Text>
          </View>
        )
      })}
    </View>
  )
}

// A table of three guests in the colors the first three seats start on (utils/guestSeats.ts), and Add
// player.
export const GuidePlayers = (): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility='no-hide-descendants'>
      {['Red', 'Cyan', 'Lime'].map((label) => (
        <View key={label} style={[styles.player, { backgroundColor: swatch(label) }]}>
          <Icon source='account' size={26} color='#ffffff' />
        </View>
      ))}
      <View style={[styles.player, styles.add, { borderColor: colors.outline }]}>
        <Icon source='account-plus' size={24} color={colors.onSurface} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  add: { borderStyle: 'dashed', borderWidth: 2 },
  badge: { alignItems: 'center', borderRadius: 14, height: BADGE, justifyContent: 'center', width: BADGE },
  caption: { fontSize: 12, lineHeight: 16 },
  fill: { alignItems: 'center', alignSelf: 'stretch', flex: 1, justifyContent: 'center' },
  grid: { gap: GRID_GAP },
  gridRow: { flexDirection: 'row', gap: GRID_GAP * 2 },
  pack: { alignItems: 'center', gap: 6 },
  player: { alignItems: 'center', borderRadius: PLAYER / 2, height: PLAYER, justifyContent: 'center', width: PLAYER },
  row: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'center' }
})
