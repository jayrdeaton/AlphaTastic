import { useIsFocused } from 'expo-router'
import { createContext, JSX, type ReactNode, useContext, useEffect, useState } from 'react'
import { Portal } from 'react-native-paper'
import { useSelector } from 'react-redux'

import type { GameId } from '@/constants/games'
import { GUIDE_VERSION, guideSlices } from '@/redux/guideSlice'
import type { RootState } from '@/redux/store'

import { HowToPlay } from './HowToPlay'

// Long enough for the screen to have come in and the board to show, as in HexFleet.
const GUIDE_DELAY_MS = 700

// Whether the game's How to Play cards are over its board, or about to be.
const GuideCoveringContext = createContext(false)
export const useGuideCovering = (): boolean => useContext(GuideCoveringContext)

// A game's play screen, with its How to Play cards over the board the first time it's started, however
// the player got there (Ready, a pack's puzzle, a share link). At the start of the game rather than on
// its tile's first tap, where the shell shows them (Jay, 2026-11-30: HexFleet's way is the right one).
// Until they're closed the board is covered (useGuideCovering): Hangman's takes no guess and shows no
// prompt or hand-off, and a puzzle game's takes no typing, runs no clock and hands over no turn. Its own
// Portal host keeps everything the game draws over its board with this screen.
export const GameStartGuide = ({ game, children }: { game: GameId; children: ReactNode }): JSX.Element => {
  const focused = useIsFocused()
  const covering = useSelector((state: RootState) => guideSlices[game].selectVersionSeen(state) < GUIDE_VERSION)
  const [due, setDue] = useState(false)
  useEffect(() => {
    if (!covering || !focused) return
    const timeout = setTimeout(() => setDue(true), GUIDE_DELAY_MS)
    return () => clearTimeout(timeout)
  }, [covering, focused])
  return (
    <Portal.Host>
      <GuideCoveringContext.Provider value={covering}>{children}</GuideCoveringContext.Provider>
      <HowToPlay game={game} visible={covering && due && focused} />
    </Portal.Host>
  )
}
