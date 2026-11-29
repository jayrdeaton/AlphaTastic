import { createGameGuideSlice } from '@tastic/shell'

// Which version of the pack's How to Play cards (constants/guideSteps.tsx) this device has finished or
// skipped, under the store's `guide` key. Bump GUIDE_VERSION when the cards change enough to show again.
export const GUIDE_VERSION = 1

export const guide = createGameGuideSlice('guide')
