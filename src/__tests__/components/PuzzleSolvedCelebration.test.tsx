import { act, fireEvent, render } from '@testing-library/react-native'
import { Portal } from 'react-native-paper'

import { PuzzleSolvedCelebration } from '@/components/PuzzleScreenParts'
import { Providers } from '@/testUtils/Providers'
import { safeBack } from '@/utils/navigation'

jest.mock('@/utils/navigation', () => ({ ...jest.requireActual('@/utils/navigation'), safeBack: jest.fn() }))
jest.mock('@tastic/sprites/fireworks', () => {
  const { View: MockView } = jest.requireActual('react-native')
  return { Fireworks: () => <MockView testID='fireworks' /> }
})

const solve = (onNext = jest.fn()) =>
  render(
    <Providers>
      <Portal.Host>
        <PuzzleSolvedCelebration message='You found all 10 in 1:23.' onNext={onNext} />
      </Portal.Host>
    </Providers>
  )

describe('a solved puzzle', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.useFakeTimers()
  })
  afterEach(() => jest.useRealTimers())

  it('keeps its fireworks going behind the card', async () => {
    const onNext = jest.fn()
    const screen = await solve(onNext)
    expect(screen.getByTestId('fireworks')).toBeTruthy()
    expect(screen.queryByText('Puzzle Solved!')).toBeNull()

    await act(async () => void jest.advanceTimersByTime(10_000))
    expect(screen.getByText('Puzzle Solved!')).toBeTruthy()
    expect(screen.getByTestId('fireworks')).toBeTruthy()

    await fireEvent.press(screen.getByText('Next Puzzle'))
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  // The web keeps a left screen mounted, and the fireworks pop and buzz.
  it('takes the fireworks and the card down as Back leaves', async () => {
    const screen = await solve()
    await act(async () => void jest.advanceTimersByTime(10_000))

    await fireEvent.press(screen.getByText('Back'))

    expect(safeBack).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('fireworks')).toBeNull()
    expect(screen.queryByText('Puzzle Solved!')).toBeNull()
  })
})
