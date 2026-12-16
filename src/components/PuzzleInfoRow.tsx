import { JSX, useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text, useTheme } from 'react-native-paper'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'

import { useDifficultyVibrantColors } from '@/hooks/useDifficultyColors'
import { INFO_ROW_SWEEP_DELAY_MS } from '@/modes/shared/sceneReveal'
import type { PuzzleDifficultyTier } from '@/utils/puzzleCatalog'

// This row sits at the very top of the screen, so it's the LAST band in the whole-screen opening
// sweep (see sceneReveal.ts): settling in, fading up and easing down into place, once the
// keyboard/pips/word/artwork below it have already begun. A plain fade+settle rather than a
// hand-drawn stroke reveal: unlike everything else in the sweep this is solid rn-paper chrome, not
// an SVG path with anything to trace.
const ENTRANCE_DURATION_MS = 260
const ENTRANCE_TRANSLATE_Y = 8

const DIFFICULTY_LABELS: Record<PuzzleDifficultyTier, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard'
}

// Some pack labels are generated as "<Group> <Specific>" (e.g. "Theme Superheroes", "Geography
// National Parks") - run together inside the hint pill they read like a garbled sentence, so the
// group word gets split into its own "|" segment, matching every other join in that pill.
const GROUP_LABEL_PREFIXES = ['Theme', 'Geography']

export const formatCatalogLabel = (label: string): string => {
  const prefix = GROUP_LABEL_PREFIXES.find((p) => label.startsWith(`${p} `))
  return prefix ? `${prefix} | ${label.slice(prefix.length + 1)}` : label
}

// One board's theme, for the room the row holds (PuzzleInfoRowProps' reserveFor).
export type PuzzleInfoRoom = { difficultyTier?: PuzzleDifficultyTier; hint?: string }

export type PuzzleInfoRowProps = {
  difficultyTier?: PuzzleDifficultyTier
  packLabel?: string
  hint?: string
  // Every board this row will show before it's remounted (a Jumble round's answers), so it holds the
  // room the tallest theme needs and the board never moves from one to the next; this board alone when
  // left out.
  reserveFor?: readonly PuzzleInfoRoom[]
  // Game.tsx's own gameReady. See Keyboard.tsx's identical `started` prop comment for the shared
  // convention. Defaults true so a row mounted without wiring the real signal still gets a plain
  // on-mount entrance rather than sitting permanently hidden.
  started?: boolean
}

const themeSegmentsOf = (packLabel: string | undefined, hint: string | undefined): string[] => [packLabel ? formatCatalogLabel(packLabel) : undefined, hint].filter((segment): segment is string => Boolean(segment))

// The puzzle's theme: its pack and any clue, with the difficulty as a caption under them, led by a dot
// in its color so it reads at a glance (Jay, 2026-12-16: "the category with the difficulty as a label
// caption under it. It's not pressable so it shouldn't be a pill", then "fixed to the left, and there
// should be a colored dot / badge before the difficulty"). Always shown, never a hint.
const Theme = ({ difficultyTier, segments, color, captionColor, dotColor }: { difficultyTier?: PuzzleDifficultyTier; segments: string[]; color?: string; captionColor?: string; dotColor?: string }): JSX.Element => (
  <View style={styles.theme}>
    {segments.length > 0 ? (
      <Text testID='puzzle-theme' accessibilityLabel={segments.join('. ')} numberOfLines={2} style={[styles.themeText, color ? { color } : null]}>
        {segments.join(' · ')}
      </Text>
    ) : null}
    {difficultyTier ? (
      <View style={styles.difficulty} accessible accessibilityLabel={`Difficulty: ${DIFFICULTY_LABELS[difficultyTier]}`}>
        <View testID='difficulty-dot' style={[styles.dot, dotColor ? { backgroundColor: dotColor } : null]} />
        <Text style={[styles.caption, captionColor ? { color: captionColor } : null]}>{DIFFICULTY_LABELS[difficultyTier]}</Text>
      </View>
    ) : null}
  </View>
)

