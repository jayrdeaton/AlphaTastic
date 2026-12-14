import type { PopoverHost } from '@tastic/hud/chrome'
import { useFocusEffect } from 'expo-router'
import { createContext, JSX, type ReactNode, useCallback, useContext, useEffect, useRef } from 'react'
import { BackHandler } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'

// What a game's options on the shell's setup page (its table, TableLoadoutScreen) read from it: the page's
// one popover host (each seat's menus, Difficulty's and the puzzle settings', opening one closing any other)
// and whether the page is out of sight (another screen pushed over it, or the Settings sheet open), handed
// in through the options' props and passed down here so the pieces deep in a game's options needn't be
// handed them one by one.
const LoadoutPopoverContext = createContext<PopoverHost>({ openId: null, toggle: () => {}, close: () => {} })
const LoadoutCoveredContext = createContext(false)

export const useLoadoutPopoverHost = (): PopoverHost => useContext(LoadoutPopoverContext)

// Anything on the page that animates on timers (the art tiles) pauses while it's covered.
export const useLoadoutCovered = (): boolean => useContext(LoadoutCoveredContext)

// Whether the page may animate its own changes (constants/loadoutMotion.ts: the word source's cross-fade):
// never while it's out of sight, so nothing moves under the game, and never with the system's Reduce
// Motion on (reanimated's useReducedMotion, the setting as the app launched).
export const useLoadoutMotion = (): boolean => {
  const covered = useLoadoutCovered()
  const reducedMotion = useReducedMotion()
  return !covered && !reducedMotion
}

export const LoadoutPage = ({ host, covered, children }: { host: PopoverHost; covered: boolean; children: ReactNode }): JSX.Element => (
  <LoadoutCoveredContext.Provider value={covered}>
    <LoadoutPopoverContext.Provider value={host}>{children}</LoadoutPopoverContext.Provider>
  </LoadoutCoveredContext.Provider>
)

// A game's own layers over its setup page (Choose Packs and the pages inside it) and Android back: the
// shell's page closes an open menu first (its listener comes after this one, so runs before it), then this
// closes the top layer (`closeOverlay`, returning whether it closed one), then the router steps back. Losing
// focus closes every layer (`closeAllOverlays`), so coming back finds the page itself. Read through refs, so
// the listener is added once per focus: React Native runs the newest first, and a confirm that opens later
// adds its own.
export const useLoadoutBack = (closeOverlay: () => boolean, closeAllOverlays: () => void): void => {
  const closeOverlayRef = useRef(closeOverlay)
  const closeAllOverlaysRef = useRef(closeAllOverlays)
  useEffect(() => {
    closeOverlayRef.current = closeOverlay
    closeAllOverlaysRef.current = closeAllOverlays
  })
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => closeOverlayRef.current())
      return () => {
        subscription.remove()
        closeAllOverlaysRef.current()
      }
    }, [])
  )
}
