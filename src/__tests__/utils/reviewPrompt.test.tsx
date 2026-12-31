import { act, renderHook } from '@testing-library/react-native'

import { reviewPrompt, useGoodMoment } from '@/utils/reviewPrompt'

const goodMoment = jest.mocked(reviewPrompt.goodMoment)

const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms))

beforeEach(() => {
  goodMoment.mockClear()
  jest.useFakeTimers()
})
afterEach(() => jest.useRealTimers())

describe('useGoodMoment', () => {
  it('counts a good moment once, when it has held for a beat', async () => {
    const { rerender } = await renderHook(({ good }: { good: boolean }) => useGoodMoment(good), { initialProps: { good: false } })
    await wait(5000)
    expect(goodMoment).not.toHaveBeenCalled()

    await rerender({ good: true })
    await wait(500)
    expect(goodMoment).not.toHaveBeenCalled()
    await wait(5000)
    expect(goodMoment).toHaveBeenCalledTimes(1)
  })

  // So the prompt never comes up over the next game.
  it('drops one left at once', async () => {
    const { unmount } = await renderHook(() => useGoodMoment(true))
    await wait(500)
    await unmount()
    await wait(5000)
    expect(goodMoment).not.toHaveBeenCalled()
  })
})
