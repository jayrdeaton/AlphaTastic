import { act, fireEvent, render, within } from '@testing-library/react-native'
import { Portal } from 'react-native-paper'

import { JumbleScreen } from '@/components/JumbleScreen'
import type { PuzzleTurnProps } from '@/components/PuzzlePnpRound'
import { activePlayerActions } from '@/redux/activePlayerSlice'
import { playerSettingsActions } from '@/redux/playerSettingsSlice'
import { puzzleStatsActions } from '@/redux/puzzleStatsSlice'
import { roundActions } from '@/redux/roundSlice'
import { store } from '@/redux/store'
import { Providers } from '@/testUtils/Providers'
import { drawJumbleRound, type JumblePuzzle, type JumbleRound } from '@/utils/jumble'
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
jest.mock('@/utils/jumble', () => ({ ...jest.requireActual('@/utils/jumble'), drawJumbleRound: jest.fn() }))

const puzzle = (answer: string): JumblePuzzle => {
  const letters = answer.replace(/ /g, '')
  return { id: answer, answer, hint: `About ${answer}`, difficultyTier: 'easy', words: answer.split(' '), letters, tiles: [...letters].map((letter, id) => ({ id, letter })) }
}
const ROUND: JumbleRound = { packKey: 'test', packLabel: 'Test Pack', puzzles: ['CAT', 'DOG', 'OWL', 'HEN', 'RED FOX'].map(puzzle) }

type Screen = Awaited<ReturnType<typeof renderScreen>>
const renderScreen = (props: { turn?: PuzzleTurnProps } = {}) =>
  render(
    <Providers>
      <Portal.Host>
        <JumbleScreen {...props} />
      </Portal.Host>
    </Providers>
  )
const pressTiles = async (screen: Screen, ids: number[]) => {
  for (const id of ids) await fireEvent.press(screen.getByTestId(`jumble-tile-${id}`))
}
const nextWord = () => act(async () => jest.advanceTimersByTime(800))

