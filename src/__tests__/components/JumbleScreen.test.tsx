import { act, fireEvent, render, within } from '@testing-library/react-native'
import { Portal } from 'react-native-paper'
import { withDelay } from 'react-native-reanimated'

import { JumbleScreen } from '@/components/JumbleScreen'
import type { PuzzleTurnProps } from '@/components/PuzzlePnpRound'
import { INFO_ROW_SWEEP_DELAY_MS, KEYBOARD_SWEEP_DELAY_MS, PIECE_STAGGER_MS, SCENE_START_DELAY_MS, WORD_SWEEP_DELAY_MS } from '@/modes/shared/sceneReveal'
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
// Hint picks its place at random; here always the first open one, so each test knows where it lands.
jest.mock('@/utils/jumble', () => {
  const actual = jest.requireActual('@/utils/jumble')
  return { ...actual, drawJumbleRound: jest.fn(), revealJumbleLetter: jest.fn((puzzle, slots) => actual.revealJumbleLetter(puzzle, slots, () => 0)) }
})

// Every answer has a clue unless `clue` is false, in which case Hint goes straight to its letters.
const puzzle = (answer: string, clue = true): JumblePuzzle => {
  const letters = answer.replace(/ /g, '')
  return { id: answer, answer, ...(clue ? { hint: `About ${answer}` } : {}), difficultyTier: 'easy', words: answer.split(' '), letters, tiles: [...letters].map((letter, id) => ({ id, letter })) }
}
const ROUND: JumbleRound = { packKey: 'test', packLabel: 'Test Pack', puzzles: ['CAT', 'DOG', 'OWL', 'HEN', 'RED FOX'].map((answer) => puzzle(answer)) }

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

    it('picks a round left part way back up: the answer it was on, its letters and hints', async () => {
      jest.mocked(drawJumbleRound).mockReturnValue({ ...ROUND, puzzles: ROUND.puzzles.slice(0, 2) })
      jest.useFakeTimers()
      const first = await renderScreen()
      // CAT, then the D of DOG, its clue and a revealed letter.
      await pressTiles(first, [0, 1, 2])
      await nextWord()
      await pressTiles(first, [0])
      await fireEvent.press(first.getByRole('button', { name: 'Hint' }))
      await fireEvent.press(first.getByRole('button', { name: 'Hint' }))
      await first.unmount()
      expect(waiting()?.progress).toMatchObject({ index: 1, slots: [0, 1, null], locked: [1], clueShown: true })

      jest.mocked(drawJumbleRound).mockClear()
      const again = await renderScreen()
      expect(drawJumbleRound).not.toHaveBeenCalled()
      expect(again.getByTestId('jumble-progress')).toHaveTextContent('Answer 2 of 2')
      expect(again.getByLabelText('Answer letter 1, D')).toBeTruthy()
      expect(again.getByLabelText('Answer letter 2, O')).toBeTruthy()
      expect(again.getByLabelText('Difficulty: Easy. About DOG')).toBeTruthy()

      // Two hints: the clue and the letter revealed.
      await pressTiles(again, [2])
      expect(store.getState().puzzleStats.device.jumble).toMatchObject({ solved: 1, hints: 2 })
      expect(waiting()).toBeUndefined()
    })

    // An answer just unscrambled is saved as the next, so a round picked back up never lands on it.
    it('saves an answer just unscrambled as the next one, untouched', async () => {
      jest.useFakeTimers()
      const screen = await renderScreen()
      await pressTiles(screen, [0, 1, 2])
      expect(waiting()).toMatchObject({ hints: 0, progress: { index: 1, slots: [null, null, null], locked: [], clueShown: false } })
      await screen.unmount()

      const again = await renderScreen()
      expect(again.getByTestId('jumble-progress')).toHaveTextContent('Answer 2 of 5')
      expect(again.getByLabelText('Difficulty: Easy')).toBeTruthy()
    })
  })

  // Hangman's header (Jay, 2026-12-16): the pack with the answer's difficulty under it, and Hint's
  // lightbulb by the cog, whose first press shows the answer's clue there, counted.
  it('draws from the active player’s packs and settings, with the pack at the top and the clue for the first Hint', async () => {
    store.dispatch(playerSettingsActions.setPuzzleOption({ playerKey: GUEST_PLAYER_KEY, game: 'jumble', key: 'length', value: 'long' }))
    store.dispatch(playerSettingsActions.setPackKeys({ playerKey: GUEST_PLAYER_KEY, packKeys: ['animals'] }))
    const screen = await renderScreen()

    expect(drawJumbleRound).toHaveBeenCalledWith(['animals'], { answers: '5', length: 'long', timer: '60' })
    expect(screen.getByTestId('jumble-progress')).toHaveTextContent('Answer 1 of 5')
    expect(screen.getByTestId('puzzle-theme')).toHaveTextContent('Test Pack')
    expect(screen.getByLabelText('Difficulty: Easy')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hint' }).props.accessibilityHint).toBe('Shows the clue')

    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    expect(screen.getByLabelText('Difficulty: Easy. About CAT')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hint' }).props.accessibilityHint).toBe('Puts one right letter in place')
    expect(screen.getByTestId('jumble-slot-0')).toHaveProp('accessibilityLabel', 'Answer letter 1, empty')
  })

  // Hangman's opening sweep, bottom to top (Jay, 2026-12-16): Clear and the tiles left to right, the
  // answer's blanks, the answer count, then the header. The answers after the first come up as they are.
  it('comes in with the sweep on its first answer, and shows the next as it is', async () => {
    jest.mocked(withDelay).mockClear()
    const screen = await renderScreen()

    expect(sweepDelays()).toEqual(expect.arrayContaining([KEYBOARD_SWEEP_DELAY_MS, KEYBOARD_SWEEP_DELAY_MS + PIECE_STAGGER_MS, WORD_SWEEP_DELAY_MS, WORD_SWEEP_DELAY_MS + PIECE_STAGGER_MS, SCENE_START_DELAY_MS, INFO_ROW_SWEEP_DELAY_MS]))

    jest.useFakeTimers()
    await pressTiles(screen, [0, 1, 2])
    jest.mocked(withDelay).mockClear()
    await nextWord()

    expect(screen.getByTestId('jumble-progress')).toHaveTextContent('Answer 2 of 5')
    expect(sweepDelays()).toEqual([])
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

  it('moves to the next answer after a solved one, its clue hidden until Hint shows it', async () => {
    const screen = await renderScreen()
    jest.useFakeTimers()

    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    await pressTiles(screen, [0, 1, 2])
    expect(mockHaptics.correctGuess).toHaveBeenCalledTimes(1)
    // The answer just solved keeps its clue until the next one comes up.
    expect(screen.getByLabelText('Difficulty: Easy. About CAT')).toBeTruthy()
    await nextWord()

    expect(screen.getByTestId('jumble-progress')).toHaveTextContent('Answer 2 of 5')
    expect(screen.getByLabelText('Difficulty: Easy')).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    expect(screen.getByLabelText('Difficulty: Easy. About DOG')).toBeTruthy()
  })

  // The theme holds the room the round's tallest clue needs from its first answer (PuzzleInfoRow's
  // reserveFor), so the board never moves as the next answer comes up.
  it("holds room for every answer's clue", async () => {
    const screen = await renderScreen()

    const room = within(screen.getByTestId('hint-room', { includeHiddenElements: true }))
    for (const puzzle of ROUND.puzzles) expect(room.getByText(`Easy · ${puzzle.hint}`, { includeHiddenElements: true })).toBeTruthy()
  })

  it('fixes a hinted letter so it stays through Clear', async () => {
    const screen = await renderScreen()

    // The clue, then the letter.
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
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

    // The clue, then a letter.
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    await pressTiles(screen, [1, 2, 3, 4, 5])
    expect(mockHaptics.win).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('fireworks')).toBeTruthy()

    await act(async () => jest.advanceTimersByTime(2000))
    expect(screen.getByText(/You unscrambled all 5 with 2 hints in/)).toBeTruthy()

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

    // The clue and a letter.
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))
    await pressTiles(screen, [1, 2, 3, 4, 5])

    expect(store.getState().puzzleStats.device.jumble).toMatchObject({ solved: 1, hints: 2 })
  })

  // A hint that places the last letter solves the round in the same press (caught in the web preview:
  // 57 on the solved card, 56 in Stats).
  it('counts the hint that finishes the round', async () => {
    // No clue, so every Hint is a letter.
    jest.mocked(drawJumbleRound).mockReturnValue({ ...ROUND, puzzles: [puzzle('RED FOX', false)] })
    const screen = await renderScreen()

    for (let press = 0; press < 6; press += 1) await fireEvent.press(screen.getByRole('button', { name: 'Hint' }))

    expect(store.getState().puzzleStats.device.jumble).toMatchObject({ solved: 1, hints: 6 })
  })

  // Pass & Play (Jay, 2026-11-29): a race against the turn player's timer, a point per answer.
  describe('a Pass & Play turn', () => {
    it('ends early once every answer is unscrambled, scoring them all, with no Hint and the clue shown from the start', async () => {
      const onEnd = jest.fn()
      jest.mocked(drawJumbleRound).mockReturnValue({ ...ROUND, puzzles: [puzzle('RED FOX')] })
      const screen = await renderScreen({ turn: { onEnd, onUnavailable: jest.fn() } })
      expect(screen.queryByRole('button', { name: 'Hint' })).toBeNull()
      expect(screen.getByLabelText('Difficulty: Easy. About RED FOX')).toBeTruthy()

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
