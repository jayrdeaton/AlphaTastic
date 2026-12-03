import { createDefaultPnpSession, type PnpPlayer } from '@/utils/pnpSession'
import { formatPoints, getPuzzleStandingRows, hasPuzzleTurns, pickPuzzleTurn, type PuzzleSession, sanitizePuzzleSessions, seatHasPuzzleTurns } from '@/utils/puzzleSession'

const seat = (id: string, name: string): PnpPlayer => ({ id, name, profileId: null })
const TABLE = [seat('p1', 'Player 1'), seat('p2', 'Player 2'), seat('p3', 'Player 3')]
const session = (standings: PuzzleSession['standings'], lastTurnId: string | null = null): PuzzleSession => ({ standings, lastTurnId })

describe('pickPuzzleTurn', () => {
  it('starts with the first seat', () => {
    expect(pickPuzzleTurn(TABLE, session({}))).toBe('p1')
  })

  it("goes to whoever has had the fewest turns, never the same player twice in a row, ties around the table after the last turn's seat", () => {
    expect(pickPuzzleTurn(TABLE, session({ p1: { played: 1, points: 5 } }, 'p1'))).toBe('p2')
    expect(pickPuzzleTurn(TABLE, session({ p1: { played: 1, points: 5 }, p2: { played: 1, points: 0 } }, 'p2'))).toBe('p3')
    expect(pickPuzzleTurn(TABLE, session({ p1: { played: 1, points: 5 }, p2: { played: 1, points: 0 }, p3: { played: 1, points: 2 } }, 'p3'))).toBe('p1')
  })

  it('goes by turns played, never by points', () => {
    expect(pickPuzzleTurn(TABLE, session({ p1: { played: 2, points: 0 }, p2: { played: 1, points: 9 }, p3: { played: 2, points: 0 } }, 'p3'))).toBe('p2')
  })

  it("starts the ties from the first seat when the last turn's seat has left", () => {
    expect(pickPuzzleTurn(TABLE, session({}, 'p9'))).toBe('p1')
  })
})

describe('the standings', () => {
  it('lists every seat in seat order with its points, none for a seat yet to play', () => {
    expect(getPuzzleStandingRows(TABLE, session({ p2: { played: 1, points: 4 } }), [])).toEqual([
      { id: 'p1', name: 'Player 1', profile: null, played: 0, points: 0 },
      { id: 'p2', name: 'Player 2', profile: null, played: 1, points: 4 },
      { id: 'p3', name: 'Player 3', profile: null, played: 0, points: 0 }
    ])
  })

  it('says whether anyone has played, and whether a seat has in any game', () => {
    expect(hasPuzzleTurns(session({}))).toBe(false)
    expect(hasPuzzleTurns(session({ p1: { played: 1, points: 0 } }))).toBe(true)
    expect(seatHasPuzzleTurns({ jumble: session({ p2: { played: 1, points: 0 } }) }, 'p2')).toBe(true)
    expect(seatHasPuzzleTurns({ jumble: session({ p2: { played: 1, points: 0 } }) }, 'p1')).toBe(false)
  })

  it('counts points in words', () => {
    expect(formatPoints(1)).toBe('1 point')
    expect(formatPoints(0)).toBe('0 points')
    expect(formatPoints(12)).toBe('12 points')
  })

  it("uses a fresh table's seats", () => {
    expect(pickPuzzleTurn(createDefaultPnpSession().players, session({}))).toBe('p1')
  })
})

// Saved with the round since the boards were (2026-12-03), so a relaunch back to the table keeps them.
describe('sanitizePuzzleSessions', () => {
  const SEATS = ['p1', 'p2']

  it("keeps each game's points for the seats at the table, through JSON", () => {
    const stored = { wordsearch: session({ p1: { played: 2, points: 9 }, p2: { played: 1, points: 0 } }, 'p2'), jumble: session({ p2: { played: 1, points: 3 } }, 'p2') }
    expect(sanitizePuzzleSessions(JSON.parse(JSON.stringify(stored)), SEATS)).toEqual(stored)
  })

  it("drops a standing that doesn't add up or whose seat has left, and a last turn's seat that has", () => {
    const stored = { cryptogram: { standings: { p1: { played: 0, points: 0 }, p2: { played: 1, points: -1 }, p3: { played: 1, points: 2 }, p4: 'nope' }, lastTurnId: 'p3' }, wordsearch: session({ p1: { played: 1, points: 2 } }, 'p9'), chess: session({ p1: { played: 1, points: 1 } }) }
    expect(sanitizePuzzleSessions(stored, SEATS)).toEqual({ wordsearch: session({ p1: { played: 1, points: 2 } }) })
    expect(sanitizePuzzleSessions('nope', SEATS)).toEqual({})
  })
})
