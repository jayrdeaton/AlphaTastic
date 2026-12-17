import { act, fireEvent, render } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { Portal } from 'react-native-paper'
import { withDelay } from 'react-native-reanimated'

import { CryptogramScreen } from '@/components/CryptogramScreen'
import { ENTRANCE_COLUMN_STAGGER_MS } from '@/components/Keyboard'
import type { PuzzleTurnProps } from '@/components/PuzzlePnpRound'
import { INFO_ROW_SWEEP_DELAY_MS, KEYBOARD_SWEEP_DELAY_MS, PIECE_STAGGER_MS, WORD_SWEEP_DELAY_MS } from '@/modes/shared/sceneReveal'
import { activePlayerActions } from '@/redux/activePlayerSlice'
import { playerSettingsActions } from '@/redux/playerSettingsSlice'
import { puzzleStatsActions } from '@/redux/puzzleStatsSlice'
import { roundActions } from '@/redux/roundSlice'
import { store } from '@/redux/store'
import { Providers } from '@/testUtils/Providers'
import { type CryptogramBoard, drawCryptogram } from '@/utils/cryptogram'
import { GUEST_PLAYER_KEY } from '@/utils/players'

const mockHaptics = { correctGuess: jest.fn(), wrongGuess: jest.fn(), win: jest.fn() }
const mockSounds = { playCorrect: jest.fn(), playWrong: jest.fn(), playWin: jest.fn() }
jest.mock('@/hooks/useGameHaptics', () => ({ useGameHaptics: () => mockHaptics }))
jest.mock('@/hooks/useSoundEffects', () => ({ useSoundEffects: () => mockSounds }))
jest.mock('@/effects/registry', () => {
  const { createElement } = jest.requireActual('react')
  const { Text } = jest.requireActual('react-native')
  return { DEFAULT_CELEBRATION: { Component: () => createElement(Text, { testID: 'fireworks' }) } }
})
// Hint picks its code letter at random; here always the first open one, so each test knows which.
jest.mock('@/utils/cryptogram', () => {
  const actual = jest.requireActual('@/utils/cryptogram')
  return { ...actual, drawCryptogram: jest.fn(), revealCipher: jest.fn((board, guesses, locked) => actual.revealCipher(board, guesses, locked, () => 0)) }
})

// The mock's own withDelay, watched, so a test can read when each piece of the board's opening sweep
// is due (sceneReveal.ts).
jest.mock('react-native-reanimated', () => {
  const reanimated = jest.requireActual('../../__mocks__/react-native-reanimated')
  return { ...reanimated, withDelay: jest.fn((_ms: number, value: unknown) => value) }
})
const sweepDelays = () =>
  jest
    .mocked(withDelay)
    .mock.calls.map(([ms]) => ms)
    .filter((ms) => ms > 0)

// RED FOX in code, with R given.
const BOARD: CryptogramBoard = { id: 'p1', answer: 'Red Fox', hint: 'An animal', difficultyTier: 'medium', packKey: 'test', packLabel: 'Test Pack', words: ['RED', 'FOX'], cipherWords: ['KLM', 'NPQ'], plainByCipher: { K: 'R', L: 'E', M: 'D', N: 'F', P: 'O', Q: 'X' }, cipherLetters: ['K', 'L', 'M', 'N', 'P', 'Q'], given: ['K'] }

const renderScreen = (props: { turn?: PuzzleTurnProps } = {}) =>
  render(
    <Providers>
      <Portal.Host>
        <CryptogramScreen {...props} />
      </Portal.Host>
    </Providers>
  )
type Screen = Awaited<ReturnType<typeof renderScreen>>
const typeLetters = async (screen: Screen, letters: string) => {
  for (const letter of letters) await fireEvent.press(screen.getByRole('button', { name: letter }))
}

