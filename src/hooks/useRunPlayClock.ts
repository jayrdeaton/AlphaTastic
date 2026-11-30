import { useEffect } from 'react'
import { AppState, type AppStateStatus } from 'react-native'

import type { PlayClock } from '@/utils/playClock'

// Runs a play clock while `running` and the app is in front. It stops in the AppState event itself rather
// than on the next render, which a suspended app may not reach until it's back. Anything but the two
// states that say otherwise counts as in front (iOS can start out 'unknown').
export const useRunPlayClock = (clock: PlayClock, running: boolean): void => {
  useEffect(() => {
    const sync = (state: AppStateStatus) => clock.setRunning(running && state !== 'background' && state !== 'inactive')
    sync(AppState.currentState)
    const subscription = AppState.addEventListener('change', sync)
    return () => {
      subscription.remove()
      clock.setRunning(false)
    }
  }, [clock, running])
}
