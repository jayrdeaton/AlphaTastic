import type { Profile } from '@tastic/profile'

import type { PuzzleGameId } from '@/constants/games'

import { getSeatIdentity, pickFairGuesser, type PnpPlayer } from './pnpSession'

// A puzzle game's Pass & Play session (Jay, 2026-11-29: a race against the clock for points). Each turn
// is timed by the turn player's own timer setting, and scores a point for every word found (Word
// Search), answer unscrambled (Jumble) or code word cracked (Cryptogram) before time runs out.
//
// It plays at Hangman's table (the same seats, round.pnp.session.players) but keeps its own standings,
// one session per game, so a puzzle game never touches Hangman's standings, turn or word waiting. Not
// saved, like the puzzle boards themselves: a relaunch starts every puzzle session over.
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
