import { useSoundSettings } from '@rific/feedback-press'
import { act, renderHook } from '@testing-library/react-native'
import { createAudioPlayer } from 'expo-audio'

import { usePopSound } from '@/hooks/usePopSound'

jest.mock('@rific/feedback-press', () => ({ ...jest.requireActual('@rific/feedback-press'), useSoundSettings: jest.fn() }))

const mockUseSoundSettings = jest.mocked(useSoundSettings)
// @rific/feedback-press/audio's useAudioPool builds its pool with createAudioPlayer (a plain
// factory), not the useAudioPlayer hook.
const mockCreateAudioPlayer = jest.mocked(createAudioPlayer)

// Same setTimeout(0)-plus-promise deferral as useClickSound.ts - see that test file's own
// comment on why a single awaited async act() (not a bare act() followed by a separate await) is
// what's actually needed to avoid corrupting the next test's own render in this file.
const popAndFlush = async (playPop: () => void, times = 1) => {
  await act(async () => {
    for (let i = 0; i < times; i++) playPop()
    await new Promise((resolve) => setTimeout(resolve, 40))
  })
}

// useAudioPool makes its first player a tick after mount, once the audio session is ready, and through
// the app-wide queue (@rific/feedback-press 0.15): a few macrotasks before createAudioPlayer is called.
const flushPoolCreation = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

describe('usePopSound', () => {
  beforeEach(() => {
    mockCreateAudioPlayer.mockClear()
    mockUseSoundSettings.mockReturnValue({ settings: { enabled: true }, set: jest.fn() })
  })

  it('starts with one player and grows to four as pops overlap, the fifth restarting the first', async () => {
    const { result } = await renderHook(() => usePopSound())
    await flushPoolCreation()
    expect(mockCreateAudioPlayer).toHaveBeenCalledTimes(1)

    await popAndFlush(result.current.playPop, 5)

    const players = mockCreateAudioPlayer.mock.results.map((r) => r.value)
    expect(players).toHaveLength(4)
    expect(players[0].play).toHaveBeenCalledTimes(2)
    expect(players[1].play).toHaveBeenCalledTimes(1)
    expect(players[2].play).toHaveBeenCalledTimes(1)
    expect(players[3].play).toHaveBeenCalledTimes(1)
  })

  it('no-ops when sound is disabled', async () => {
    mockUseSoundSettings.mockReturnValue({ settings: { enabled: false }, set: jest.fn() })
    const { result } = await renderHook(() => usePopSound())
    await flushPoolCreation()
    await popAndFlush(result.current.playPop)

    const players = mockCreateAudioPlayer.mock.results.map((r) => r.value)
    expect(players).toHaveLength(1)

    expect(players.every((player) => player.play.mock.calls.length === 0)).toBe(true)
  })
})
