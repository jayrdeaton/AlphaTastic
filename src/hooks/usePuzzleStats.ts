import { useCallback } from 'react'
import { useDispatch, useStore } from 'react-redux'

import type { PuzzleGameId } from '@/constants/games'
import { puzzleStatsActions } from '@/redux/puzzleStatsSlice'
import type { RootState } from '@/redux/store'

// Records a puzzle solved alone (puzzleStatsSlice.ts) for whoever is playing as it's solved: their
// profile's record and the device's, or the device's alone for a guest.
export const useRecordPuzzleSolve = (game: PuzzleGameId): ((timeMs: number, hints: number) => void) => {
  const dispatch = useDispatch()
  const store = useStore<RootState>()
  return useCallback((timeMs: number, hints: number) => dispatch(puzzleStatsActions.recordSolve({ game, profileId: store.getState().activePlayer.profileId, timeMs, hints })), [dispatch, store, game])
}
