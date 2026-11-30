import { profilesActions } from '@tastic/profile'
import { act, fireEvent, render } from '@testing-library/react-native'
import { JSX, useEffect } from 'react'
import { Pressable, Text } from 'react-native'
import { Portal } from 'react-native-paper'

import { PuzzlePnpRound, type PuzzleTurnProps } from '@/components/PuzzlePnpRound'
import { JUMBLE_GAME_ID, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { activePlayerActions } from '@/redux/activePlayerSlice'
import { playerSettingsActions } from '@/redux/playerSettingsSlice'
import { puzzleStatsActions } from '@/redux/puzzleStatsSlice'
import { roundActions } from '@/redux/roundSlice'
import { store } from '@/redux/store'
import { Providers } from '@/testUtils/Providers'
import { safeBack } from '@/utils/navigation'

jest.mock('@/utils/navigation', () => ({ ...jest.requireActual('@/utils/navigation'), safeBack: jest.fn() }))

// A stand-in for a game's screen: it ends its turn when asked, as a board does when time runs out.
const FakeBoard = ({ turn }: { turn?: PuzzleTurnProps }): JSX.Element => (
  <Pressable testID='fake-board' accessibilityRole='button' onPress={() => turn?.onEnd({ points: 3, summary: 'found 3 of 10 words' })}>
    <Text>End turn</Text>
  </Pressable>
)

// A board whose player's packs can make no puzzle, as a game's screen reports it.
const UnavailableBoard = ({ turn }: { turn?: PuzzleTurnProps }): JSX.Element => {
  useEffect(() => turn?.onUnavailable(), [turn])
  return <Text>None of your selected packs</Text>
}

const renderRound = (game: typeof WORD_SEARCH_GAME_ID | typeof JUMBLE_GAME_ID = WORD_SEARCH_GAME_ID) =>
  render(
    <Providers>
      <Portal.Host>
        <PuzzlePnpRound game={game} Screen={FakeBoard} />
      </Portal.Host>
    </Providers>
  )

describe('PuzzlePnpRound', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.useFakeTimers()
    store.dispatch(roundActions.reset())
    store.dispatch(activePlayerActions.setActivePlayer(null))
    store.dispatch(playerSettingsActions.reset())
    store.dispatch(profilesActions.setAll([]))
    store.dispatch(puzzleStatsActions.reset())
    store.dispatch(roundActions.addPnpPlayer())
  })
  afterEach(() => jest.useRealTimers())

  it('opens on the first seat, saying what a turn is, before any board', async () => {
    const screen = await renderRound()

    expect(screen.getByText("Player 1's Turn")).toBeTruthy()
    expect(screen.getByTestId('puzzle-turn-message')).toHaveTextContent('Find as many words as you can in 0:45.')
    expect(screen.queryByTestId('fake-board')).toBeNull()
  })

  it("hands the device around, counting each turn once, in each player's colors and settings, and never Hangman's session", async () => {
    const hangman = store.getState().round.pnp
    const screen = await renderRound()

    await fireEvent.press(screen.getByText('Ready'))
    expect(screen.queryByText("Player 1's Turn")).toBeNull()
    expect(store.getState().activePlayer).toEqual({ profileId: null, seatId: null })

    await fireEvent.press(screen.getByTestId('fake-board'))
    await fireEvent.press(screen.getByTestId('fake-board'))
    expect(store.getState().round.puzzleSessions[WORD_SEARCH_GAME_ID]).toEqual({ standings: { p1: { played: 1, points: 3 } }, lastTurnId: 'p1' })
    // The turn counts in the stats once too: a guest's, on the device's record.
    expect(store.getState().puzzleStats.device.wordsearch).toMatchObject({ turns: 1, points: 3, bestTurn: 3, solved: 0 })
    // The board stays up a moment as it ended, then the card for the next turn.
    expect(screen.queryByText("Player 2's Turn")).toBeNull()
    await act(async () => jest.advanceTimersByTime(1200))

    expect(screen.getByText("Player 2's Turn")).toBeTruthy()
    expect(screen.getByTestId('puzzle-turn-message')).toHaveTextContent('Player 1 found 3 of 10 words.')
    expect(screen.getByLabelText('Player 1: 3 points')).toBeTruthy()
    expect(screen.getByLabelText('Player 2: no turn yet')).toBeTruthy()
    expect(store.getState().activePlayer).toEqual({ profileId: null, seatId: 'p2' })

    await fireEvent.press(screen.getByText('Ready'))
    await fireEvent.press(screen.getByTestId('fake-board'))
    await act(async () => jest.advanceTimersByTime(1200))

    expect(screen.getByText("Player 1's Turn")).toBeTruthy()
    expect(store.getState().round.puzzleSessions[WORD_SEARCH_GAME_ID]?.standings).toEqual({ p1: { played: 1, points: 3 }, p2: { played: 1, points: 3 } })
    expect(store.getState().round.pnp).toBe(hangman)
  })

  it("picks up a session where it was left, and keeps each game's points apart", async () => {
    store.dispatch(roundActions.recordPuzzleTurn({ game: WORD_SEARCH_GAME_ID, seatId: 'p1', points: 5 }))
    const screen = await renderRound(JUMBLE_GAME_ID)

    expect(screen.getByText("Player 1's Turn")).toBeTruthy()
    expect(screen.getByTestId('puzzle-turn-message')).toHaveTextContent('Unscramble as many answers as you can in 1:00.')
    expect(screen.queryByLabelText('Player 1: 5 points')).toBeNull()
  })

  // Otherwise Ready would hand them the same dead board again (the fair pick is still theirs).
  it("leaves the setup screen on a player whose packs can make no puzzle, and doesn't count the turn", async () => {
    store.dispatch(roundActions.recordPuzzleTurn({ game: WORD_SEARCH_GAME_ID, seatId: 'p1', points: 5 }))
    const screen = await render(
      <Providers>
        <Portal.Host>
          <PuzzlePnpRound game={WORD_SEARCH_GAME_ID} Screen={UnavailableBoard} />
        </Portal.Host>
      </Providers>
    )
    expect(store.getState().round.pnp.session.focusedId).toBe('p1')

    await fireEvent.press(screen.getByText('Ready'))

    expect(store.getState().round.pnp.session.focusedId).toBe('p2')
    expect(store.getState().round.puzzleSessions[WORD_SEARCH_GAME_ID]?.standings.p2).toBeUndefined()
  })

  it('goes back to the setup screen from the card, the points kept', async () => {
    store.dispatch(roundActions.recordPuzzleTurn({ game: WORD_SEARCH_GAME_ID, seatId: 'p1', points: 5 }))
    const screen = await renderRound()
    expect(screen.getByText("Player 2's Turn")).toBeTruthy()

    await fireEvent.press(screen.getByText('Back'))

    expect(safeBack).toHaveBeenCalled()
    expect(store.getState().round.puzzleSessions[WORD_SEARCH_GAME_ID]?.standings.p1).toEqual({ played: 1, points: 5 })
  })
})
