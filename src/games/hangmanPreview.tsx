import { resolveSeedColor, useThemeSettings } from '@rific/auto-paper'
import type { GamePreviewProps } from '@tastic/shell'
import { JSX, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTheme } from 'react-native-paper'

import { GameVisual } from '@/components/GameVisual'
import { classicMode } from '@/modes/registry'
import { SketchDrawnContext } from '@/modes/shared/sketchShapes'

// Home's card: Classic's gallows and figure, fully drawn and still, in the theme's colors (Jay,
// 2026-11-19: the game's own picture, not whichever art the player picked, which showed some arts tiny
// and drawing themselves in). The How to Play cards show it too (GuideArt).
export const HangmanPreview = ({ width, height }: Pick<GamePreviewProps, 'width' | 'height'>): JSX.Element => {
  const theme = useTheme()
  const { settings } = useThemeSettings()
  const colors = useMemo(() => [theme.colors.primary, theme.colors.secondary, theme.colors.tertiary], [theme.colors.primary, theme.colors.secondary, theme.colors.tertiary])
  return (
    <View style={[styles.preview, { width, height }]}>
      <SketchDrawnContext.Provider value>
        <GameVisual mode={classicMode} mistakes={classicMode.maxMistakes} color={resolveSeedColor(settings.color)} colors={colors} started style={{ width: height, height }} />
      </SketchDrawnContext.Provider>
    </View>
  )
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', justifyContent: 'center' }
})
