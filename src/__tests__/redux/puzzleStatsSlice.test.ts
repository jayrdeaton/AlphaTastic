import { REHYDRATE } from 'redux-persist'

import reducer, { puzzleStatsActions, type PuzzleStatsState, sanitizePuzzleStats } from '@/redux/puzzleStatsSlice'

type Action = Parameters<typeof reducer>[1]
const run = (actions: Action[], state?: PuzzleStatsState): PuzzleStatsState => actions.reduce<PuzzleStatsState>((next, action) => reducer(next, action), state ?? reducer(undefined, { type: '@@INIT' }))
const solve = (profileId: string | null, timeMs: number, hints = 0, game: 'jumble' | 'cryptogram' | 'wordsearch' = 'jumble') => puzzleStatsActions.recordSolve({ game, profileId, timeMs, hints })
const turn = (profileId: string | null, points: number, game: 'jumble' | 'cryptogram' | 'wordsearch' = 'wordsearch') => puzzleStatsActions.recordTurn({ game, profileId, points })

describe('puzzleStatsSlice', () => {
  it('starts empty', () => {
    expect(run([])).toEqual({ device: {}, profiles: {} })
  })

  it("adds a solve to the device's record and the profile's, keeping the fastest", () => {
    const state = run([solve('profile-a', 90_000, 2), solve('profile-a', 60_400, 1), solve(null, 120_000)])

    expect(state.device.jumble).toEqual({ solved: 3, abandoned: 0, solveTimeMs: 270_400, bestTimeMs: 60_400, hints: 3, turns: 0, points: 0, bestTurn: 0 })
    expect(state.profiles['profile-a']?.jumble).toEqual({ solved: 2, abandoned: 0, solveTimeMs: 150_400, bestTimeMs: 60_400, hints: 3, turns: 0, points: 0, bestTurn: 0 })
    expect(state.device.cryptogram).toBeUndefined()
  })

  it("adds a Pass & Play turn's points, keeping the best turn; a guest's only to the device", () => {
    const state = run([turn('profile-a', 6), turn('profile-a', 3), turn(null, 8)])

    expect(state.device.wordsearch).toMatchObject({ turns: 3, points: 17, bestTurn: 8, solved: 0 })
    expect(state.profiles['profile-a']?.wordsearch).toMatchObject({ turns: 2, points: 9, bestTurn: 6 })
    expect(Object.keys(state.profiles)).toEqual(['profile-a'])
  })

  // A started puzzle left for a new one is a loss (Jay, 2026-12-03), counted like a solve: the device's
  // and the profile's, a guest's only the device's.
  it('counts an abandoned puzzle as played and not solved', () => {
    const state = run([solve('profile-a', 30_000), puzzleStatsActions.recordAbandon({ game: 'jumble', profileId: 'profile-a' }), puzzleStatsActions.recordAbandon({ game: 'jumble', profileId: null })])

    expect(state.device.jumble).toMatchObject({ solved: 1, abandoned: 2, solveTimeMs: 30_000 })
    expect(state.profiles['profile-a']?.jumble).toMatchObject({ solved: 1, abandoned: 1 })
    expect(run([puzzleStatsActions.recordAbandon({ game: 'hangman' as 'jumble', profileId: null })])).toEqual(run([]))
  })

  it("ignores a result that isn't one", () => {
    const empty = run([])
    expect(run([solve(null, -1), solve(null, 10, -2), turn(null, 1.5), puzzleStatsActions.recordSolve({ game: 'hangman' as 'jumble', profileId: null, timeMs: 10, hints: 0 })])).toEqual(empty)
    // A guest seat's key is never a profile's.
    expect(run([turn('guest-p2', 4)]).profiles).toEqual({})
  })

  it("forgets one profile's record, keeping Everyone's, and resets everything", () => {
    const state = run([solve('profile-a', 1000), solve('profile-b', 2000)])

    const forgotten = run([puzzleStatsActions.removeProfile('profile-a')], state)
    expect(forgotten.profiles['profile-a']).toBeUndefined()
    expect(forgotten.profiles['profile-b']?.jumble?.solved).toBe(1)
    expect(forgotten.device.jumble?.solved).toBe(2)
    expect(run([puzzleStatsActions.reset()], state)).toEqual({ device: {}, profiles: {} })
  })

  describe('a stored value', () => {
    const GOOD = { solved: 1, abandoned: 1, solveTimeMs: 5000, bestTimeMs: 5000, hints: 0, turns: 2, points: 7, bestTurn: 5 }

    it('comes back as it was', () => {
      const stored = { device: { jumble: GOOD }, profiles: { 'profile-a': { cryptogram: { ...GOOD, bestTimeMs: null } } } }
      expect(sanitizePuzzleStats(stored)).toEqual(stored)
    })

    it("drops a game, a profile or the whole thing that doesn't check out", () => {
      expect(sanitizePuzzleStats('nope')).toEqual({ device: {}, profiles: {} })
      expect(sanitizePuzzleStats({ device: { jumble: { ...GOOD, points: -1 }, wordsearch: GOOD, chess: GOOD }, profiles: { 'guest-p2': { jumble: GOOD }, 'profile-a': 'nope' } })).toEqual({ device: { wordsearch: GOOD }, profiles: { 'profile-a': {} } })
    })

    // No migration (Jay's rule): a game's record saved before abandons were counted starts over.
    it('drops a record saved before abandons were counted', () => {
      const { abandoned: _abandoned, ...older } = GOOD
      expect(sanitizePuzzleStats({ device: { jumble: older, wordsearch: GOOD }, profiles: {} })).toEqual({ device: { wordsearch: GOOD }, profiles: {} })
    })

    it('is checked as the root blob comes back', () => {
      const state = reducer(undefined, { type: REHYDRATE, key: 'root', payload: { puzzleStats: { device: { jumble: GOOD, oops: 1 }, profiles: {} } } } as unknown as Action)
      expect(state).toEqual({ device: { jumble: GOOD }, profiles: {} })
    })
  })
})
