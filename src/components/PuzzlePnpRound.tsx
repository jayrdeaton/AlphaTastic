import { JSX, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector, useStore } from 'react-redux'

import { useProfilesActions } from '@/hooks/useProfiles'
import { roundActions } from '@/redux/roundSlice'
import type { RootState } from '@/redux/store'
import { getSeatPlayer } from '@/utils/packTurns'
import { getSeatIdentity, pickNextTurn } from '@/utils/pnpSession'

import { PnpHandoffDialog } from './PnpHandoffDialog'

export type PuzzlePnpResult = {
  won: boolean
  elapsedMs?: number
  score?: number
  hints?: number
  message: string
}

type Props = {
  gameLabel: string
  renderTurn: (turnId: string, turnIndex: number, onComplete: (result: PuzzlePnpResult) => void) => ReactNode
}

export const PuzzlePnpRound = ({ gameLabel, renderTurn }: Props): JSX.Element => {
  const dispatch = useDispatch()
  const store = useStore<RootState>()
  const { selectPlayer } = useProfilesActions()
  const session = useSelector((state: RootState) => state.round.pnp.session)
  const profiles = useSelector((state: RootState) => state.profiles)
  const [turnIndex, setTurnIndex] = useState(0)
  const [handoff, setHandoff] = useState(true)
  const [handoffMessage, setHandoffMessage] = useState(`Pass the device to start ${gameLabel}.`)

  const turnId = useMemo(() => (session.turnId && session.players.some((player) => player.id === session.turnId) ? session.turnId : pickNextTurn(session)), [session])

  useEffect(() => {
    dispatch(roundActions.setPuzzlePnpTurn(turnId))
  }, [dispatch, turnId])

  useEffect(() => {
    const player = getSeatPlayer(store.getState(), turnId)
    if (player) selectPlayer(player.profileId, player.seatId)
  }, [store, selectPlayer, turnId])

  const identity = getSeatIdentity(session.players, turnId, profiles)

  const handleComplete = useCallback(
    (result: PuzzlePnpResult) => {
      dispatch(roundActions.recordPuzzlePnpResult({ seatId: turnId, result: result.won ? 'win' : 'loss' }))
      const nextSession = store.getState().round.pnp.session
      const nextTurnId = pickNextTurn({ ...nextSession, turnId })
      dispatch(roundActions.setPuzzlePnpTurn(nextTurnId))
      setHandoffMessage(result.message)
      setTurnIndex((current) => current + 1)
      setHandoff(true)
    },
    [dispatch, store, turnId]
  )

  const handleReady = useCallback(() => setHandoff(false), [])

  return (
    <>
      {!handoff ? <>{renderTurn(turnId, turnIndex, handleComplete)}</> : null}
      <PnpHandoffDialog visible={handoff} guesserName={identity.name} guesserProfile={identity.profile} writerName='Pass & Play' messageOverride={handoffMessage} onReady={handleReady} />
    </>
  )
}
