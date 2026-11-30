import { act, fireEvent, render } from '@testing-library/react-native'
import { useIsFocused, useLocalSearchParams } from 'expo-router'
import { Text } from 'react-native'

import { GameStartGuide, useGuideCovering } from '@/components/GameStartGuide'
import { PuzzleBoardFrame, PuzzleTurnClock } from '@/components/PuzzleScreenParts'
import { CRYPTOGRAM_GAME_ID, type GameId, HANGMAN_GAME_ID, JUMBLE_GAME_ID, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { games } from '@/games/pack'
import { GUIDE_VERSION, guideSlices } from '@/redux/guideSlice'
import { roundActions } from '@/redux/roundSlice'
import { store } from '@/redux/store'
import { Providers } from '@/testUtils/Providers'

// Hangman's board, standing in for the one the game screen locks.
jest.mock('@/components/Game', () => {
  const { Text: MockText } = jest.requireActual('react-native')
  return { Game: ({ locked }: { locked: boolean }) => <MockText>{locked ? 'board locked' : 'board open'}</MockText> }
})

const Board = () => <Text>{useGuideCovering() ? 'covered' : 'open'}</Text>
const start = (game: GameId) =>
  render(
    <Providers>
      <GameStartGuide game={game}>
        <Board />
      </GameStartGuide>
    </Providers>
  )
const startScreen = (id: GameId) => {
  const { PlayScreen } = games.find((game) => game.id === id)!
  return render(
    <Providers>
      <PlayScreen />
    </Providers>
  )
}
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms))

// Each game's cards are seen once for the whole store, and the store is a module singleton, so a test
// takes a game no test before it has seen.
describe("a game's How to Play, as it starts", () => {
  beforeEach(() => {
    jest.useFakeTimers()
    store.dispatch(roundActions.reset())
  })
  afterEach(() => {
    jest.useRealTimers()
    jest.mocked(useIsFocused).mockReturnValue(true)
    jest.mocked(useLocalSearchParams).mockReturnValue({})
  })

  it('opens over the board once it has shown, covering it until the cards are closed, and only the first time', async () => {
    const first = await start(WORD_SEARCH_GAME_ID)
    expect(first.getByText('covered')).toBeTruthy()
    expect(first.queryByText('Find the Words')).toBeNull()

    await wait(1000)
    expect(first.getByText('Find the Words')).toBeTruthy()

    await fireEvent.press(first.getByText('Skip'))
    expect(first.queryByText('Find the Words')).toBeNull()
    expect(first.getByText('open')).toBeTruthy()
    expect(guideSlices[WORD_SEARCH_GAME_ID].selectVersionSeen(store.getState())).toBe(GUIDE_VERSION)
    await first.unmount()

    const second = await start(WORD_SEARCH_GAME_ID)
    expect(second.getByText('open')).toBeTruthy()
    await wait(1000)
    expect(second.queryByText('Find the Words')).toBeNull()
  })

  it("holds a turn's clock until the last card's Ready", async () => {
    const screen = await render(
      <Providers>
        <GameStartGuide game={JUMBLE_GAME_ID}>
          <PuzzleBoardFrame>
            <PuzzleTurnClock durationMs={30_000} running onTimeUp={jest.fn()} />
          </PuzzleBoardFrame>
        </GameStartGuide>
      </Providers>
    )
    await wait(10_000)
    expect(screen.getByText('Spell the Answer')).toBeTruthy()
    expect(screen.getByTestId('puzzle-turn-clock')).toHaveTextContent('0:30')

    await fireEvent.press(screen.getByText('Next'))
    await fireEvent.press(screen.getByText('Next'))
    await fireEvent.press(screen.getByText('Ready'))
    await wait(10_000)

    expect(screen.getByTestId('puzzle-turn-clock')).toHaveTextContent('0:20')
  })

  it('waits for the screen to be the one showing', async () => {
    jest.mocked(useIsFocused).mockReturnValue(false)
    const screen = await start(CRYPTOGRAM_GAME_ID)
    await wait(1000)

    expect(screen.queryByText('Crack the Code')).toBeNull()
    expect(guideSlices[CRYPTOGRAM_GAME_ID].selectVersionSeen(store.getState())).toBe(0)
  })

  it("comes before a puzzle game's first turn card, on its play screen", async () => {
    store.dispatch(roundActions.addPnpPlayer())
    jest.mocked(useLocalSearchParams).mockReturnValue({ mode: 'pnp' })
    const screen = await startScreen(CRYPTOGRAM_GAME_ID)
    expect(screen.queryByText("Player 1's Turn")).toBeNull()
    await wait(1000)
    expect(screen.getByText('Crack the Code')).toBeTruthy()
    expect(screen.queryByText("Player 1's Turn")).toBeNull()

    await fireEvent.press(screen.getByText('Skip'))

    expect(screen.getByText("Player 1's Turn")).toBeTruthy()
  })

  it("locks Hangman's board, on its play screen", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ mode: 'solo' })
    const screen = await startScreen(HANGMAN_GAME_ID)
    await wait(1000)
    expect(screen.getByText('Guess the Word')).toBeTruthy()
    expect(screen.getByText('board locked')).toBeTruthy()

    await fireEvent.press(screen.getByText('Skip'))

    expect(screen.getByText('board open')).toBeTruthy()
  })
})