export const PuzzleInfoRow = ({ difficultyTier, packLabel, hint, reserveFor, started = true }: PuzzleInfoRowProps): JSX.Element | null => {
  const theme = useTheme()
  // easy/medium/hard map onto @rific/auto-paper's success/warning/danger roles (useDifficultyColors):
  // the vibrant one for the dot, as the setup page's Difficulty pill has it.
  const difficultyVibrantColors = useDifficultyVibrantColors()

  const segments = themeSegmentsOf(packLabel, hint)
  const rooms = reserveFor ?? [{ difficultyTier, hint }]

  const entranceOpacity = useSharedValue(0)
  const entranceTranslateY = useSharedValue(ENTRANCE_TRANSLATE_Y)
  useEffect(() => {
    if (!started) return
    entranceOpacity.value = withDelay(INFO_ROW_SWEEP_DELAY_MS, withTiming(1, { duration: ENTRANCE_DURATION_MS, easing: Easing.out(Easing.cubic) }))
    entranceTranslateY.value = withDelay(INFO_ROW_SWEEP_DELAY_MS, withTiming(0, { duration: ENTRANCE_DURATION_MS, easing: Easing.out(Easing.cubic) }))
    // started is only ever set true once per Game instance (see its own prop comment), and nothing
    // else here ever changes identity in a way that should re-fire this one-shot entrance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started])
  const entranceStyle = useAnimatedStyle(() => ({ opacity: entranceOpacity.value, transform: [{ translateY: entranceTranslateY.value }] }))

  if (segments.length === 0 && !difficultyTier) return null

  return (
    <View style={styles.hintSlot}>
      <View style={styles.stage}>
        {/* The room the row takes, held from the start: every board in reserveFor laid out here at the
          row's full width, side by side, so the band is as tall as the tallest theme (a long pack name or
          clue wraps) and the board below never moves from one to the next. None of it is seen or read.
          The row itself sits over it at the top, centered in the first 38pt, level with the corners. */}
        <View testID='hint-room' style={styles.room} pointerEvents='none' aria-hidden accessibilityElementsHidden importantForAccessibility='no-hide-descendants'>
          {rooms.map((room, index) => (
            <View key={index} style={styles.roomCopy}>
              <Theme difficultyTier={room.difficultyTier} segments={themeSegmentsOf(packLabel, room.hint)} />
            </View>
          ))}
        </View>
        <Animated.View style={[styles.shown, entranceStyle]}>
          <Theme difficultyTier={difficultyTier} segments={segments} color={theme.colors.onSurface} captionColor={theme.colors.onSurfaceVariant} dotColor={difficultyTier ? difficultyVibrantColors[difficultyTier] : undefined} />
        </Animated.View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  // The system font, not the label lettering: the board's difficulty keeps it for readability (Jay,
  // 2026-11-25: "anything that's a title, nothing that's a label or need good readability").
  caption: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, lineHeight: 14, textTransform: 'uppercase' },
  difficulty: { alignItems: 'center', columnGap: 5, flexDirection: 'row' },
  dot: { borderRadius: 4, height: 8, width: 8 },
  // Lines up with the corner buttons the screen floats over this same band (@tastic/hud's
  // CornerActionButtons: a 40pt IconButton with Paper's 6pt margin, placed 8pt in from the safe-area
  // edge). The back arrow's box ends 8 + 6 + 40 = 54pt in from the left, so paddingLeft 62 starts the
  // theme 8pt past it. On the right the cog and Hint's lightbulb beside it (BoardHint) end
  // 8 + 52 + 6 + 40 = 106pt in, so paddingRight 114 stops it 8pt short. The buttons' centers sit
  // 8 + 6 + 20 = 34pt below the safe-area top, so marginTop 15 plus half of minHeight (19) puts the
  // theme's center level with them.
  // The room (see the row's render) is the band's height: 38 at least, more if a theme wraps.
  hintSlot: { alignSelf: 'stretch', marginBottom: 4, marginTop: 15, paddingLeft: 62, paddingRight: 114 },
  room: { flexDirection: 'row', minHeight: 38, opacity: 0, overflow: 'hidden' },
  roomCopy: { flexShrink: 0, width: '100%' },
  shown: { justifyContent: 'center', left: 0, minHeight: 38, position: 'absolute', right: 0, top: 0 },
  // The row's own box inside the slot's padding, so the row laid over the room spans exactly its width.
  stage: { alignSelf: 'stretch' },
  theme: { alignItems: 'flex-start', rowGap: 1 },
  themeText: { fontSize: 15, fontWeight: '600', lineHeight: 19 }
})
