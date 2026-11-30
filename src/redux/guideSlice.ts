import { createGameGuideSlice } from '@tastic/shell'

import { CRYPTOGRAM_GAME_ID, type GameId, HANGMAN_GAME_ID, JUMBLE_GAME_ID, WORD_SEARCH_GAME_ID } from '@/constants/games'

// Which version of each game's How to Play cards (constants/guideSteps.tsx) this device has finished or
// skipped, each under its own store key, as the other packs' games keep theirs. Bump GUIDE_VERSION only
// when the cards change enough that everyone should see them again.
export const GUIDE_VERSION = 1

const hangmanGuide = createGameGuideSlice('hangmanGuide')
const wordSearchGuide = createGameGuideSlice('wordSearchGuide')
const jumbleGuide = createGameGuideSlice('jumbleGuide')
const cryptogramGuide = createGameGuideSlice('cryptogramGuide')

export const guideSlices: Record<GameId, ReturnType<typeof createGameGuideSlice>> = {
  [HANGMAN_GAME_ID]: hangmanGuide,
  [WORD_SEARCH_GAME_ID]: wordSearchGuide,
  [JUMBLE_GAME_ID]: jumbleGuide,
  [CRYPTOGRAM_GAME_ID]: cryptogramGuide
}

export const guideReducers = {
  hangmanGuide: hangmanGuide.reducer,
  wordSearchGuide: wordSearchGuide.reducer,
  jumbleGuide: jumbleGuide.reducer,
  cryptogramGuide: cryptogramGuide.reducer
}
