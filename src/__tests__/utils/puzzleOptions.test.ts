import { JUMBLE_GAME_ID, PUZZLE_GAME_IDS } from '@/constants/games'
import { PUZZLE_GAME_SETUP, puzzleOptionsFor, turnDurationMs } from '@/utils/puzzleOptions'

describe("the puzzle games' settings", () => {
  it.each(PUZZLE_GAME_IDS)('gives every setting of %s a default among its choices', (game) => {
    const { settings, defaults } = PUZZLE_GAME_SETUP[game]

    expect(Object.keys(defaults).sort()).toEqual(settings.map(({ key }) => key).sort())
    for (const { key, choices } of settings) expect(choices.map(({ value }) => value)).toContain(defaults[key])
  })

  it('fills in whatever a player has not changed', () => {
    expect(puzzleOptionsFor(JUMBLE_GAME_ID, { answers: '10' })).toEqual({ answers: '10', length: 'medium', timer: '60' })
    expect(puzzleOptionsFor(JUMBLE_GAME_ID, undefined)).toEqual({ answers: '5', length: 'medium', timer: '60' })
  })

  // Pass & Play (Jay, 2026-11-29): every game's turn is timed, a setting shown only with two or more.
  it.each(PUZZLE_GAME_IDS)('gives %s a Pass & Play turn timer, shown only at a table', (game) => {
    const timer = PUZZLE_GAME_SETUP[game].settings.find(({ key }) => key === 'timer')

    expect(timer?.pnpOnly).toBe(true)
    expect(PUZZLE_GAME_SETUP[game].settings.filter(({ pnpOnly }) => pnpOnly)).toEqual([timer])
  })

  it("reads a turn's length in milliseconds", () => {
    expect(turnDurationMs(puzzleOptionsFor(JUMBLE_GAME_ID, { timer: '90' }))).toBe(90_000)
  })
})
