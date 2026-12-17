import { gameRulesFor } from '@/constants/gameRules'
import { CRYPTOGRAM_GAME_ID, type GameId, HANGMAN_GAME_ID, JUMBLE_GAME_ID, PUZZLE_GAME_IDS, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { ALL_MODES } from '@/modes/registry'
import { PUZZLE_GAME_SETUP } from '@/utils/puzzleOptions'

const GAMES: GameId[] = [HANGMAN_GAME_ID, ...PUZZLE_GAME_IDS]
const TOUCH = { atComputer: false }
const COMPUTER = { atComputer: true }
const allLines = (game: GameId, input = TOUCH) => {
  const { rules, passAndPlay } = gameRulesFor(game, input)
  return [...rules, ...passAndPlay]
}

describe("each game's rules", () => {
  it.each(GAMES)('gives %s a title, its rules and how it plays in Pass & Play, each a sentence', (game) => {
    const { title, rules, passAndPlay } = gameRulesFor(game, TOUCH)

    expect(title.length).toBeGreaterThan(0)
    expect(rules.length).toBeGreaterThanOrEqual(4)
    expect(passAndPlay.length).toBeGreaterThanOrEqual(2)
    for (const line of [...rules, ...passAndPlay]) expect(line).toMatch(/^[A-Z].*\.$/)
  })

  // Never tell a touch player to click, or a player at a computer to tap.
  it.each(GAMES)('words %s for the device: tap on a touch screen, click at a computer', (game) => {
    expect(allLines(game, TOUCH).join(' ')).not.toMatch(/click/i)
    expect(allLines(game, COMPUTER).join(' ')).not.toMatch(/\btap/i)
  })

  it.each<GameId>([HANGMAN_GAME_ID, JUMBLE_GAME_ID, CRYPTOGRAM_GAME_ID])("tells a player at a computer that %s's letters can be typed", (game) => {
    expect(allLines(game, COMPUTER).join(' ')).toMatch(/typ/i)
    expect(allLines(game, TOUCH).join(' ')).not.toMatch(/typ/i)
  })

  // Every line has to be true in the game as it plays.
  it('says six misses lose a Hangman round, which is every art', () => {
    expect(allLines(HANGMAN_GAME_ID).join(' ')).toContain('Six misses lose the round.')
    expect(new Set(ALL_MODES.map((mode) => mode.maxMistakes))).toEqual(new Set([6]))
  })

  it.each(PUZZLE_GAME_IDS)("names %s's own settings by their captions", (game) => {
    const text = allLines(game).join(' ').toLowerCase()
    for (const { caption, pnpOnly } of PUZZLE_GAME_SETUP[game].settings) expect(text).toContain(pnpOnly ? 'timer' : caption.toLowerCase())
  })

  it.each(PUZZLE_GAME_IDS)("tells %s's Pass & Play as a race for points", (game) => {
    const text = gameRulesFor(game, TOUCH).passAndPlay.join(' ')

    expect(text).toContain('Timer setting')
    expect(text).toMatch(/A point for every/)
  })

  // Every game's Hint is the lightbulb at the top, and its pack is named at the top (Jay, 2026-12-16); in
  // the puzzle games Hint reveals a letter and is off in a turn.
  it.each(PUZZLE_GAME_IDS)('says %s has a Hint that reveals a letter, off during a turn, and where the pack is', (game) => {
    const rules = gameRulesFor(game, TOUCH).rules.join(' ')
    expect(rules).toMatch(/Hint, the lightbulb at the top, (shows[^.]*clue first[^.]*then )?(circles|puts|solves)[^.]*letter/)
    expect(rules).toMatch(/named at the top/)
    expect(rules).not.toContain('Reveal Letter')
    expect(gameRulesFor(game, TOUCH).passAndPlay).toContain('Hint is off during a turn.')
  })

  // The clue is the first Hint (Jay, 2026-12-16) where there is one: never in Word Search, and shown from
  // the start in a puzzle game's turn, which has no Hint.
  it.each<GameId>([JUMBLE_GAME_ID, CRYPTOGRAM_GAME_ID])("says %s's Hint shows the clue first, and a turn shows it from the start", (game) => {
    expect(gameRulesFor(game, TOUCH).rules.join(' ')).toMatch(/Hint, the lightbulb at the top, shows [^.]*clue first/)
    expect(gameRulesFor(game, TOUCH).passAndPlay).toContain('Any clue shows from the start.')
  })

  it('never mentions a clue in Word Search, which has none', () => {
    expect(allLines(WORD_SEARCH_GAME_ID).join(' ')).not.toMatch(/clue/i)
  })

  // Hangman's Hint costs a miss, shows the clue first, and is off with one left so it never loses the
  // round (Game's handleHint); the pack is at the top from the start.
  it("says Hangman's Hint costs a miss, shows the clue first, and is off with one left, and where the pack is", () => {
    const rules = gameRulesFor(HANGMAN_GAME_ID, TOUCH).rules.join(' ')
    expect(rules).toContain('Hint, the lightbulb at the top, costs one miss. It shows the clue first, if there is one, then fills in a letter.')
    expect(rules).toContain("It's off with one miss left.")
    expect(rules).toMatch(/named at the top/)
  })

  it('has each game say how it is won', () => {
    expect(allLines(HANGMAN_GAME_ID).join(' ')).toContain('Fill in every letter to win.')
    expect(allLines(WORD_SEARCH_GAME_ID).join(' ')).toContain('Find every word to win.')
    expect(allLines(JUMBLE_GAME_ID).join(' ')).toContain('Unscramble every answer to win.')
    expect(allLines(CRYPTOGRAM_GAME_ID).join(' ')).toContain('Write out the whole answer to win.')
  })
})
