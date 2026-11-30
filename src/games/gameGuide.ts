import type { GameGuide } from '@tastic/shell'

import type { GameId } from '@/constants/games'
import { getGuideSteps } from '@/constants/guideSteps'
import { GUIDE_VERSION, guideSlices } from '@/redux/guideSlice'

// No setting changes what a game's cards say.
const NO_INPUT = {}

// A game's How to Play cards, for its definition (the shell's GameDefinition.guide): shown the first time
// its tile on Home is picked, before its setup page opens, and from that page's Settings, as in the other
// packs.
export const gameGuide = (game: GameId): GameGuide => ({
  version: GUIDE_VERSION,
  selectVersionSeen: (state) => guideSlices[game].selectVersionSeen(state),
  markSeen: (version) => guideSlices[game].actions.markSeen(version),
  selectInput: () => NO_INPUT,
  getSteps: (_input, { touch }) => getGuideSteps(game, { touch })
})
