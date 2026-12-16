import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

import { PUZZLE_GAME_IDS, type PuzzleGameId } from '@/constants/games'
import { isProfileId } from '@/utils/players'

import { isRootRehydrate } from './rehydrate'

// The puzzle games' stats (Jay, 2026-11-29: "Give them real stats"), kept as Hangman's are: the device's
// (every puzzle on it, which is also the guests' record, under Everyone) and each profile's own. Solo
// is a puzzle played alone, solved or abandoned: a puzzle left part way is saved for later, and starting
// a new one over it counts as a loss (Jay, 2026-12-03, as in Hangman). Pass & Play is a turn of the race
// for points (PuzzlePnpRound), counted for the seat's player. No achievements yet. Saved in the root
// blob; a profile's go when it's reset or forgotten (usePlayerData), everything with Reset All. A stored
// game's record from before `abandoned` was counted doesn't check out, and starts over.
export type PuzzleGameStats = {
  solved: number
  abandoned: number
  // Every solve's time added up, for the average, and the fastest.
  solveTimeMs: number
  bestTimeMs: number | null
  // Reveal Letter presses (Jumble and Cryptogram) and Hint pills opened, on the puzzles solved.
  hints: number
  turns: number
  points: number
  bestTurn: number
}
export type PuzzleStatsBucket = Partial<Record<PuzzleGameId, PuzzleGameStats>>
export type PuzzleStatsState = { device: PuzzleStatsBucket; profiles: Record<string, PuzzleStatsBucket> }

export const EMPTY_PUZZLE_GAME_STATS: PuzzleGameStats = Object.freeze({ solved: 0, abandoned: 0, solveTimeMs: 0, bestTimeMs: null, hints: 0, turns: 0, points: 0, bestTurn: 0 }) as PuzzleGameStats

const initialState: PuzzleStatsState = { device: {}, profiles: {} }

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0

const sanitizeGameStats = (value: unknown): PuzzleGameStats | null => {
  if (!isRecord(value)) return null
  const { solved, abandoned, solveTimeMs, bestTimeMs, hints, turns, points, bestTurn } = value
  if (![solved, abandoned, solveTimeMs, hints, turns, points, bestTurn].every(isCount) || !(bestTimeMs === null || isCount(bestTimeMs))) return null
  return { solved, abandoned, solveTimeMs, bestTimeMs, hints, turns, points, bestTurn } as PuzzleGameStats
}

const sanitizeBucket = (value: unknown): PuzzleStatsBucket => {
  if (!isRecord(value)) return {}
  const bucket: PuzzleStatsBucket = {}
  for (const game of PUZZLE_GAME_IDS) {
    const stats = sanitizeGameStats(value[game])
    if (stats) bucket[game] = stats
  }
  return bucket
}

// A stored value that isn't one starts over; a game or a profile that doesn't check out is dropped
// alone.
export const sanitizePuzzleStats = (value: unknown): PuzzleStatsState => {
  if (!isRecord(value)) return initialState
  const profiles = isRecord(value.profiles) ? Object.fromEntries(Object.entries(value.profiles).flatMap(([id, bucket]) => (isProfileId(id) ? [[id, sanitizeBucket(bucket)]] : []))) : {}
  return { device: sanitizeBucket(value.device), profiles }
}

// The device's bucket and, for a profile, theirs: where one result goes.
const bucketsFor = (state: PuzzleStatsState, profileId: string | null): PuzzleStatsBucket[] => {
  if (!profileId || !isProfileId(profileId)) return [state.device]
  state.profiles[profileId] ??= {}
  return [state.device, state.profiles[profileId]]
}
const gameIn = (bucket: PuzzleStatsBucket, game: PuzzleGameId): PuzzleGameStats => (bucket[game] ??= { ...EMPTY_PUZZLE_GAME_STATS })

const puzzleStatsSlice = createSlice({
  name: 'puzzleStats',
  initialState,
  reducers: {
    // A puzzle solved alone, by the active player (null for a guest).
    recordSolve: (state, action: PayloadAction<{ game: PuzzleGameId; profileId: string | null; timeMs: number; hints: number }>) => {
      const { game, profileId, hints } = action.payload
      const timeMs = Math.round(action.payload.timeMs)
      if (!PUZZLE_GAME_IDS.includes(game) || !isCount(timeMs) || !isCount(hints)) return
      for (const bucket of bucketsFor(state, profileId)) {
        const stats = gameIn(bucket, game)
        stats.solved += 1
        stats.solveTimeMs += timeMs
        stats.bestTimeMs = stats.bestTimeMs === null ? timeMs : Math.min(stats.bestTimeMs, timeMs)
        stats.hints += hints
      }
    },
    // A started puzzle left for a new one, by its player (null for a guest): a loss.
    recordAbandon: (state, action: PayloadAction<{ game: PuzzleGameId; profileId: string | null }>) => {
      const { game, profileId } = action.payload
      if (!PUZZLE_GAME_IDS.includes(game)) return
      for (const bucket of bucketsFor(state, profileId)) gameIn(bucket, game).abandoned += 1
    },
    // A Pass & Play turn over, for the seat's player (null for a guest seat).
    recordTurn: (state, action: PayloadAction<{ game: PuzzleGameId; profileId: string | null; points: number }>) => {
      const { game, profileId, points } = action.payload
      if (!PUZZLE_GAME_IDS.includes(game) || !isCount(points)) return
      for (const bucket of bucketsFor(state, profileId)) {
        const stats = gameIn(bucket, game)
        stats.turns += 1
        stats.points += points
        stats.bestTurn = Math.max(stats.bestTurn, points)
      }
    },
    // A profile's own record, reset or forgotten. Everyone's totals keep what they played.
    removeProfile: (state, action: PayloadAction<string>) => {
      delete state.profiles[action.payload]
    },
    reset: () => initialState
  },
  extraReducers: (builder) => {
    builder.addMatcher(isRootRehydrate, (_state, action) => sanitizePuzzleStats((action.payload as Record<string, unknown> | undefined)?.puzzleStats))
  }
})

export const puzzleStatsActions = puzzleStatsSlice.actions
export default puzzleStatsSlice.reducer
