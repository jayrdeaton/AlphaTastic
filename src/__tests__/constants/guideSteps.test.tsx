import { render } from '@testing-library/react-native'
import { View } from 'react-native'

import { CRYPTOGRAM_GAME_ID, type GameId, HANGMAN_GAME_ID, JUMBLE_GAME_ID, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { getGuideSteps } from '@/constants/guideSteps'
import { ALL_MODES } from '@/modes/registry'
import { Providers } from '@/testUtils/Providers'
import { PUZZLE_GAME_SETUP } from '@/utils/puzzleOptions'

// The fleet's copy rules for How to Play cards: Title Case titles, bodies that fit two lines on the
// narrowest card (264pt of 14pt text), no questions, and tap only on a touch screen.
const MAX_BODY = 75
const TITLES: Record<GameId, string[]> = {
  [HANGMAN_GAME_ID]: ['Guess the Word', 'Six Misses', 'Pass & Play'],
  [WORD_SEARCH_GAME_ID]: ['Find the Words', 'Which Way to Look', 'Pass & Play'],
  [JUMBLE_GAME_ID]: ['Spell the Answer', 'If You Get Stuck', 'Pass & Play'],
  [CRYPTOGRAM_GAME_ID]: ['Crack the Code', 'Write It In', 'Pass & Play']
}
const GAMES = Object.keys(TITLES) as GameId[]
const CARDS = GAMES.flatMap((game) => [true, false].flatMap((touch) => getGuideSteps(game, { touch }).map((step) => ({ game, touch, ...step }))))
const bodies = (game: GameId, touch: boolean): string[] => getGuideSteps(game, { touch }).map(({ body }) => body)

// One set per game (Jay, 2026-11-30), not one for all four.
describe("each game's own How to Play cards", () => {
  it.each(GAMES)('has three for %s, the same ones on any device', (game) => {
    expect(getGuideSteps(game, { touch: true }).map(({ title }) => title)).toEqual(TITLES[game])
    expect(getGuideSteps(game, { touch: false }).map(({ title }) => title)).toEqual(TITLES[game])
  })

  it.each(CARDS)('keeps $game "$title" short (touch: $touch)', ({ title, body, art }) => {
    expect(title).toMatch(/^[A-Z][a-z]*( (the|to|&|[A-Z][a-z]*))*$/)
    expect(body.length).toBeLessThanOrEqual(MAX_BODY)
    expect(body).not.toMatch(/[?–—]/)
    expect(art).toBeTruthy()
  })

  it('says tap on a touch screen, and click and type at a computer', () => {
    for (const game of GAMES) {
      expect(bodies(game, true).join(' ')).not.toMatch(/\b(click|type)\b/i)
      expect(bodies(game, false).join(' ')).not.toMatch(/\btap\b/i)
    }
    for (const game of [HANGMAN_GAME_ID, JUMBLE_GAME_ID, CRYPTOGRAM_GAME_ID] as const) {
      expect(bodies(game, true).join(' ')).toMatch(/\bTap\b/)
      expect(bodies(game, false).join(' ')).toMatch(/\bClick\b.*\btype\b/)
    }
  })

  it.each(GAMES)("draws each of %s's cards", async (game) => {
    const screen = await render(
      <Providers>
        {getGuideSteps(game, { touch: true }).map(({ title, art }) => (
          <View key={title} testID={title}>
            {art}
          </View>
        ))}
      </Providers>
    )

    for (const title of TITLES[game]) expect(screen.getByTestId(title, { includeHiddenElements: true }).children).toHaveLength(1)
  })

  // What the cards say about the games has to stay true of them.
  it('names six misses and the Directions setting as the games have them', () => {
    expect(new Set(ALL_MODES.map((mode) => mode.maxMistakes))).toEqual(new Set([6]))
    expect(PUZZLE_GAME_SETUP[WORD_SEARCH_GAME_ID].settings.map(({ caption }) => caption)).toContain('Directions')
  })
})
