// Time with the board in front of the player: it only counts while it's running (see useRunPlayClock),
// read off the device's clock, so it's right however rarely anything asks and whether or not JavaScript
// ran in between (an app in the background is suspended).
export type PlayClock = {
  setRunning: (running: boolean) => void
  isRunning: () => boolean
  elapsedMs: () => number
  // Back to zero, still running if it was.
  reset: () => void
}

// `startMs` is time already played: a saved puzzle picked back up carries on from it.
export const createPlayClock = (startMs = 0): PlayClock => {
  let counted = startMs
  let since: number | null = null
  const current = () => (since === null ? 0 : Math.max(0, Date.now() - since))
  return {
    setRunning: (running) => {
      if (running === (since !== null)) return
      counted += current()
      since = running ? Date.now() : null
    },
    isRunning: () => since !== null,
    elapsedMs: () => counted + current(),
    reset: () => {
      counted = 0
      if (since !== null) since = Date.now()
    }
  }
}
