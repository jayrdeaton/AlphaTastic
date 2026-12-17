import { act, fireEvent, render } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'

import Play from '@/app/play/[game]'
import { CRYPTOGRAM_GAME_ID, type GameId, HANGMAN_GAME_ID, JUMBLE_GAME_ID, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { GUIDE_VERSION, guideSlices } from '@/redux/guideSlice'
import { roundActions } from '@/redux/roundSlice'
import { store } from '@/redux/store'
import { Providers } from '@/testUtils/Providers'

// The shell mounts this at its root, around every route; it isn't exported, so the test reaches it by path.
import { LastActiveGameProvider } from '../../../node_modules/@tastic/shell/src/hooks/useLastActiveGame'

// Each game's How to Play cards open over its board the first time it's played, however the player got
// there, and its board's Settings replays them (Jay asked for both, with the setup page's own row, which
// loadoutRoute.test.tsx covers). Every game's play screen is the shell's PlayRoute, as the app's is.
const GAMES: [GameId, string][] = [
  [HANGMAN_GAME_ID, 'Guess the Word'],
  [WORD_SEARCH_GAME_ID, 'Find the Words'],
  [JUMBLE_GAME_ID, 'Spell the Answer'],
  [CRYPTOGRAM_GAME_ID, 'Crack the Code']
]

// Each game's rules sheet, by a line only it has: its board's Settings has a Rules row (shell 0.35.0) since
// Home's rules buttons went.
const RULE_LINE: Record<GameId, string> = {
  [HANGMAN_GAME_ID]: 'Fill in every letter to win. Six misses lose the round.',
  [WORD_SEARCH_GAME_ID]: 'Every word in the list is hidden in the grid, in a straight line.',
  [JUMBLE_GAME_ID]: 'Unscramble the letters to spell an answer.',
  [CRYPTOGRAM_GAME_ID]: 'Write out the whole answer to win.'
}

const renderPlay = (game: GameId) => {
  jest.mocked(useLocalSearchParams).mockReturnValue(game === HANGMAN_GAME_ID ? { game, mode: 'solo' } : { game })
  return render(
    <Providers>
      <LastActiveGameProvider>
        <Play />
      </LastActiveGameProvider>
    </Providers>
  )
}
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms))

describe("a game's How to Play on its board", () => {
  beforeEach(() => {
    jest.useFakeTimers()
    store.dispatch(roundActions.reset())
  })
  afterEach(() => {
    jest.useRealTimers()
    jest.mocked(useLocalSearchParams).mockReturnValue({})
  })

  it.each(GAMES)("opens %s's cards on its first play, and not again once they are seen", async (game, firstCard) => {
    const screen = await renderPlay(game)
    expect(screen.queryByText(firstCard)).toBeNull()

    await wait(1000)
    expect(screen.getByText(firstCard)).toBeTruthy()
    await fireEvent.press(screen.getByText('Next'))
    await fireEvent.press(screen.getByText('Next'))
    await fireEvent.press(screen.getByText('Ready'))
    expect(screen.queryByText(firstCard)).toBeNull()
    expect(guideSlices[game].selectVersionSeen(store.getState())).toBe(GUIDE_VERSION)

    await screen.unmount()
    const again = await renderPlay(game)
    await wait(1000)
    expect(again.queryByText(firstCard)).toBeNull()
  })

  it.each(GAMES)("replays %s's cards from its board's Settings", async (game, firstCard) => {
    store.dispatch(guideSlices[game].actions.markSeen(GUIDE_VERSION))
    const screen = await renderPlay(game)
    await wait(1000)
    expect(screen.queryByText(firstCard)).toBeNull()

    await fireEvent.press(screen.getByLabelText('Settings'))
    await fireEvent.press(screen.getByText('How to Play'))
    await wait(1000)

    expect(screen.getByText(firstCard)).toBeTruthy()
  })

  it.each(GAMES)("opens %s's rules sheet from its board's Settings", async (game) => {
    store.dispatch(guideSlices[game].actions.markSeen(GUIDE_VERSION))
    const screen = await renderPlay(game)
    await wait(1000)
    expect(screen.queryByText(RULE_LINE[game])).toBeNull()

    await fireEvent.press(screen.getByLabelText('Settings'))
    await fireEvent.press(screen.getByText('Rules'))
    await wait(1000)

    expect(screen.getByText(RULE_LINE[game])).toBeTruthy()
    await fireEvent.press(screen.getByText('Done'))
    expect(screen.queryByText(RULE_LINE[game])).toBeNull()
  })
})