describe('JumbleScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(drawJumbleRound).mockReturnValue(ROUND)
    store.dispatch(activePlayerActions.setActivePlayer(null))
    store.dispatch(playerSettingsActions.reset())
    store.dispatch(puzzleStatsActions.reset())
    store.dispatch(roundActions.reset())
  })
  afterEach(() => jest.useRealTimers())

  // Saved as it's played (Jay, 2026-12-03: a puzzle started and left is picked back up, as in Hangman).
  describe('the saved puzzle', () => {
    const waiting = () => store.getState().round.puzzleBoards.jumble?.[GUEST_PLAYER_KEY]

    it('picks a round left part way back up: the answer it was on, its letters, hints and clue', async () => {
      jest.mocked(drawJumbleRound).mockReturnValue({ ...ROUND, puzzles: ROUND.puzzles.slice(0, 2) })
      jest.useFakeTimers()
      const first = await renderScreen()
      // CAT, then the D of DOG and a revealed letter.
      await pressTiles(first, [0, 1, 2])
      await nextWord()
      await pressTiles(first, [0])
      await fireEvent.press(first.getByText('Reveal Letter'))
      await fireEvent.press(first.getByLabelText('Show hint'))
      await first.unmount()
      expect(waiting()?.progress).toMatchObject({ index: 1, slots: [0, 1, null], locked: [1] })

      jest.mocked(drawJumbleRound).mockClear()
      const again = await renderScreen()
      expect(drawJumbleRound).not.toHaveBeenCalled()
      expect(again.getByTestId('jumble-progress')).toHaveTextContent('Answer 2 of 2')
      expect(again.getByLabelText('Answer letter 1, D')).toBeTruthy()
      expect(again.getByLabelText('Answer letter 2, O')).toBeTruthy()
      expect(again.getByLabelText('Test Pack. About DOG')).toBeTruthy()

      // Two hints: the letter revealed and the clue opened.
      await pressTiles(again, [2])
      expect(store.getState().puzzleStats.device.jumble).toMatchObject({ solved: 1, hints: 2 })
      expect(waiting()).toBeUndefined()
    })

    // An answer just unscrambled is saved as the next, so a round picked back up never lands on it.
    it('saves an answer just unscrambled as the next one, untouched and its Hint closed', async () => {
      jest.useFakeTimers()
      const screen = await renderScreen()
      await fireEvent.press(screen.getByLabelText('Show hint'))
      await pressTiles(screen, [0, 1, 2])
      expect(waiting()).toMatchObject({ clueShown: false, hints: 1, progress: { index: 1, slots: [null, null, null], locked: [] } })
      await screen.unmount()

      const again = await renderScreen()
      expect(again.getByTestId('jumble-progress')).toHaveTextContent('Answer 2 of 5')
      expect(again.getByLabelText('Show hint')).toBeTruthy()
    })
  })

  // Hangman's pills (Jay, 2026-11-19): the answer's difficulty, and Hint keeping the pack and clue until
  // it's pressed, which counts as a hint.
  it('draws from the active player’s packs and settings, with the pack and clue behind Hint', async () => {
    store.dispatch(playerSettingsActions.setPuzzleOption({ playerKey: GUEST_PLAYER_KEY, game: 'jumble', key: 'length', value: 'long' }))
    store.dispatch(playerSettingsActions.setPackKeys({ playerKey: GUEST_PLAYER_KEY, packKeys: ['animals'] }))
    const screen = await renderScreen()

    expect(drawJumbleRound).toHaveBeenCalledWith(['animals'], { answers: '5', length: 'long', timer: '60' })
    expect(screen.getByTestId('jumble-progress')).toHaveTextContent('Answer 1 of 5')
    expect(screen.getByLabelText('Difficulty: Easy')).toBeTruthy()
    expect(screen.queryByText(/Test Pack/)).toBeNull()
    expect(screen.queryByText(/About CAT/)).toBeNull()

    await fireEvent.press(screen.getByLabelText('Show hint'))
    expect(screen.getByLabelText('Test Pack. About CAT')).toBeTruthy()
  })

  it('moves tiles into the answer and back to the pool', async () => {
    const screen = await renderScreen()

    await pressTiles(screen, [2])
    expect(screen.queryByTestId('jumble-tile-2')).toBeNull()
    expect(screen.getByLabelText('Answer letter 1, T')).toBeTruthy()

    await fireEvent.press(screen.getByTestId('jumble-slot-0'))
    expect(screen.getByTestId('jumble-tile-2')).toBeTruthy()
  })

  it('says so when the letters are all placed wrong, and lets them be cleared', async () => {
    const screen = await renderScreen()

    await pressTiles(screen, [2, 1, 0])
    expect(screen.getByTestId('jumble-status')).toHaveTextContent('Not quite. Tap a letter to take it back.')
    expect(mockHaptics.wrongGuess).toHaveBeenCalledTimes(1)
    expect(mockSounds.playWrong).toHaveBeenCalledTimes(1)

    await fireEvent.press(screen.getByText('Clear'))
    for (const id of [0, 1, 2]) expect(screen.getByTestId(`jumble-tile-${id}`)).toBeTruthy()
  })

  // The Hint closes for each answer, as for each of Hangman's words (Jay, 2026-12-15: it stayed open for
  // the round, showing every answer's clue for the one press).
  it('moves to the next answer after a solved one, its Hint closed until pressed again', async () => {
    const screen = await renderScreen()
    await fireEvent.press(screen.getByLabelText('Show hint'))
    jest.useFakeTimers()

    await pressTiles(screen, [0, 1, 2])
    expect(mockHaptics.correctGuess).toHaveBeenCalledTimes(1)
    // The answer just solved keeps its clue until the next one comes up.
    expect(screen.getByLabelText('Test Pack. About CAT')).toBeTruthy()
    await nextWord()

    expect(screen.getByTestId('jumble-progress')).toHaveTextContent('Answer 2 of 5')
    expect(screen.queryByLabelText('Test Pack. About DOG')).toBeNull()
    await fireEvent.press(screen.getByLabelText('Show hint'))
    expect(screen.getByLabelText('Test Pack. About DOG')).toBeTruthy()
  })

  // The row holds the room the round's tallest clue needs from its first answer (PuzzleInfoRow's
  // reserveFor), so the board never moves as a Hint opens or the next answer comes up.
  it("holds room for every answer's open Hint", async () => {
    const screen = await renderScreen()

    const room = within(screen.getByTestId('hint-room', { includeHiddenElements: true }))
    for (const puzzle of ROUND.puzzles) expect(room.getByText(`Test Pack  |  ${puzzle.hint}`, { includeHiddenElements: true })).toBeTruthy()
  })

  it('fixes a hinted letter so it stays through Clear', async () => {
    const screen = await renderScreen()

    await fireEvent.press(screen.getByText('Reveal Letter'))
    await pressTiles(screen, [2])
    await fireEvent.press(screen.getByText('Clear'))

    expect(screen.getByLabelText('Answer letter 1, C')).toBeTruthy()
    expect(screen.getByTestId('jumble-tile-2')).toBeTruthy()
  })

  it('celebrates the fifth answer, counting hints, then offers another round', async () => {
    const screen = await renderScreen()
    jest.useFakeTimers()
    for (let word = 0; word < 4; word++) {
      await pressTiles(screen, [0, 1, 2])
      await nextWord()
    }

    await fireEvent.press(screen.getByText('Reveal Letter'))
    await pressTiles(screen, [1, 2, 3, 4, 5])
    expect(mockHaptics.win).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('fireworks')).toBeTruthy()

    await act(async () => jest.advanceTimersByTime(2000))
    expect(screen.getByText(/You unscrambled all 5 with 1 hint in/)).toBeTruthy()

    await fireEvent.press(screen.getByText('Next Puzzle'))
    expect(screen.queryByText('Puzzle Solved!')).toBeNull()
    expect(screen.getByTestId('jumble-progress')).toHaveTextContent('Answer 1 of 5')
    expect(drawJumbleRound).toHaveBeenCalledTimes(2)
  })

  it('says when no selected pack can make a round', async () => {
    jest.mocked(drawJumbleRound).mockReturnValue(null)
    const screen = await renderScreen()

    expect(screen.getByText('None of your selected packs has enough answers of the right length.')).toBeTruthy()
  })

  // The puzzle games' stats (Jay, 2026-11-29): a round solved alone, with the hints it took.
  it("adds a round unscrambled alone to the player's stats, with its hints", async () => {
    jest.mocked(drawJumbleRound).mockReturnValue({ ...ROUND, puzzles: [puzzle('RED FOX')] })
    const screen = await renderScreen()

    await fireEvent.press(screen.getByText('Reveal Letter'))
    await pressTiles(screen, [1, 2, 3, 4, 5])

    expect(store.getState().puzzleStats.device.jumble).toMatchObject({ solved: 1, hints: 1 })
  })

  // A hint that places the last letter solves the round in the same press (caught in the web preview:
  // 57 on the solved card, 56 in Stats).
  it('counts the hint that finishes the round', async () => {
    jest.mocked(drawJumbleRound).mockReturnValue({ ...ROUND, puzzles: [puzzle('RED FOX')] })
    const screen = await renderScreen()

    for (let press = 0; press < 6; press += 1) await fireEvent.press(screen.getByText('Reveal Letter'))

    expect(store.getState().puzzleStats.device.jumble).toMatchObject({ solved: 1, hints: 6 })
  })

  // Pass & Play (Jay, 2026-11-29): a race against the turn player's timer, a point per answer.
  describe('a Pass & Play turn', () => {
    it('ends early once every answer is unscrambled, scoring them all, with no Reveal Letter', async () => {
      const onEnd = jest.fn()
      jest.mocked(drawJumbleRound).mockReturnValue({ ...ROUND, puzzles: [puzzle('RED FOX')] })
      const screen = await renderScreen({ turn: { onEnd, onUnavailable: jest.fn() } })
      expect(screen.queryByText('Reveal Letter')).toBeNull()

      await pressTiles(screen, [0, 1, 2, 3, 4, 5])

      expect(onEnd).toHaveBeenCalledTimes(1)
      expect(onEnd).toHaveBeenCalledWith({ points: 1, summary: expect.stringMatching(/^unscrambled all 1 with \d:\d\d to spare$/) })
      expect(screen.queryByText('Puzzle Solved!')).toBeNull()
    })

    it('scores the answers unscrambled when time runs out, and gives the one on the board', async () => {
      const onEnd = jest.fn()
      jest.mocked(drawJumbleRound).mockReturnValue({ ...ROUND, puzzles: [puzzle('RED FOX'), puzzle('BLUE JAY')] })
      jest.useFakeTimers()
      const screen = await renderScreen({ turn: { onEnd, onUnavailable: jest.fn() } })
      expect(screen.getByTestId('puzzle-turn-clock')).toHaveTextContent('1:00')

      await pressTiles(screen, [0, 1, 2, 3, 4, 5])
      await act(async () => jest.advanceTimersByTime(60_000))

      expect(onEnd).toHaveBeenCalledTimes(1)
      expect(onEnd).toHaveBeenCalledWith({ points: 1, summary: 'unscrambled 1 of 2', detail: 'The last one was BLUE JAY.' })
    })
  })
})
