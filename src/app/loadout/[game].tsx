import { useGameGuide } from '@tastic/shell'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { JSX, useCallback } from 'react'

import { LoadoutScreen } from '@/components/LoadoutScreen'
import { PuzzleLoadoutScreen } from '@/components/PuzzleLoadoutScreen'
import { HANGMAN_GAME_ID, isPuzzleGameId } from '@/constants/games'

// A game's setup screen, from its card on Home, with the game's own How to Play cards in its Settings. An
// id the pack doesn't have goes Home.
const GameLoadoutRoute = (): JSX.Element => {
  const { game } = useLocalSearchParams<{ game: string }>()
  const { openFor } = useGameGuide()
  const showHowToPlay = useCallback(() => openFor(game), [openFor, game])
  if (game === HANGMAN_GAME_ID) return <LoadoutScreen onShowHowToPlay={showHowToPlay} />
  if (isPuzzleGameId(game)) return <PuzzleLoadoutScreen key={game} game={game} onShowHowToPlay={showHowToPlay} />
  return <Redirect href='/' />
}

export default GameLoadoutRoute
