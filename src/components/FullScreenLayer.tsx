import { createContext, JSX, type ReactNode, useContext, useEffect, useState } from 'react'
import { Freeze } from 'react-freeze'
import { StyleSheet, useWindowDimensions } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'

import { REFLOW_EASING } from '@/constants/loadoutMotion'

import { BoardBackground } from './BoardBackground'

// How long a layer takes to slide in or out.
export const LAYER_MS = 300
// How long after it starts sliding away a layer freezes: its slide, which runs on the UI thread, and a margin, since
// this is a timer on the JS one and a layer frozen early would vanish before it reached the edge.
export const FREEZE_AFTER_MS = LAYER_MS + 100

// Whether the layer a view is in is up, and every layer around it: false while it waits off the edge. A screen's
// header in one places the toasts only while it's up (ScreenHeader): Choose Packs and its pages stay mounted while
// away, and a header still counted there put the setup page's toasts under a header that wasn't on screen.
const LayerShownContext = createContext(true)
export const useLayerShown = (): boolean => useContext(LayerShownContext)

export type FullScreenLayerProps = {
  visible: boolean
  // Where it slides in from: the bottom for a whole-screen modal (Choose Packs), the right for a page
  // inside one (a pack's puzzles, the pack editor), the way a page pushes in.
  from: 'bottom' | 'right'
  children: ReactNode
}

// A whole screen that slides in over the one beneath, on the same board every screen draws on
// (BoardBackground), and slides back out when it's done (Jay, 2026-10-19: Choose Packs as a whole
// screen rather than a drawer). It stays mounted while away, off the screen's edge, so opening it
// costs nothing (its lists are long), and takes no taps there; whoever renders it keeps its own
// content out of a screen reader's way while it's away. No motion with the system's Reduce Motion
// on: it's just there, or gone.
//
// Once all the way off it's frozen (react-freeze): nothing in it re-renders while it waits, however much of
// what it shows changes, and it catches up in one render as it comes back. Choose Packs' cards follow the
// active player, and a seat shown on the setup page is the active player, its colors the whole app's, so every
// switch of seat re-rendered all 58 of them out of sight: 7,199 of the 9,820 components a switch re-rendered
// (Jay, 2026-12-10: "Why does switching between p1 selection and p6 selection take so long?"). It mounts
// unfrozen, so its first render is still the screen's and a first open costs no more than any other.
export const FullScreenLayer = ({ visible, from, children }: FullScreenLayerProps): JSX.Element => {
  const { width, height } = useWindowDimensions()
  const reduceMotion = useReducedMotion()
  // Told before it freezes, which waits for its slide, so everything in it hears it's gone.
  const layerShown = useLayerShown() && visible
  const shown = useSharedValue(visible ? 1 : 0)
  const [frozen, setFrozen] = useState(false)
  // Thawed in the render that shows it, so it comes in drawn as it is now.
  if (visible && frozen) setFrozen(false)
  useEffect(() => {
    if (visible) return
    const timer = setTimeout(() => setFrozen(true), reduceMotion ? 0 : FREEZE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [visible, reduceMotion])
  useEffect(() => {
    shown.value = reduceMotion ? (visible ? 1 : 0) : withTiming(visible ? 1 : 0, { duration: LAYER_MS, easing: REFLOW_EASING })
  }, [shown, visible, reduceMotion])
  // How far off the edge it waits: the window's height or width, kept in a shared value so a resized
  // window moves it too (read from the render's closure, a page left waiting at a narrower window's
  // width peeked in from the right of a wider one, seen in the web preview).
  const distance = useSharedValue(from === 'bottom' ? height : width)
  useEffect(() => {
    distance.value = from === 'bottom' ? height : width
  }, [distance, from, width, height])
  // Invisible once all the way off, as well, so nothing of it can show while it waits.
  const slideStyle = useAnimatedStyle(() => {
    const offset = (1 - shown.value) * distance.value
    return { opacity: shown.value === 0 ? 0 : 1, transform: from === 'bottom' ? [{ translateY: offset }] : [{ translateX: offset }] }
  }, [from, shown, distance])
  return (
    <Animated.View pointerEvents={visible ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, styles.layer, slideStyle]}>
      <LayerShownContext.Provider value={layerShown}>
        <Freeze freeze={!visible && frozen}>
          <BoardBackground />
          {children}
        </Freeze>
      </LayerShownContext.Provider>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  // Over the loadout's corners (zIndex 10), which it covers while it's up.
  layer: { zIndex: 20 }
})
