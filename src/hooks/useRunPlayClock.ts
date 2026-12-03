import { useEffect, useRef } from 'react'
import { AppState, type AppStateStatus } from 'react-native'

import type { PlayClock } from '@/utils/playClock'

// Runs a play clock while `running` and the app is in front. It stops in the AppState event itself rather
// than on the next render, which a suspended app may not reach until it's back. Anything but the two
// states that say otherwise counts as in front (iOS can start out 'unknown'). `onStop` hears the time
// each time it stops, however it stopped (a saved puzzle keeps it).
export const useRunPlayClock = (clock: PlayClock, running: boolean, onStop?: (elapsedMs: number) => void): void => {
  const onStopRef = useRef(onStop)
  useEffect(() => {
    onStopRef.current = onStop
  })
  useEffect(() => {
    const set = (next: boolean) => {
      const was = clock.isRunning()
      clock.setRunning(next)
      if (was && !next) onStopRef.current?.(clock.elapsedMs())
    }
    const sync = (state: AppStateStatus) => set(running && state !== 'background' && state !== 'inactive')
    sync(AppState.currentState)
    const subscription = AppState.addEventListener('change', sync)
    return () => {
      subscription.remove()
      set(false)
    }
  }, [clock, running])
}
