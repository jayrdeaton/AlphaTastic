import { defaultColors, useAutoPaperTheme } from '@rific/auto-paper'
import { getGuideCardSize } from '@tastic/hud/guide'
import { JSX, type ReactNode } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { Icon, Text, useTheme } from 'react-native-paper'

import { CRYPTOGRAM_GAME_ID, JUMBLE_GAME_ID } from '@/constants/games'
import { keyType } from '@/constants/typography'
import { HangmanPreview } from '@/games/hangmanPreview'

import { CryptogramArt, PuzzleGameArt } from './PuzzleArt'
import { SketchGlyph } from './SketchGlyph'
import { WordSearchArt } from './WordSearchGrid'

// The art over each game's How to Play cards (constants/guideSteps.tsx). hud's card gives each a box the
// card's width and 132pt tall (88 in a short window), and the narrowest card is 264pt wide, on a 360pt
// phone. Decorative: a screen reader reads the card's title and body.
const ART_WIDTH = 220
const CELL = 28
const KEY = 34
const PLAYER = 44
const PIPS = 6
const swatch = (label: string): string => defaultColors.find((color) => color.label === label)?.value ?? defaultColors[0].value

// The box's height, less a little air.
const useArtHeight = (): number => {
  const { width, height } = useWindowDimensions()
  return getGuideCardSize(width, height).artHeight - 8
}

const Art = ({ children, gap = 12 }: { children: ReactNode; gap?: number }): JSX.Element => (
  <View style={[styles.art, { gap }]} accessibilityElementsHidden importantForAccessibility='no-hide-descendants'>
    {children}
  </View>
)

// One of the keyboard's keys.
const Key = ({ letter }: { letter: string }): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  return (
    <View style={[styles.key, { backgroundColor: colors.primary }]}>
      <Text style={[keyType, { color: colors.onPrimary }]}>{letter}</Text>
    </View>
  )
}

// Hangman: an A guessed in BANANA, in every blank it belongs in.
export const GuideGuess = (): JSX.Element => {
  const { colors } = useTheme()
  return (
    <Art>
      <View style={styles.row}>
        {[...' A A A'].map((letter, i) => (
          <View key={i} style={[styles.blank, { borderBottomColor: colors.onSurface }]}>
            {letter === ' ' ? null : <SketchGlyph letter={letter} size={CELL} color={colors.primary} />}
          </View>
        ))}
      </View>
      <Key letter='A' />
    </Art>
  )
}

// Hangman: the drawing finished, over its six pips (Game's pipRow).
export const GuideMisses = (): JSX.Element => {
  const { colors } = useTheme()
  const height = useArtHeight() - 20
  return (
    <Art gap={8}>
      <HangmanPreview width={height} height={height} />
      <View style={styles.row}>
        {Array.from({ length: PIPS }, (_, i) => (
          <View key={i} style={[styles.pip, { backgroundColor: colors.secondary }]} />
        ))}
      </View>
    </Art>
  )
}

// Word Search: the top of a grid with words found in it.
const GRID_ROWS = 5
export const GuideGrid = (): JSX.Element => (
  <Art>
    <WordSearchArt rows={GRID_ROWS} cellSize={Math.floor(useArtHeight() / GRID_ROWS)} />
  </Art>
)

// Word Search: the eight ways a word can run, with the two that are always there in full.
const DIRECTIONS: (string | null)[][] = [
  ['arrow-top-left', 'arrow-up', 'arrow-top-right'],
  ['arrow-left', null, 'arrow-right'],
  ['arrow-bottom-left', 'arrow-down', 'arrow-bottom-right']
]
const ALWAYS = ['arrow-right', 'arrow-down']
export const GuideDirections = (): JSX.Element => {
  const { colors } = useTheme()
  const cell = Math.floor(useArtHeight() / DIRECTIONS.length)
  return (
    <Art gap={0}>
      {DIRECTIONS.map((row, i) => (
        <View key={i} style={styles.directions}>
          {row.map((icon, j) => (
            <View key={j} style={[styles.direction, { height: cell, width: cell }, icon !== null && !ALWAYS.includes(icon) && styles.faded]}>
              {icon === null ? null : <Icon source={icon} size={Math.round(cell * 0.75)} color={ALWAYS.includes(icon) ? colors.primary : colors.onSurface} />}
            </View>
          ))}
        </View>
      ))}
    </Art>
  )
}

