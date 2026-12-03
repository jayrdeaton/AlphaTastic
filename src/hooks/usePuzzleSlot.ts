import { useMemo, useRef, useState } from 'react'
import { useDispatch, useStore } from 'react-redux'

import type { PuzzleGameId } from '@/constants/games'
import { roundActions } from '@/redux/roundSlice'
import type { RootState } from '@/redux/store'
import { playerKeyFor } from '@/utils/players'
import { type AnySavedPuzzleBoard, pickUpPuzzleBoard, type SavedPuzzleBoard } from '@/utils/puzzleBoards'

export type PuzzleSlot<G extends PuzzleGameId> = {
  // The waiting puzzle to put back on the board (see pickUpPuzzleBoard), or null to draw a new one.
  pickUp: (options: object, packKeys: readonly string[]) => SavedPuzzleBoard<G> | null
  // The board as it stands: the first time for a puzzle it takes the slot, after that it only updates
  // the same puzzle (one solved or abandoned meanwhile stays gone).
  keep: (board: SavedPuzzleBoard<G>) => void
  // The solve's time so far, as the board's clock stops.
  keepTime: (id: string, elapsedMs: number) => void
  // Solved: the slot is empty for the next puzzle.
  clear: (id: string) => void
}

// One puzzle game's waiting puzzle for the player at the board (round.puzzleBoards, see
// utils/puzzleBoards.ts), whoever was active as it mounted: a solo board never changes hands. Off
// (`enabled` false) for a Pass & Play turn, which is never saved: then it picks nothing up and keeps
// nothing.
export const usePuzzleSlot = <G extends PuzzleGameId>(game: G, enabled: boolean): PuzzleSlot<G> => {
  const dispatch = useDispatch()
  const store = useStore<RootState>()
  const [playerKey] = useState(() => {
    const { profileId, seatId } = store.getState().activePlayer
    return playerKeyFor(profileId, seatId)
  })
  const keptIdRef = useRef<string | null>(null)

  return useMemo(
    () => ({
      pickUp: (options, packKeys) => (enabled ? pickUpPuzzleBoard(game, store.getState().round.puzzleBoards[game]?.[playerKey] as SavedPuzzleBoard<G> | undefined, options, packKeys) : null),
      keep: (board) => {
        if (!enabled) return
        const action = keptIdRef.current === board.id ? roundActions.savePuzzleBoard : roundActions.startPuzzleBoard
        keptIdRef.current = board.id
        dispatch(action({ game, playerKey, board: board as AnySavedPuzzleBoard }))
      },
      keepTime: (id, elapsedMs) => {
        if (enabled) dispatch(roundActions.setPuzzleBoardTime({ game, playerKey, id, elapsedMs }))
      },
      clear: (id) => {
        if (enabled) dispatch(roundActions.clearPuzzleBoard({ game, playerKey, id }))
      }
    }),
    [dispatch, store, game, playerKey, enabled]
  )
}
