import { useKeepAwake } from '@rific/core'
import type { GameDefinition, GamePreviewProps } from '@tastic/shell'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { ComponentType, JSX, useCallback } from 'react'
import { Portal } from 'react-native-paper'

import { CryptogramScreen } from '@/components/CryptogramScreen'
import { JumbleScreen } from '@/components/JumbleScreen'
import { PuzzleGameArt } from '@/components/PuzzleArt'
import { usePuzzleLoadout } from '@/components/PuzzleLoadout'
import { PuzzlePnpRound, type PuzzleTurnProps } from '@/components/PuzzlePnpRound'
import { puzzleStatsSections } from '@/components/PuzzleStats'
import { gameRules } from '@/components/RulesSheet'
import { WordSearchScreen } from '@/components/WordSearchScreen'
import { CRYPTOGRAM_GAME_ID, JUMBLE_GAME_ID, type PuzzleGameId, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { useActiveGame } from '@/hooks/useActiveGame'
import { parsePlayMode } from '@/utils/navigation'

import { gameGuide } from './gameGuide'

const puzzleGame = (id: PuzzleGameId, title: string, blurb: string, Screen: ComponentType<{ turn?: PuzzleTurnProps }>): GameDefinition => {
  // Its own Portal host keeps the fireworks, the solved card and the turn card with this screen. Two or
  // more at the table play it by turns (`mode=pnp`, see PuzzlePnpRound). Which of the two is open is
  // marked while it's showing, for a cold launch to come back to (pack.ts' resumeHref): the player's
  // saved puzzle, or the table's next turn.
  const PlayScreen = (): JSX.Element => {
    const mode = parsePlayMode(useLocalSearchParams<{ mode?: string }>().mode)
    const { markActive, clearActive } = useActiveGame()
    // A long think over a puzzle doesn't touch the screen, so a phone would lock on it (Settings' Keep Awake).
    useKeepAwake('game')
    useFocusEffect(
      useCallback(() => {
        markActive(mode)
        return clearActive
      }, [markActive, clearActive, mode])
    )
    return <Portal.Host>{mode === 'pnp' ? <PuzzlePnpRound game={id} Screen={Screen} /> : <Screen />}</Portal.Host>
  }
  const Preview = ({ width, height }: GamePreviewProps): JSX.Element => <PuzzleGameArt game={id} width={width} height={height} />
  // Its part of the shell's table, one to eight at it (Jay, 2026-12-10).
  const useLoadout = () => usePuzzleLoadout(id)
  // Resumable since its puzzles are saved (Jay, 2026-12-03): a launch comes back to the board it left.
  return { id, title, blurb, Preview, reducers: {}, maxPlayers: 8, passAndPlay: true, useLoadout, PlayScreen, resumable: true, keepStatusBar: true, StatsSections: puzzleStatsSections(id), Rules: gameRules(id), guide: gameGuide(id) }
}

export const wordSearch = puzzleGame(WORD_SEARCH_GAME_ID, 'Word Search', 'Find every word hidden in a grid themed by your puzzle packs.', WordSearchScreen)
export const jumble = puzzleGame(JUMBLE_GAME_ID, 'Jumble', 'Put the letters back in order to spell answers from your packs.', JumbleScreen)
export const cryptogram = puzzleGame(CRYPTOGRAM_GAME_ID, 'Cryptogram', 'Crack the letter code to reveal the answer.', CryptogramScreen)
