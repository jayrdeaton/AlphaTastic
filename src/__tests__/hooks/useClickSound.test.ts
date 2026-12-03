import { useSoundSettings } from '@rific/feedback-press'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { createAudioPlayer } from 'expo-audio'

import { useClickSound } from '@/hooks/useClickSound'

jest.mock('@rific/feedback-press', () => ({ ...jest.requireActual('@rific/feedback-press'), useSoundSettings: jest.fn() }))

const mockUseSoundSettings = jest.mocked(useSoundSettings)
// @rific/feedback-press/audio's useAudioPool builds its pool with createAudioPlayer (a plain
// factory), not the useAudioPlayer hook.
const mockCreateAudioPlayer = jest.mocked(createAudioPlayer)

// The setTimeout(0) deferral (see @rific/feedback-press's triggerPlayback) means play() lands a
// macrotask after playClick() returns. A rewound player only plays, no seek, so that one task is all
// there is, and it always comes due before the 10ms timer below. A single awaited async act()
// covering both the call and the wait is what's actually needed here:
// splitting them into a bare act() followed by a separate await leaves React's act-tracking in a
// state that silently breaks the NEXT test's own render in this file.
const clickAndFlush = async (playClick: () => void) => {
  await act(async () => {
    playClick()
    await new Promise((resolve) => setTimeout(resolve, 10))
  })
}

// useAudioPool makes its first player a tick after mount, once the audio session is ready, and through
// the app-wide queue (@rific/feedback-press 0.15): a chain of zero-delay tasks, each scheduled as the one
// before it runs. Waited for, not slept on: on a loaded Mac a fixed 20ms timer came due before the
// queue's own task was even scheduled, and the test saw no player (2026-12-03).
const waitForPlayer = () => waitFor(() => expect(mockCreateAudioPlayer).toHaveBeenCalledTimes(1))

describe('useClickSound', () => {
  beforeEach(() => {
    mockCreateAudioPlayer.mockClear()
  })

  it('plays when sound is enabled', async () => {
    mockUseSoundSettings.mockReturnValue({ settings: { enabled: true }, set: jest.fn() })
    const { result } = await renderHook(() => useClickSound())
    await waitForPlayer()
    const player = mockCreateAudioPlayer.mock.results[0].value

    await clickAndFlush(result.current.playClick)

    // @rific/feedback-press 0.13.1 rewinds each player as its clip finishes, so a trigger only calls play().
    expect(player.seekTo).not.toHaveBeenCalled()
    expect(player.play).toHaveBeenCalledTimes(1)
  })

  it('no-ops when sound is disabled', async () => {
    mockUseSoundSettings.mockReturnValue({ settings: { enabled: false }, set: jest.fn() })
    const { result } = await renderHook(() => useClickSound())
    await waitForPlayer()
    const player = mockCreateAudioPlayer.mock.results[0].value

    await clickAndFlush(result.current.playClick)

    expect(player.play).not.toHaveBeenCalled()
  })
})