describe('CryptogramScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(drawCryptogram).mockReturnValue(BOARD)
    store.dispatch(activePlayerActions.setActivePlayer(null))
    store.dispatch(playerSettingsActions.reset())
    store.dispatch(puzzleStatsActions.reset())
    store.dispatch(roundActions.reset())
  })
  afterEach(() => jest.useRealTimers())

  // Saved as it's played (Jay, 2026-12-03: a puzzle started and left is picked back up, as in Hangman).
  describe('the saved puzzle', () => {
    const waiting = () => store.getState().round.puzzleBoards.cryptogram?.[GUEST_PLAYER_KEY]

    it('picks a code left part way back up, every letter as it was written', async () => {
      const first = await renderScreen()
      await typeLetters(first, 'ED')
      await first.unmount()
      expect(waiting()?.progress.guesses).toEqual({ K: 'R', L: 'E', M: 'D' })

      jest.mocked(drawCryptogram).mockClear()
      const again = await renderScreen()
      expect(drawCryptogram).not.toHaveBeenCalled()
      expect(again.getByLabelText('Code letter L, written as E')).toBeTruthy()
      expect(again.getByLabelText('Code letter M, written as D')).toBeTruthy()

      // The next open letter is selected, as on a fresh board.
      await typeLetters(again, 'FOX')
      expect(store.getState().puzzleStats.device.cryptogram).toMatchObject({ solved: 1 })
      expect(waiting()).toBeUndefined()
    })
  })

  it("draws with the active player's settings", async () => {
    store.dispatch(playerSettingsActions.setPuzzleOption({ playerKey: GUEST_PLAYER_KEY, game: 'cryptogram', key: 'headStart', value: '5' }))
    await renderScreen()

    expect(jest.mocked(drawCryptogram).mock.calls[0][1]).toEqual({ length: 'medium', headStart: '5', timer: '180' })
  })

  // Hangman's header (Jay, 2026-12-16): the pack at the top with the difficulty under it, and Hint, a
  // lightbulb by the cog, whose first press shows the clue there, and whose next solve a code letter.
  it('shows the coded answer and the given letter, with the pack at the top and the clue for the first Hint', async () => {
    const screen = await renderScreen()

    expect(screen.getByLabelText('Code letter K, fixed as R')).toBeTruthy()
    expect(screen.getByLabelText('Code letter L, empty')).toBeTruthy()
    expect(screen.getByTestId('puzzle-theme')).toHaveTextContent('Test Pack')
    expect(screen.getByLabelText('Difficulty: Medium')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hint' }).props.accessibilityHint).toBe('Shows the clue')

    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    expect(screen.getByLabelText('Difficulty: Medium. An animal')).toBeTruthy()
    expect(screen.getByLabelText('Code letter L, empty')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hint' }).props.accessibilityHint).toBe('Solves a code letter')
    expect(store.getState().round.puzzleBoards.cryptogram?.[GUEST_PLAYER_KEY]?.progress).toMatchObject({ clueShown: true })
  })

  // Hangman's opening sweep, bottom to top (Jay, 2026-12-16): the keys column by column as Hangman's
  // do, then each word's cells one after another, both words together, then the header.
  it('comes in with the sweep: the keys by column, then the code, then the header', async () => {
    jest.mocked(withDelay).mockClear()
    await renderScreen()

    expect(sweepDelays()).toEqual(expect.arrayContaining([KEYBOARD_SWEEP_DELAY_MS, KEYBOARD_SWEEP_DELAY_MS + ENTRANCE_COLUMN_STAGGER_MS, WORD_SWEEP_DELAY_MS, WORD_SWEEP_DELAY_MS + 2 * PIECE_STAGGER_MS, INFO_ROW_SWEEP_DELAY_MS]))
    // Three letters a word, so no cell's turn comes later than the third's.
    expect(
      sweepDelays()
        .filter((ms) => ms > WORD_SWEEP_DELAY_MS && ms < INFO_ROW_SWEEP_DELAY_MS && (ms - WORD_SWEEP_DELAY_MS) % PIECE_STAGGER_MS === 0)
        .every((ms) => ms <= WORD_SWEEP_DELAY_MS + 2 * PIECE_STAGGER_MS)
    ).toBe(true)
  })

  it('writes into the selected code letter and moves to the next open one', async () => {
    const screen = await renderScreen()

    await typeLetters(screen, 'E')

    expect(screen.getByLabelText('Code letter L, written as E')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Code letter M, empty', selected: true })).toBeTruthy()
  })

  it('moves a letter written twice, and erases the selected one', async () => {
    const screen = await renderScreen()
    await typeLetters(screen, 'EE')

    expect(screen.getByLabelText('Code letter L, empty')).toBeTruthy()
    expect(screen.getByLabelText('Code letter M, written as E')).toBeTruthy()

    await fireEvent.press(screen.getByLabelText('Code letter M, written as E'))
    await fireEvent.press(screen.getByLabelText('Erase'))
    expect(screen.getByLabelText('Code letter M, empty')).toBeTruthy()
  })

  // Erase as Backspace (Jay, 2026-12-17: it only erased the selected letter, which typing had already
  // moved on to the next blank, so it never took back what was just typed).
  it('takes back the last letter typed with Erase, and selects its code letter to write it again', async () => {
    const screen = await renderScreen()
    await typeLetters(screen, 'ED')
    expect(screen.getByRole('button', { name: 'Code letter N, empty', selected: true })).toBeTruthy()

    await fireEvent.press(screen.getByLabelText('Erase'))
    expect(screen.getByRole('button', { name: 'Code letter M, empty', selected: true })).toBeTruthy()
    expect(screen.getByLabelText('Code letter L, written as E')).toBeTruthy()

    await fireEvent.press(screen.getByLabelText('Erase'))
    expect(screen.getByRole('button', { name: 'Code letter L, empty', selected: true })).toBeTruthy()
    // Nothing left to take back but the given R, which stays.
    await fireEvent.press(screen.getByLabelText('Erase'))
    expect(screen.getByLabelText('Code letter K, fixed as R')).toBeTruthy()
  })

  it('takes back the letter typed last, not the one before the selection', async () => {
    const screen = await renderScreen()
    await typeLetters(screen, 'E')
    await fireEvent.press(screen.getByLabelText('Code letter Q, empty'))
    await typeLetters(screen, 'X')
    // Writing X moved the selection round to M.
    expect(screen.getByRole('button', { name: 'Code letter M, empty', selected: true })).toBeTruthy()

    await fireEvent.press(screen.getByLabelText('Erase'))
    expect(screen.getByRole('button', { name: 'Code letter Q, empty', selected: true })).toBeTruthy()
    expect(screen.getByLabelText('Code letter L, written as E')).toBeTruthy()
  })

  // Jay, 2026-12-17: the head start's letters can't be erased, so they look it, shaded with no blank.
  it('shades a given letter, so it reads as fixed', async () => {
    const screen = await renderScreen()

    const given = screen.getByRole('button', { name: 'Code letter K, fixed as R', disabled: true })
    const open = screen.getByLabelText('Code letter L, empty')
    expect(StyleSheet.flatten(given.props.style).backgroundColor).not.toBe('transparent')
    expect(StyleSheet.flatten(open.props.style).backgroundColor).not.toBe(StyleSheet.flatten(given.props.style).backgroundColor)
  })

  // Random since Jay, 2026-12-17 (the test's mock takes the first open one); the player's selection stays.
  it('solves a code letter with Hint, leaving the selection where it was', async () => {
    const screen = await renderScreen()
    await fireEvent.press(screen.getByLabelText('Code letter Q, empty'))

    // The clue, then a letter.
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    expect(screen.getByLabelText('Code letter L, fixed as E')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Code letter Q, empty', selected: true })).toBeTruthy()
  })

  it('keeps a given letter fixed', async () => {
    const screen = await renderScreen()

    expect(screen.getByRole('button', { name: 'R', disabled: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Code letter K, fixed as R', disabled: true })).toBeTruthy()
  })

  it('says so when every letter is written but some are wrong', async () => {
    const screen = await renderScreen()

    await typeLetters(screen, 'EDFXO')

    expect(screen.getByTestId('cryptogram-status')).toHaveTextContent('Not quite. Some letters are wrong.')
    expect(mockHaptics.wrongGuess).toHaveBeenCalledTimes(1)
  })

  it('celebrates the solved answer, counting hints, then deals another', async () => {
    const screen = await renderScreen()
    jest.useFakeTimers()

    // The clue, then two letters.
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    expect(screen.getByLabelText('Code letter L, fixed as E')).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    await typeLetters(screen, 'FOX')
    expect(mockHaptics.win).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('fireworks')).toBeTruthy()

    await act(async () => jest.advanceTimersByTime(2000))
    expect(screen.getByText(/Red Fox, cracked with 3 hints in/)).toBeTruthy()

    await fireEvent.press(screen.getByText('Next Puzzle'))
    expect(screen.queryByText('Puzzle Solved!')).toBeNull()
    expect(drawCryptogram).toHaveBeenCalledTimes(2)
  })

  it('says when no selected pack can make one', async () => {
    jest.mocked(drawCryptogram).mockReturnValue(null)
    const screen = await renderScreen()

    expect(screen.getByText('None of your selected packs has enough longer answers for a code.')).toBeTruthy()
  })

  // The puzzle games' stats (Jay, 2026-11-29): a code cracked alone, for whoever is playing.
  it("adds a code cracked alone to the player's stats", async () => {
    const screen = await renderScreen()

    await typeLetters(screen, 'EDFOX')

    expect(store.getState().puzzleStats.device.cryptogram).toMatchObject({ solved: 1, hints: 0 })
  })

  it('counts the hint that cracks the code', async () => {
    const screen = await renderScreen()

    // The clue, then the code's five open letters.
    for (let press = 0; press < 6; press += 1) await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))

    expect(store.getState().puzzleStats.device.cryptogram).toMatchObject({ solved: 1, hints: 6 })
  })

  // Pass & Play (Jay, 2026-11-29): a race against the turn player's timer, a point per code word cracked.
  describe('a Pass & Play turn', () => {
    it('ends early once the whole code is cracked, scoring every word, with no Hint and the clue shown from the start', async () => {
      const onEnd = jest.fn()
      const screen = await renderScreen({ turn: { onEnd, onUnavailable: jest.fn() } })
      expect(screen.queryByRole('button', { name: 'Hint' })).toBeNull()
      expect(screen.getByLabelText('Difficulty: Medium. An animal')).toBeTruthy()

      await typeLetters(screen, 'EDFOX')

      expect(onEnd).toHaveBeenCalledTimes(1)
      expect(onEnd).toHaveBeenCalledWith({ points: 2, summary: expect.stringMatching(/^cracked the whole code with \d:\d\d to spare$/) })
      expect(screen.queryByText('Puzzle Solved!')).toBeNull()
    })

    it('scores the words written out right when time runs out, and gives the answer', async () => {
      const onEnd = jest.fn()
      store.dispatch(playerSettingsActions.setPuzzleOption({ playerKey: GUEST_PLAYER_KEY, game: 'cryptogram', key: 'timer', value: '120' }))
      jest.useFakeTimers()
      const screen = await renderScreen({ turn: { onEnd, onUnavailable: jest.fn() } })
      expect(screen.getByTestId('puzzle-turn-clock')).toHaveTextContent('2:00')

      await typeLetters(screen, 'EDF')
      await act(async () => jest.advanceTimersByTime(119_000))
      expect(onEnd).not.toHaveBeenCalled()
      await act(async () => jest.advanceTimersByTime(1_000))

      expect(onEnd).toHaveBeenCalledTimes(1)
      expect(onEnd).toHaveBeenCalledWith({ points: 1, summary: 'cracked 1 of 2 words', detail: 'It was Red Fox.' })
      expect(screen.getByTestId('puzzle-turn-clock')).toHaveTextContent('0:00')
    })

    it("doesn't score a word the head start already finished", async () => {
      jest.mocked(drawCryptogram).mockReturnValue({ ...BOARD, given: ['K', 'L', 'M'] })
      const onEnd = jest.fn()
      jest.useFakeTimers()
      await renderScreen({ turn: { onEnd, onUnavailable: jest.fn() } })

      await act(async () => jest.advanceTimersByTime(180_000))

      expect(onEnd).toHaveBeenCalledWith({ points: 0, summary: 'cracked 0 of 1 word', detail: 'It was Red Fox.' })
    })
  })
})
