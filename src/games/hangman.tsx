import { useKeepAwake } from '@rific/core'
import { type GuidelessGameDefinition } from '@tastic/shell'
import { useLocalSearchParams } from 'expo-router'
import { JSX } from 'react'

import { GameScreen } from '@/components/GameScreen'
import { GameStartGuide } from '@/components/GameStartGuide'
import { HangmanStatsSections } from '@/components/HangmanStats'
import { gameRules } from '@/components/RulesSheet'
import { HANGMAN_GAME_ID } from '@/constants/games'
import { parsePlayMode } from '@/utils/navigation'

import { HangmanPreview } from './hangmanPreview'
import { OWN_LOADOUT } from './ownLoadout'

// The board: `mode` is a player's own puzzle (solo) or a written word (pnp), and `door` 'pnp' on a
// solo board is the table's turns from the packs (see gameHref). Keyed on both: a share link can pop
// back to a written word's board in place, and a changed `mode` param has to give a fresh screen.
const HangmanPlayScreen = (): JSX.Element => {
  const params = useLocalSearchParams<{ mode?: string; door?: string }>()
  const mode = parsePlayMode(params.mode)
  const door = params.door === undefined ? mode : parsePlayMode(params.door)
  useKeepAwake('game')
  return (
    <GameStartGuide game={HANGMAN_GAME_ID}>
      <GameScreen key={`${mode}:${door}`} mode={mode} door={door} />
    </GameStartGuide>
  )
}

export const hangman: GuidelessGameDefinition = {
  id: HANGMAN_GAME_ID,
  title: 'Hangman',
  blurb: 'Guess the word before the drawing is finished.',
  Preview: HangmanPreview,
  reducers: {},
  useLoadout: OWN_LOADOUT,
  PlayScreen: HangmanPlayScreen,
  // The round is saved on every guess, so a cold launch comes back to the board.
  resumable: true,
  keepStatusBar: true,
  StatsSections: HangmanStatsSections,
  // Its tile's rules button.
  Rules: gameRules(HANGMAN_GAME_ID)
}
