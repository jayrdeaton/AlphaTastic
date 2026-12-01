import { act, fireEvent, render } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'

import { HowToPlay } from '@/components/HowToPlay'
import { PuzzleBoardFrame, PuzzleTurnClock } from '@/components/PuzzleScreenParts'
import { CRYPTOGRAM_GAME_ID, type GameId, HANGMAN_GAME_ID, JUMBLE_GAME_ID } from '@/constants/games'
import { getGuideSteps } from '@/constants/guideSteps'
import { games } from '@/games/pack'
import { roundActions } from '@/redux/roundSlice'
import { store } from '@/redux/store'
import { Providers } from '@/testUtils/Providers'

// Each game's How to Play cards open over its board the first time it's started, which is the shell's
// (GameGuide.atStart, tested in the package). What's here is that the board holds while they're up.
let mockCovering = true
jest.mock('@tastic/shell', () => ({ ...jest.requireActual('@tastic/shell'), useGuideCovering: () => mockCovering }))

// Hangman's board, standing in for the one the game screen locks.
jest.mock('@/components/Game', () => {
  const { Text: MockText } = jest.requireActual('react-native')
  return { Game: ({ locked }: { locked: boolean }) => <MockText>{locked ? 'board locked' : 'board open'}</MockText> }
})

const playScreen = (id: GameId) => {
  const { PlayScreen } = games.find((game) => game.id === id)!
  return (
    <Providers>
      <PlayScreen />
    </Providers>
  )
}
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms))

describe("under a game's How to Play, as it starts", () => {
  beforeEach(() => {
    jest.useFakeTimers()
    mockCovering = true
    store.dispatch(roundActions.reset())
  })
  afterEach(() => {
    jest.useRealTimers()
    jest.mocked(useLocalSearchParams).mockReturnValue({})
  })

  it("a puzzle game's turn clock holds until the cards close", async () => {
    const turn = () => (
      <Providers>
        <PuzzleBoardFrame>
          <PuzzleTurnClock durationMs={30_000} running onTimeUp={jest.fn()} />
        </PuzzleBoardFrame>
      </Providers>
    )
    const screen = await render(turn())
    await wait(10_000)
    expect(screen.getByTestId('puzzle-turn-clock')).toHaveTextContent('0:30')

    mockCovering = false
    await screen.rerender(turn())
    await wait(10_000)
    expect(screen.getByTestId('puzzle-turn-clock')).toHaveTextContent('0:20')
  })

  it("a puzzle game's first turn card waits for them", async () => {
    store.dispatch(roundActions.addPnpPlayer())
    jest.mocked(useLocalSearchParams).mockReturnValue({ mode: 'pnp' })
    const screen = await render(playScreen(CRYPTOGRAM_GAME_ID))
    expect(screen.queryByText("Player 1's Turn")).toBeNull()

    mockCovering = false
    await screen.rerender(playScreen(CRYPTOGRAM_GAME_ID))
    expect(screen.getByText("Player 1's Turn")).toBeTruthy()
  })

  it("Hangman's board is locked", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ mode: 'solo' })
    const screen = await render(playScreen(HANGMAN_GAME_ID))
    await wait(1000)
    expect(screen.getByText('board locked')).toBeTruthy()

    mockCovering = false
    await screen.rerender(playScreen(HANGMAN_GAME_ID))
    expect(screen.getByText('board open')).toBeTruthy()
  })
})

it("draws a game's cards in the pack's own dialog, through to the last one's Ready", async () => {
  const onFinish = jest.fn()
  const screen = await render(
    <Providers>
      <HowToPlay visible steps={getGuideSteps(JUMBLE_GAME_ID, { touch: true })} onFinish={onFinish} onSkip={jest.fn()} />
    </Providers>
  )
  expect(screen.getByText('Spell the Answer')).toBeTruthy()
  await fireEvent.press(screen.getByText('Next'))
  await fireEvent.press(screen.getByText('Next'))
  await fireEvent.press(screen.getByText('Ready'))

  expect(onFinish).toHaveBeenCalledTimes(1)
})
