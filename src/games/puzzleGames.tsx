import type { GameDefinition, GamePreviewProps } from '@tastic/shell'
import { useLocalSearchParams } from 'expo-router'
import { ComponentType, JSX } from 'react'
import { Portal } from 'react-native-paper'

import { CryptogramScreen } from '@/components/CryptogramScreen'
import { JumbleScreen } from '@/components/JumbleScreen'
import { PuzzleGameArt } from '@/components/PuzzleArt'
import { PuzzlePnpRound, type PuzzleTurnProps } from '@/components/PuzzlePnpRound'
import { puzzleStatsSections } from '@/components/PuzzleStats'
import { gameRules } from '@/components/RulesSheet'
import { WordSearchScreen } from '@/components/WordSearchScreen'
import { CRYPTOGRAM_GAME_ID, JUMBLE_GAME_ID, type PuzzleGameId, WORD_SEARCH_GAME_ID } from '@/constants/games'

import { gameGuide } from './gameGuide'
import { OWN_LOADOUT } from './ownLoadout'

const puzzleGame = (id: PuzzleGameId, title: string, blurb: string, Screen: ComponentType<{ turn?: PuzzleTurnProps }>): GameDefinition => {
  // Its own Portal host keeps the fireworks, the solved card and the turn card with this screen. Two or
  // more at the table play it by turns (`mode=pnp`, see PuzzlePnpRound).
  const PlayScreen = (): JSX.Element => {
    const { mode } = useLocalSearchParams<{ mode?: string }>()
    return <Portal.Host>{mode === 'pnp' ? <PuzzlePnpRound game={id} Screen={Screen} /> : <Screen />}</Portal.Host>
  }
  const Preview = ({ width, height }: GamePreviewProps): JSX.Element => <PuzzleGameArt game={id} width={width} height={height} />
  return { id, title, blurb, Preview, reducers: {}, useLoadout: OWN_LOADOUT, PlayScreen, keepStatusBar: true, StatsSections: puzzleStatsSections(id), Rules: gameRules(id), guide: gameGuide(id) }
}

export const wordSearch = puzzleGame(WORD_SEARCH_GAME_ID, 'Word Search', 'Find every word hidden in a grid themed by your puzzle packs.', WordSearchScreen)
export const jumble = puzzleGame(JUMBLE_GAME_ID, 'Jumble', 'Put the letters back in order to spell answers from your packs.', JumbleScreen)
export const cryptogram = puzzleGame(CRYPTOGRAM_GAME_ID, 'Cryptogram', 'Crack the letter code to reveal the answer.', CryptogramScreen)
