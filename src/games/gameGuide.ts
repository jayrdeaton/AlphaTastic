import type { GameGuide } from '@tastic/shell'

import type { GameId } from '@/constants/games'
import { getGuideSteps } from '@/constants/guideSteps'
import { GUIDE_VERSION, guideSlices } from '@/redux/guideSlice'

// No setting changes what a game's cards say.
const NO_INPUT = {}

// A game's How to Play cards, for its definition (the shell's GameDefinition.guide): over its board the
// first time it's started, however the player got there (Ready, a pack's puzzle, a share link), and from its
// setup page's Settings. At the start rather than on its tile's first tap on Home, the shell's default
// (Jay, 2026-11-30: HexFleet's way is the right one). Until they're closed the board is covered (the shell's
// useGuideCovering): Hangman's takes no guess and shows no prompt or hand-off, and a puzzle game's takes no
// typing, runs no clock and hands over no turn.
export const gameGuide = (game: GameId): GameGuide => ({
  version: GUIDE_VERSION,
  selectVersionSeen: (state) => guideSlices[game].selectVersionSeen(state),
  markSeen: (version) => guideSlices[game].actions.markSeen(version),
  selectInput: () => NO_INPUT,
  getSteps: (_input, { touch }) => getGuideSteps(game, { touch }),
  atStart: true
})
