import { FeedbackPressProvider } from '@rific/feedback-press'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { createAudioPlayer } from 'expo-audio'
import type { ReactNode } from 'react'

import { useSoundEffects } from '@/hooks/useSoundEffects'

const mockCreateAudioPlayer = jest.mocked(createAudioPlayer)

// One awaited act() over the plays and the wait: see useClickSound.test.tsx.
const playAllAndFlush = async (sounds: ReturnType<typeof useSoundEffects>) => {
  await act(async () => {
    sounds.playCorrect()
    sounds.playWrong()
    sounds.playWin()
    sounds.playLoss()
    await new Promise((resolve) => setTimeout(resolve, 40))
  })
}

const withSound = (enabled: boolean) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <FeedbackPressProvider soundInitialValue={{ enabled }}>{children}</FeedbackPressProvider>
  }

describe('useSoundEffects', () => {
  beforeEach(() => {
    mockCreateAudioPlayer.mockClear()
  })

  it('plays each clip on a player of its own when sound is on', async () => {
    const { result } = await renderHook(() => useSoundEffects(), { wrapper: withSound(true) })
    await waitFor(() => expect(mockCreateAudioPlayer).toHaveBeenCalledTimes(4))

    await playAllAndFlush(result.current)

    const players = mockCreateAudioPlayer.mock.results.map((r) => r.value)
    expect(players).toHaveLength(4)
    players.forEach((player) => expect(player.play).toHaveBeenCalledTimes(1))
  })

  it('makes no players and plays nothing while sound is off', async () => {
    const { result } = await renderHook(() => useSoundEffects(), { wrapper: withSound(false) })

    await playAllAndFlush(result.current)

    expect(mockCreateAudioPlayer).not.toHaveBeenCalled()
  })
})
