import { TouchableRipple } from '@rific/feedback-press'
import { JSX, useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { Icon, Text, useTheme } from 'react-native-paper'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'

import { useDifficultyOnVibrantColors, useDifficultyVibrantColors } from '@/hooks/useDifficultyColors'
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

const formatCatalogLabel = (label: string): string => {
  const prefix = GROUP_LABEL_PREFIXES.find((p) => label.startsWith(`${p} `))
  return prefix ? `${prefix} | ${label.slice(prefix.length + 1)}` : label
}

// One board's pills, for the room they need with the Hint open (PuzzleInfoRowProps' reserveFor).
export type PuzzleInfoRoom = { difficultyTier?: PuzzleDifficultyTier; hint?: string }

export type PuzzleInfoRowProps = {
  difficultyTier?: PuzzleDifficultyTier
  packLabel?: string
  hint?: string
  // Every board this row will show before it's remounted (a Jumble round's answers), so it holds the
  // room the tallest needs with its Hint open; this board alone when left out.
  reserveFor?: readonly PuzzleInfoRoom[]
  // Hangman's Hint: the pill starts closed, and a press opens it (which counts as a hint). Without
  // onRevealHint the pill is the puzzle's theme, open from the start and never counted: the puzzle
  // games' (Jay, 2026-12-16), whose hint is Reveal Letter on the board.
  hintRevealed?: boolean
  onRevealHint?: () => void
  // Game.tsx's own gameReady. See Keyboard.tsx's identical `started` prop comment for the shared
  // convention. Defaults true so a row mounted without wiring the real signal still gets a plain
  // on-mount entrance rather than sitting permanently hidden.
  started?: boolean
}

const hintSegmentsOf = (packLabel: string | undefined, hint: string | undefined): string[] => [packLabel ? formatCatalogLabel(packLabel) : undefined, hint].filter((segment): segment is string => Boolean(segment))

export const PuzzleInfoRow = ({ difficultyTier, packLabel, hint, reserveFor, hintRevealed = false, onRevealHint, started = true }: PuzzleInfoRowProps): JSX.Element | null => {
  const theme = useTheme()
  const tertiaryColor = theme.colors.tertiary
  // The hint pill is FILLED with tertiary and draws its icon/text in onTertiary, rather than
  // tinting them tertiary against the surface the way the pips below do. tertiary is derived from
  // whatever accent the player picked (see Theme.tsx / @rific/auto-paper), and at the pale end of
  // that range - yellows especially - tertiary-on-surface text washes out to nearly unreadable.
  // onTertiary is the one color the palette guarantees is legible against tertiary, in both the
  // light and dark variants, so pairing them keeps the label readable for every accent choice.
  const onTertiaryColor = theme.colors.onTertiary
  // easy/medium/hard map onto @rific/auto-paper's success/warning/danger theme roles - see
  // useDifficultyColors. Shared with the loadout's difficulty picker's own CHECKED segment, so
  // both reflect the exact same solid-vibrant fill rather than the muted container tint an
  // unchecked segment gets there - this pill has no "unselected" state to distinguish itself
  // from, so it's always the vibrant one.
  const difficultyVibrantColors = useDifficultyVibrantColors()
  const difficultyOnVibrantColors = useDifficultyOnVibrantColors()

  // Difficulty sits in its own pill, always visible when known - unlike the hint, glancing at it
  // isn't "getting help", so it doesn't route through hintRevealed (which onSolved reports for the
  // no-hints achievement; see achievements.ts). The pack it was drawn from and the derived
  // category/artist/year hint share a second pill next to it, revealed together by "Show hint".
  const hintSegments = hintSegmentsOf(packLabel, hint)
  const hasHintContent = hintSegments.length > 0
  const hasInfoRow = Boolean(difficultyTier) || hasHintContent
  const hintAccessibilityLabel = hintSegments.join('. ')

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

  if (!hasInfoRow) return null

  const rooms = reserveFor ?? [{ difficultyTier, hint }]
  return (
    <View style={styles.hintSlot}>
      <View style={styles.stage}>
        {/* The room the row takes with its Hint open, held from the start, so opening it (its text can
          wrap, and push the pill onto a row of its own) never moves the board below (Jay, 2026-12-15).
          Every board in reserveFor is laid out here at the row's full width, side by side, so the band
          is as tall as the tallest; none of it is seen or read. The row itself sits over it at the top,
          centered in the first 38pt as it always was. */}
        <View testID='hint-room' style={styles.room} pointerEvents='none' aria-hidden accessibilityElementsHidden importantForAccessibility='no-hide-descendants'>
          {rooms.map((room, index) => {
            const segments = hintSegmentsOf(packLabel, room.hint)
            return (
              <View key={index} style={[styles.infoRow, styles.roomCopy]}>
                {room.difficultyTier ? (
                  <View style={[styles.pill, styles.roomPill]}>
                    <Text style={styles.pillTextStrong}>{DIFFICULTY_LABELS[room.difficultyTier]}</Text>
                  </View>
                ) : null}
                {segments.length > 0 ? (
                  <View style={[styles.pill, styles.roomPill]}>
                    <View style={styles.hintPill}>
                      <Icon source='lightbulb-on' size={15} />
                      <Text style={styles.pillText} numberOfLines={2}>
                        {segments.join('  |  ')}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>
            )
          })}
        </View>
        <Animated.View style={[styles.shown, entranceStyle]}>
          <View style={styles.infoRow}>
            {difficultyTier ? (
              <View style={[styles.pill, { backgroundColor: difficultyVibrantColors[difficultyTier], borderColor: difficultyVibrantColors[difficultyTier] }]} accessibilityLabel={`Difficulty: ${DIFFICULTY_LABELS[difficultyTier]}`}>
                <Text style={[styles.pillTextStrong, { color: difficultyOnVibrantColors[difficultyTier] }]}>{DIFFICULTY_LABELS[difficultyTier]}</Text>
              </View>
            ) : null}
            {hasHintContent && !onRevealHint ? (
              <View testID='puzzle-theme' accessibilityLabel={hintAccessibilityLabel} style={[styles.pill, { backgroundColor: tertiaryColor, borderColor: tertiaryColor }]}>
                <View style={styles.hintPill}>
                  <Icon source='lightbulb-on' size={15} color={onTertiaryColor} />
                  <Text style={[styles.pillText, { color: onTertiaryColor }]} numberOfLines={2}>
                    {hintSegments.join('  |  ')}
                  </Text>
                </View>
              </View>
            ) : hasHintContent ? (
              // One persistent TouchableRipple across both states (not a View/TouchableRipple
              // swap keyed on hintRevealed) - swapping component type on press unmounts the
              // touchable mid-gesture, tearing down the native view its ripple/underlay
              // animation is running on before it has time to play. Keeping the same element
              // and only changing its content/disabled state lets that animation finish
              // naturally. TouchableRipple itself (not Button) imposes no padding/min-height of
              // its own, so it still matches the difficulty pill's geometry exactly. The
              // @rific/feedback-press wrapper (not react-native-paper's own) fires the app's
              // haptic-setting-aware selection tap on top of that for free.
              <TouchableRipple onPress={onRevealHint} disabled={hintRevealed} accessibilityRole='button' accessibilityLabel={hintRevealed ? hintAccessibilityLabel : 'Show hint'} hitSlop={8} style={[styles.pill, { backgroundColor: tertiaryColor, borderColor: tertiaryColor }]}>
                <View style={styles.hintPill}>
                  <Icon source={hintRevealed ? 'lightbulb-on' : 'lightbulb-outline'} size={15} color={onTertiaryColor} />
                  <Text style={[styles.pillText, { color: onTertiaryColor }]} numberOfLines={2}>
                    {hintRevealed ? hintSegments.join('  |  ') : 'Hint'}
                  </Text>
                </View>
              </TouchableRipple>
            ) : null}
          </View>
        </Animated.View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  hintPill: { alignItems: 'center', columnGap: 6, flexDirection: 'row' },
  // Lines up with the corner buttons GameScreen floats over this same row (@tastic/hud's
  // CornerActionButtons: a 40pt IconButton with Paper's 6pt margin, placed 8pt in from the safe-area
  // edge). Each button's box therefore ends 8 + 6 + 40 = 54pt in from the side, and paddingHorizontal
  // 62 keeps an 8pt gap so wide pill content stays centered between them instead of drifting
  // underneath. The button's center sits 8 + 6 + 20 = 34pt below the safe-area top, so marginTop 15
  // plus half of minHeight (19) puts the pills' center level with it.
  // The room (see the row's render) is the band's height: 38 at least, more if an open Hint needs it.
  hintSlot: { alignSelf: 'stretch', marginBottom: 4, marginTop: 15, paddingHorizontal: 62 },
  infoRow: { alignItems: 'center', columnGap: 10, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: 6 },
  pill: { borderRadius: 14, borderWidth: 1.5, maxWidth: '100%', overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 5 },
  pillText: { fontSize: 13, textAlign: 'center' },
  pillTextStrong: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' },
  room: { flexDirection: 'row', minHeight: 38, opacity: 0, overflow: 'hidden' },
  roomCopy: { flexShrink: 0, width: '100%' },
  roomPill: { borderColor: 'transparent' },
  shown: { justifyContent: 'center', left: 0, minHeight: 38, position: 'absolute', right: 0, top: 0 },
  // The row's own box inside the slot's padding, so the row laid over the room spans exactly its width.
  stage: { alignSelf: 'stretch' }
})