// Jumble: its own picture, half solved.
export const GuideScramble = (): JSX.Element => (
  <Art>
    <PuzzleGameArt game={JUMBLE_GAME_ID} width={ART_WIDTH} height={useArtHeight()} />
  </Art>
)

// Jumble: an answer with one letter, not the first, fixed by Reveal Letter (JumbleScreen's fixed slot;
// it picks the place at random), over the button.
export const GuideHelp = (): JSX.Element => {
  const { colors } = useTheme()
  return (
    <Art gap={10}>
      <View style={styles.row}>
        {[...'  O '].map((letter, i) =>
          letter === ' ' ? (
            <View key={i} style={[styles.slot, { borderColor: colors.outline }]} />
          ) : (
            <View key={i} style={[styles.slot, { backgroundColor: colors.surfaceVariant, borderColor: colors.outline }]}>
              <SketchGlyph letter={letter} size={CELL - 2} color={colors.onSurfaceVariant} />
            </View>
          )
        )}
      </View>
      <View style={[styles.pill, styles.button, { borderColor: colors.outline }]}>
        <Icon source='format-letter-case' size={18} color={colors.primary} />
        <Text variant='labelLarge' style={{ color: colors.primary }}>
          Reveal Letter
        </Text>
      </View>
    </Art>
  )
}

// Cryptogram: its own picture, partly cracked.
export const GuideCode = (): JSX.Element => (
  <Art>
    <PuzzleGameArt game={CRYPTOGRAM_GAME_ID} width={ART_WIDTH} height={useArtHeight()} />
  </Art>
)

// Cryptogram: an E written for one code letter, everywhere it appears.
const E_WRITTEN: [string, string | null][] = [
  ['Q', null],
  ['B', 'E'],
  ['J', null],
  ['H', null],
  ['B', 'E'],
  ['K', null]
]
export const GuideWriteIn = (): JSX.Element => (
  <Art gap={8}>
    <CryptogramArt width={ART_WIDTH - 30} height={CELL * 1.7} code={E_WRITTEN} picked='B' />
    <Key letter='E' />
  </Art>
)

// Every game's Pass & Play: a table of three guests in the colors the first three seats start on
// (utils/guestSeats.ts), and the chip of the Players button after them (the shell's: a ring and its glyph in the
// theme's tertiary), where more people are seated.
export const GuidePlayers = (): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  return (
    <Art>
      <View style={styles.players}>
        {['Red', 'Cyan', 'Lime'].map((label) => (
          <View key={label} style={[styles.player, { backgroundColor: swatch(label) }]}>
            <Icon source='account' size={26} color='#ffffff' />
          </View>
        ))}
        <View style={[styles.player, styles.playersChip, { borderColor: colors.tertiary }]}>
          <Icon source='account-multiple' size={24} color={colors.tertiary} />
        </View>
      </View>
    </Art>
  )
}

const styles = StyleSheet.create({
  art: { alignItems: 'center', justifyContent: 'center' },
  blank: { borderBottomWidth: 2.5, height: CELL + 4, width: CELL },
  button: { borderWidth: 1, paddingVertical: 8 },
  direction: { alignItems: 'center', justifyContent: 'center' },
  directions: { flexDirection: 'row' },
  faded: { opacity: 0.4 },
  key: { alignItems: 'center', borderRadius: 6, height: KEY, justifyContent: 'center', width: KEY },
  pill: { alignItems: 'center', borderRadius: 20, flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingVertical: 6 },
  pip: { borderRadius: 6, height: 12, width: 12 },
  player: { alignItems: 'center', borderRadius: PLAYER / 2, height: PLAYER, justifyContent: 'center', width: PLAYER },
  players: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  playersChip: { borderWidth: 2 },
  row: { flexDirection: 'row', gap: 6 },
  slot: { alignItems: 'center', borderRadius: 6, borderWidth: 2, height: CELL + 4, justifyContent: 'center', width: CELL + 4 }
})
