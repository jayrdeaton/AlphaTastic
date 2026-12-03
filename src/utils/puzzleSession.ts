import type { Profile } from '@tastic/profile'

import { PUZZLE_GAME_IDS, type PuzzleGameId } from '@/constants/games'

import { getSeatIdentity, pickFairGuesser, type PnpPlayer } from './pnpSession'

// A puzzle game's Pass & Play session (Jay, 2026-11-29: a race against the clock for points). Each turn
// is timed by the turn player's own timer setting, and scores a point for every word found (Word
// Search), answer unscrambled (Jumble) or code word cracked (Cryptogram) before time runs out.
//
// It plays at Hangman's table (the same seats, round.pnp.session.players) but keeps its own standings,
// one session per game, so a puzzle game never touches Hangman's standings, turn or word waiting. Saved
// with the round (since 2026-12-03, when the boards were), so a relaunch back to the table keeps the
// points; the turn under way when the app went isn't, and its player is the fair pick again.
export type PuzzleStanding = { played: number; points: number }
export type PuzzleSession = { standings: Record<string, PuzzleStanding>; lastTurnId: string | null }
export type PuzzleSessions = Partial<Record<PuzzleGameId, PuzzleSession>>

const NO_STANDING: PuzzleStanding = Object.freeze({ played: 0, points: 0 }) as PuzzleStanding
export const EMPTY_PUZZLE_SESSION: PuzzleSession = Object.freeze({ standings: {}, lastTurnId: null }) as PuzzleSession

export const getPuzzleSession = (sessions: PuzzleSessions, game: PuzzleGameId): PuzzleSession => sessions[game] ?? EMPTY_PUZZLE_SESSION
export const getPuzzleStanding = (session: PuzzleSession, seatId: string): PuzzleStanding => session.standings[seatId] ?? NO_STANDING
export const hasPuzzleTurns = (session: PuzzleSession): boolean => Object.values(session.standings).some((standing) => standing.played > 0)

// Who plays next: whoever has had the fewest turns, ties going around the table after the last turn's
// seat (nobody plays twice in a row), or from the first seat when the session hasn't started. Hangman's
// fair pick (pnpSession.ts).
export const pickPuzzleTurn = (players: PnpPlayer[], session: PuzzleSession): string => pickFairGuesser({ players, standings: session.standings }, session.lastTurnId ?? '')

export const formatPoints = (points: number): string => `${points} ${points === 1 ? 'point' : 'points'}`

// The table's seats with their points, in seat order, for the turn card (PnpStandingsList).
export type PuzzleStandingRow = { id: string; name: string; profile: Profile | null; played: number; points: number }
export const getPuzzleStandingRows = (players: PnpPlayer[], session: PuzzleSession, profiles: readonly Profile[]): PuzzleStandingRow[] => players.map((player) => ({ id: player.id, ...getSeatIdentity(players, player.id, profiles), ...getPuzzleStanding(session, player.id) }))

// A seat's points in every puzzle game: what leaves with it, or carries over to whoever sits there next.
export const seatHasPuzzleTurns = (sessions: PuzzleSessions, seatId: string): boolean => Object.values(sessions).some((session) => session && getPuzzleStanding(session, seatId).played > 0)

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0

// Each game's stored session, checked before it's trusted: a standing only for a seat at the table
// (`seatIds`) that has played, and the last turn's seat only while it's still there.
export const sanitizePuzzleSessions = (value: unknown, seatIds: readonly string[]): PuzzleSessions => {
  const sessions: PuzzleSessions = {}
  if (!isRecord(value)) return sessions
  for (const game of PUZZLE_GAME_IDS) {
    const stored = value[game]
    if (!isRecord(stored)) continue
    const standings: Record<string, PuzzleStanding> = {}
    for (const [seatId, standing] of Object.entries(isRecord(stored.standings) ? stored.standings : {})) {
      if (seatIds.includes(seatId) && isRecord(standing) && isCount(standing.played) && isCount(standing.points) && standing.played > 0) standings[seatId] = { played: standing.played, points: standing.points }
    }
    const lastTurnId = typeof stored.lastTurnId === 'string' && seatIds.includes(stored.lastTurnId) ? stored.lastTurnId : null
    if (Object.keys(standings).length > 0 || lastTurnId) sessions[game] = { standings, lastTurnId }
  }
  return sessions
}
