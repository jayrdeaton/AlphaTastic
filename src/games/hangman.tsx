import { useKeepAwake } from '@rific/core'
import { type GameDefinition } from '@tastic/shell'
import { useLocalSearchParams } from 'expo-router'
import { JSX } from 'react'

import { GameScreen } from '@/components/GameScreen'
import { useHangmanLoadout } from '@/components/HangmanLoadout'
import { HangmanStatsSections } from '@/components/HangmanStats'
import { gameRules } from '@/components/RulesSheet'
import { HANGMAN_GAME_ID } from '@/constants/games'
import { parsePlayMode } from '@/utils/navigation'

import { gameGuide } from './gameGuide'
import { HangmanPreview } from './hangmanPreview'

// The board: `mode` is a player's own puzzle (solo) or a written word (pnp), and `door` 'pnp' on a
// solo board is the table's turns from the packs (see gameHref). Keyed on both: a share link can pop
// back to a written word's board in place, and a changed `mode` param has to give a fresh screen.
const HangmanPlayScreen = (): JSX.Element => {
  const params = useLocalSearchParams<{ mode?: string; door?: string }>()
  const mode = parsePlayMode(params.mode)
  const door = params.door === undefined ? mode : parsePlayMode(params.door)
  useKeepAwake('game')
  return <GameScreen key={`${mode}:${door}`} mode={mode} door={door} />
}

export const hangman: GameDefinition = {
  id: HANGMAN_GAME_ID,
  title: 'Hangman',
  blurb: 'Guess the word before the drawing is finished.',
  Preview: HangmanPreview,
  reducers: {},
  // One to eight at the shell's table (Jay, 2026-12-10), the seats this app's own (pack.useTable).
  maxPlayers: 8,
  passAndPlay: true,
  useLoadout: useHangmanLoadout,
  PlayScreen: HangmanPlayScreen,
  // The round is saved on every guess, so a cold launch comes back to the board.
  resumable: true,
  keepStatusBar: true,
  StatsSections: HangmanStatsSections,
  // The Rules row in its Settings, on its setup page and over its board.
  Rules: gameRules(HANGMAN_GAME_ID),
  guide: gameGuide(HANGMAN_GAME_ID)
}
