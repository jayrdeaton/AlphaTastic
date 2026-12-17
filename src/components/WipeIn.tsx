import { JSX, type ReactNode, useEffect, useState } from 'react'
import { type LayoutChangeEvent, type StyleProp, StyleSheet, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'

import { DRAW_EASING, DRAW_MS } from '@/modes/shared/sketchShapes'

export type WipeInProps = {
  // False shows it as it is, with no wipe (a board that doesn't open the sweep, as Jumble's next answer).
  enabled?: boolean
  // Holds it hidden until true (Hangman's header waits for its board to be measured); it wipes in once.
  start?: boolean
  delayMs?: number
  durationMs?: number
  // How far past its own box the piece draws (a tile's shadow), kept clear of the wipe's edge.
  bleed?: number
  style?: StyleProp<ViewStyle>
  testID?: string
  // Its box, bleed included, as it's laid out (Jumble's drag reads where each tile and blank sits).
  onLayout?: (event: LayoutChangeEvent) => void
  children: ReactNode
}

// A piece of a board wiped in from the left as the board opens, its part of the whole screen's sweep
// (sceneReveal.ts; Jay, 2026-12-16: the puzzle boards and the header came in all at once, where Hangman's
// board builds itself up). The piece is laid out where it ends up from the start, so nothing around it
// moves: a box clips it, slid out to the left by the part not shown yet, and the piece inside slides back
// by the same, so it stays put while the box's right edge sweeps across it. Transforms, not a width, so
// it's the same on the web and on a device. It stays hidden until its box is measured.
export const WipeIn = ({ enabled = true, start = true, delayMs = 0, durationMs = DRAW_MS, bleed = 0, style, testID, onLayout, children }: WipeInProps): JSX.Element => {
  const progress = useSharedValue(enabled ? 0 : 1)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!enabled || !start) return
    progress.value = withDelay(delayMs, withTiming(1, { duration: durationMs, easing: DRAW_EASING }))
    // Once, when it starts: a later delay or duration doesn't start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start])
  const handleLayout = (event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width)
    onLayout?.(event)
  }
  const box = useAnimatedStyle(() => ({ opacity: width === 0 && progress.value < 1 ? 0 : 1, transform: [{ translateX: -(1 - progress.value) * width }] }), [width])
  const piece = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - progress.value) * width }] }), [width])
  return (
    <Animated.View testID={testID} onLayout={handleLayout} style={[styles.box, bleed > 0 && { margin: -bleed, padding: bleed }, style, box]}>
      <Animated.View style={piece}>{children}</Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden' }
})
