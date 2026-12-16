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
  it('says six wrong letters lose a Hangman round, which is every art', () => {
    expect(allLines(HANGMAN_GAME_ID).join(' ')).toContain('Six wrong letters')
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

  // Reveal Letter is in all three puzzle games (Word Search's since 2026-12-16), and off in a turn.
  it.each(PUZZLE_GAME_IDS)('says %s has Reveal Letter, off during a turn', (game) => {
    expect(gameRulesFor(game, TOUCH).rules.join(' ')).toContain('Reveal Letter')
    expect(gameRulesFor(game, TOUCH).passAndPlay).toContain('Reveal Letter is off during a turn.')
  })

  // Only Hangman has a Hint to press, and it opens on the pack and the clue together (PuzzleInfoRow);
  // the puzzle games show theirs from the start.
  it('names Hint only in Hangman, never as one thing and then another', () => {
    expect(allLines(HANGMAN_GAME_ID).join(' ')).not.toMatch(/Hint shows[^.]*, then/)
    for (const game of PUZZLE_GAME_IDS) expect(allLines(game).join(' ')).not.toMatch(/\bHint\b/)
  })

  it('has each game say how it is won', () => {
    expect(allLines(HANGMAN_GAME_ID).join(' ')).toContain('Fill in every letter to win.')
    expect(allLines(WORD_SEARCH_GAME_ID).join(' ')).toContain('Find every word to win.')
    expect(allLines(JUMBLE_GAME_ID).join(' ')).toContain('Unscramble every answer to win.')
    expect(allLines(CRYPTOGRAM_GAME_ID).join(' ')).toContain('Write out the whole answer to win.')
  })
})
