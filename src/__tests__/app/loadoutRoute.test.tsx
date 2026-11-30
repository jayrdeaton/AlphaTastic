import { render } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'
import { Provider as ReduxProvider } from 'react-redux'

import GameLoadoutRoute from '@/app/loadout/[game]'
import { HANGMAN_GAME_ID, PUZZLE_GAME_IDS } from '@/constants/games'
import { store } from '@/redux/store'

let mockHangman = false
let mockPuzzleGame: string | null = null
let mockShowHowToPlay: (() => void) | undefined
const mockOpenFor = jest.fn()
jest.mock('@tastic/shell', () => ({ ...jest.requireActual('@tastic/shell'), useGameGuide: () => ({ openFor: mockOpenFor }) }))
jest.mock('@/components/PuzzleLoadoutScreen', () => ({
  PuzzleLoadoutScreen: ({ game, onShowHowToPlay }: { game: string; onShowHowToPlay: () => void }) => {
    mockPuzzleGame = game
    mockShowHowToPlay = onShowHowToPlay
    return null
  }
}))
jest.mock('@/components/LoadoutScreen', () => ({
  LoadoutScreen: ({ onShowHowToPlay }: { onShowHowToPlay: () => void }) => {
    mockHangman = true
    mockShowHowToPlay = onShowHowToPlay
    return null
  }
}))

const renderRoute = (game: string) => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ game })
  return render(
    <ReduxProvider store={store}>
      <GameLoadoutRoute />
    </ReduxProvider>
  )
}

describe('the setup route', () => {
  beforeEach(() => {
    mockHangman = false
    mockPuzzleGame = null
    mockShowHowToPlay = undefined
    mockOpenFor.mockClear()
  })

  // One page for any number of players (Jay, 2026-11-19): no mode to read or remember.
  it("opens Hangman's own setup page", async () => {
    await renderRoute(HANGMAN_GAME_ID)

    expect(mockHangman).toBe(true)
    expect(mockPuzzleGame).toBeNull()
  })

  it.each(PUZZLE_GAME_IDS)('gives %s its own setup screen', async (game) => {
    await renderRoute(game)

    expect(mockPuzzleGame).toBe(game)
    expect(mockHangman).toBe(false)
  })

  it.each([HANGMAN_GAME_ID, ...PUZZLE_GAME_IDS])('hands %s its own How to Play cards, for its Settings', async (game) => {
    await renderRoute(game)
    mockShowHowToPlay?.()

    expect(mockOpenFor.mock.calls).toEqual([[game]])
  })

  it('sends an unknown game Home', async () => {
    const screen = await renderRoute('chess')

    expect(mockHangman).toBe(false)
    expect(mockPuzzleGame).toBeNull()
    expect(screen.getByTestId('redirect')).toHaveTextContent('/')
  })
})
