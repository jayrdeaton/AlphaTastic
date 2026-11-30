import { createPlayClock } from '@/utils/playClock'

describe('createPlayClock', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())
  const pass = (ms: number) => jest.setSystemTime(Date.now() + ms)

  it('counts only while it runs, however long it was stopped', () => {
    const clock = createPlayClock()
    pass(1000)
    expect(clock.elapsedMs()).toBe(0)

    clock.setRunning(true)
    pass(2000)
    clock.setRunning(false)
    pass(60_000)
    clock.setRunning(true)
    clock.setRunning(true)
    pass(500)

    expect(clock.elapsedMs()).toBe(2500)
  })

  it('starts over, running or not', () => {
    const clock = createPlayClock()
    clock.setRunning(true)
    pass(2000)
    clock.reset()
    expect(clock.elapsedMs()).toBe(0)
    pass(300)
    expect(clock.elapsedMs()).toBe(300)

    clock.setRunning(false)
    clock.reset()
    pass(300)
    expect(clock.elapsedMs()).toBe(0)
  })

  it('never counts backward when the device clock is set back', () => {
    const clock = createPlayClock()
    clock.setRunning(true)
    pass(-5000)
    expect(clock.elapsedMs()).toBe(0)
  })
})
