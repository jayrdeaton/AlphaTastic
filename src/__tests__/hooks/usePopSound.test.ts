import { useSoundSettings } from '@rific/feedback-press'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { createAudioPlayer } from 'expo-audio'

import { usePopSound } from '@/hooks/usePopSound'

jest.mock('@rific/feedback-press', () => ({ ...jest.requireActual('@rific/feedback-press'), useSoundSettings: jest.fn() }))

const mockUseSoundSettings = jest.mocked(useSoundSettings)
// @rific/feedback-press/audio's useAudioPool builds its pool with createAudioPlayer (a plain
// factory), not the useAudioPlayer hook.
const mockCreateAudioPlayer = jest.mocked(createAudioPlayer)

// A play lands a zero-delay task after the pop. Waiting one longer timer is enough to see it, since timers
// come due in order: see useClickSound.test.ts's comment on why it's one awaited async act().
const popAndFlush = async (playPop: () => void) => {
  await act(async () => {
    playPop()
    await new Promise((resolve) => setTimeout(resolve, 40))
  })
}

// useAudioPool makes its first player a tick after mount, once the audio session is ready, and through
// the app-wide queue (@rific/feedback-press 0.15): a chain of zero-delay tasks, each scheduled as the one
// before it runs. Waited for, not slept on: on a loaded Mac a fixed 20ms timer came due before the
// queue's own task was even scheduled, and the test saw no player (2026-12-03).
const waitForPlayers = (count: number) => waitFor(() => expect(mockCreateAudioPlayer).toHaveBeenCalledTimes(count))

describe('usePopSound', () => {
  beforeEach(() => {
    mockCreateAudioPlayer.mockClear()
    mockUseSoundSettings.mockReturnValue({ settings: { enabled: true }, set: jest.fn() })
  })

  it('starts with one player and grows to four as pops overlap, the fifth restarting the first', async () => {
    const { result } = await renderHook(() => usePopSound())
    await waitForPlayers(1)

    // No clip finishes under the mock, so each pop after the first finds every player busy and gets a new
    // one, made a task at a time through the same queue, until there are four; the fifth restarts the first.
    for (let i = 0; i < 5; i++) result.current.playPop()

    await waitFor(() => {
      const players = mockCreateAudioPlayer.mock.results.map((r) => r.value)
      expect(players).toHaveLength(4)
      expect(players[0].play).toHaveBeenCalledTimes(2)
      expect(players[1].play).toHaveBeenCalledTimes(1)
      expect(players[2].play).toHaveBeenCalledTimes(1)
      expect(players[3].play).toHaveBeenCalledTimes(1)
    })
  })

  it('no-ops when sound is disabled', async () => {
    mockUseSoundSettings.mockReturnValue({ settings: { enabled: false }, set: jest.fn() })
    const { result } = await renderHook(() => usePopSound())
    await waitForPlayers(1)
    await popAndFlush(result.current.playPop)

    const players = mockCreateAudioPlayer.mock.results.map((r) => r.value)
    expect(players).toHaveLength(1)

    expect(players.every((player) => player.play.mock.calls.length === 0)).toBe(true)
  })
})
