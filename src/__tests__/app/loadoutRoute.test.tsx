import { fireEvent, render } from '@testing-library/react-native'
import { View } from 'react-native'

import { HANGMAN_GAME_ID, PUZZLE_GAME_IDS } from '@/constants/games'
import { activePlayerActions } from '@/redux/activePlayerSlice'
import { roundActions } from '@/redux/roundSlice'
import { store } from '@/redux/store'
import { loadoutFor, playersButton } from '@/testUtils/loadout'
import { Providers } from '@/testUtils/Providers'
import { PUZZLE_GAME_SETUP } from '@/utils/puzzleOptions'

const renderRoute = (game: string) => render(<Providers>{loadoutFor(game)}</Providers>)

// Each game's first How to Play card, which its setup page's Settings replays.
const FIRST_CARD: Record<string, string> = { hangman: 'Guess the Word', wordsearch: 'Find the Words', jumble: 'Spell the Answer', cryptogram: 'Crack the Code' }

// Each game's rules sheet, by a line only it has, from the Rules row of its setup page's Settings (shell 0.35.0).
const RULE_LINE: Record<string, string> = { hangman: 'Fill in every letter to win. Six misses lose the round.', wordsearch: 'Every word in the list is hidden in the grid, in a straight line.', jumble: 'Unscramble the letters to spell an answer.', cryptogram: 'Write out the whole answer to win.' }

// Every game's setup page is the shell's table (Jay, 2026-12-10), the game's own options under the seats.
describe('the setup route', () => {
  let measureInWindow: jest.SpyInstance
  beforeEach(() => {
    jest.clearAllMocks()
    store.dispatch(activePlayerActions.setActivePlayer(null))
    store.dispatch(roundActions.reset())
    measureInWindow = jest.spyOn(View.prototype as unknown as { measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void }, 'measureInWindow').mockImplementation((callback) => callback(120, 8, 140, 28))
  })
  afterEach(() => measureInWindow.mockRestore())

  it.each<[string, string]>([[HANGMAN_GAME_ID, 'Hangman'], ...PUZZLE_GAME_IDS.map((game): [string, string] => [game, PUZZLE_GAME_SETUP[game].title])])("gives %s the table, named for the game, with the game's own options", async (game, title) => {
    const screen = await renderRoute(game)

    expect(screen.getByRole('header', { name: title })).toBeTruthy()
    expect(playersButton(screen)).toBeTruthy()
    expect(screen.queryByLabelText('Add player')).toBeNull()
    expect(screen.getByTestId('loadout-options')).toBeTruthy()
    // One player, nothing started: Ready says what it starts.
    expect(screen.getByLabelText('NEW PUZZLE')).toBeTruthy()
  })

  it.each([HANGMAN_GAME_ID, ...PUZZLE_GAME_IDS])("replays %s's own How to Play cards from Settings", async (game) => {
    const screen = await renderRoute(game)

    await fireEvent.press(screen.getByLabelText('Settings'))
    await fireEvent.press(screen.getByText('How to Play'))

    expect(await screen.findByText(FIRST_CARD[game])).toBeTruthy()
  })

  it.each([HANGMAN_GAME_ID, ...PUZZLE_GAME_IDS])("opens %s's rules sheet from Settings", async (game) => {
    const screen = await renderRoute(game)
    expect(screen.queryByText(RULE_LINE[game])).toBeNull()

    await fireEvent.press(screen.getByLabelText('Settings'))
    await fireEvent.press(screen.getByText('Rules'))

    expect(await screen.findByText(RULE_LINE[game])).toBeTruthy()
  })

  it('sends an unknown game Home', async () => {
    const screen = await renderRoute('chess')

    expect(screen.getByTestId('redirect')).toHaveTextContent('/')
    expect(screen.queryByLabelText('NEW PUZZLE')).toBeNull()
  })
})
