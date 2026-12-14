import { Easing } from 'react-native-reanimated'

// How the setup page's own layers move. Choose Packs and the pages inside it slide on this curve (see
// FullScreenLayer), and the word source's options cross-fade (Jay, 2026-10-18: switching Packs and Write-In
// was jarring). None of it runs while the page is out of sight, or with the system's Reduce Motion on (see
// LoadoutContext's useLoadoutMotion). The seats' own motion is the shell's (its TableSeats).
//
// An ease in and out (the standard in-out quad curve). A bezier rather than Easing.inOut, which the web's
// layout transitions can't turn into CSS (they fall back to linear, with a warning each time).
export const REFLOW_EASING = Easing.bezier(0.45, 0, 0.55, 1)
// The word source's two sets of options.
export const SOURCE_FADE_MS = 180
