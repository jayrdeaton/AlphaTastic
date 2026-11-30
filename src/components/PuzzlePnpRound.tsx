import { useIsFocused } from 'expo-router'
import { type ComponentType, JSX, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDispatch, useSelector, useStore } from 'react-redux'

import { CRYPTOGRAM_GAME_ID, JUMBLE_GAME_ID, type PuzzleGameId } from '@/constants/games'
import { useProfilesActions } from '@/hooks/useProfiles'
import { usePuzzleOptions } from '@/hooks/usePuzzleOptions'
import { puzzleStatsActions } from '@/redux/puzzleStatsSlice'
import { roundActions } from '@/redux/roundSlice'
import type { RootState } from '@/redux/store'
import { safeBack } from '@/utils/navigation'
import { getSeatPlayer } from '@/utils/packTurns'
import { getSeatIdentity } from '@/utils/pnpSession'
import { turnDurationMs } from '@/utils/puzzleOptions'
import { getPuzzleSession, getPuzzleStandingRows, hasPuzzleTurns, pickPuzzleTurn } from '@/utils/puzzleSession'

import { useGuideCovering } from './GameStartGuide'
import { formatClock } from './PuzzleScreenParts'
import { PuzzleTurnCard } from './PuzzleTurnCard'

// How a puzzle game's Pass & Play turn went, from its screen: the points it scored, and what the turn
// card says about it after the player's name ("found 6 of 10 words"), with anything else worth knowing
// ("It was ...").
export type PuzzleTurnResult = { points: number; summary: string; detail?: string }
// What a puzzle game's screen is handed for a Pass & Play turn. Its timer and its points are its own
// (see each screen); it calls onEnd once, when the turn is over, or onUnavailable when the player's
// packs can make no puzzle, so there's no turn to play.
export type PuzzleTurnProps = { onEnd: (result: PuzzleTurnResult) => void; onUnavailable: () => void }

// Long enough to see the board as the turn ended (time running out, or the last word found) before the
// card covers it.
const TURN_END_DELAY_MS = 1200

const introFor = (game: PuzzleGameId, durationMs: number): string => {
  const time = formatClock(durationMs)
  if (game === JUMBLE_GAME_ID) return `Unscramble as many answers as you can in ${time}.`
  if (game === CRYPTOGRAM_GAME_ID) return `Crack as many words of the code as you can in ${time}.`
  return `Find as many words as you can in ${time}.`
}

type Phase = 'card' | 'playing' | 'ending'
type LastTurn = { seatId: string } & PuzzleTurnResult

// A puzzle game's Pass & Play (Jay, 2026-11-29: a race against the clock for points; see
// utils/puzzleSession.ts). The table's players take turns, the fair pick choosing who's next, each on a
// fresh puzzle from their own packs and settings, in their own colors (they're made the active player
// for their turn). Between turns a card hands the device over, with how the last turn went and
// everyone's points. A turn left part way through (the board's back arrow) isn't counted: the same
// player is the fair pick again next time. So is one whose packs can make no puzzle: the setup screen
// is left on that player, whose packs they are, or Ready would only hand them the same dead board.
export const PuzzlePnpRound = ({ game, Screen }: { game: PuzzleGameId; Screen: ComponentType<{ turn?: PuzzleTurnProps }> }): JSX.Element => {
  const dispatch = useDispatch()
  const store = useStore<RootState>()
  const focused = useIsFocused()
  const guideCovering = useGuideCovering()
  const { selectPlayer } = useProfilesActions()
  const players = useSelector((state: RootState) => state.round.pnp.session.players)
  const profiles = useSelector((state: RootState) => state.profiles)
  const session = useSelector((state: RootState) => getPuzzleSession(state.round.puzzleSessions, game))
  const { options } = usePuzzleOptions(game)
  const [pickedSeatId, setPickedSeatId] = useState(() => pickPuzzleTurn(players, session))
  const [phase, setPhase] = useState<Phase>('card')
  const [turnCount, setTurnCount] = useState(0)
  const [lastTurn, setLastTurn] = useState<LastTurn | null>(null)
  const endedTurnRef = useRef(-1)
  // A seat that has left the table since it was picked can't play: the fair pick again.
  const seatId = players.some((player) => player.id === pickedSeatId) ? pickedSeatId : pickPuzzleTurn(players, session)

  // The turn's player is the active one while the screen is the one showing: their packs, settings and
  // colors. The setup screen puts its own focused seat back when it's shown again.
  useEffect(() => {
    if (!focused) return
    const player = getSeatPlayer(store.getState(), seatId)
    if (player) selectPlayer(player.profileId, player.seatId)
  }, [focused, seatId, store, selectPlayer])

  // Once the last board has been seen as it ended, the card for the next turn, the fair pick made with
  // the points just added.
  useEffect(() => {
    if (phase !== 'ending') return
    const timeout = setTimeout(() => {
      const state = store.getState()
      setPickedSeatId(pickPuzzleTurn(state.round.pnp.session.players, getPuzzleSession(state.round.puzzleSessions, game)))
      setPhase('card')
    }, TURN_END_DELAY_MS)
    return () => clearTimeout(timeout)
  }, [phase, store, game])

  const handleReady = useCallback(() => {
    setTurnCount((count) => count + 1)
    setPhase('playing')
  }, [])

  // Counted once per turn, however often the screen reports it.
  const handleEnd = useCallback(
    (result: PuzzleTurnResult) => {
      if (endedTurnRef.current === turnCount) return
      endedTurnRef.current = turnCount
      dispatch(roundActions.recordPuzzleTurn({ game, seatId, points: result.points }))
      // The seat's player's stats too: its profile's while on the roster, else a guest's (the device's).
      dispatch(puzzleStatsActions.recordTurn({ game, profileId: getSeatPlayer(store.getState(), seatId)?.profileId ?? null, points: result.points }))
      setLastTurn({ seatId, ...result })
      setPhase('ending')
    },
    [dispatch, store, game, seatId, turnCount]
  )
  const handleUnavailable = useCallback(() => {
    dispatch(roundActions.focusPnpSeat(seatId))
  }, [dispatch, seatId])
  const turn = useMemo(() => ({ onEnd: handleEnd, onUnavailable: handleUnavailable }), [handleEnd, handleUnavailable])

  const next = getSeatIdentity(players, seatId, profiles)
  const last = lastTurn ? getSeatIdentity(players, lastTurn.seatId, profiles) : null
  const message = lastTurn && last ? [`${last.name} ${lastTurn.summary}.`, lastTurn.detail].filter(Boolean).join(' ') : introFor(game, turnDurationMs(options))
  const standings = hasPuzzleTurns(session) ? getPuzzleStandingRows(players, session, profiles) : null

  return (
    <>
      {/* A fresh board each turn, kept as it ended until the card covers it. */}
      {phase !== 'card' ? <Screen key={turnCount} turn={turn} /> : null}
      <PuzzleTurnCard visible={phase === 'card' && focused && !guideCovering} name={next.name} profile={next.profile} message={message} standings={standings} highlightId={lastTurn?.seatId} onReady={handleReady} onBack={safeBack} />
    </>
  )
}
