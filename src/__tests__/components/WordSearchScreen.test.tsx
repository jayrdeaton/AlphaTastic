import { act, fireEvent, render } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { Portal } from 'react-native-paper'
import { withDelay } from 'react-native-reanimated'

import type { PuzzleTurnProps } from '@/components/PuzzlePnpRound'
import { WordSearchScreen } from '@/components/WordSearchScreen'
import { INFO_ROW_SWEEP_DELAY_MS, KEYBOARD_SWEEP_DELAY_MS, PIPS_SWEEP_DELAY_MS } from '@/modes/shared/sceneReveal'
import { activePlayerActions } from '@/redux/activePlayerSlice'
import { playerSettingsActions } from '@/redux/playerSettingsSlice'
import { puzzleStatsActions } from '@/redux/puzzleStatsSlice'
import { roundActions } from '@/redux/roundSlice'
import { store } from '@/redux/store'
import { fakeAppState } from '@/testUtils/appState'
import { Providers } from '@/testUtils/Providers'
import { safeBack } from '@/utils/navigation'
import { GUEST_PLAYER_KEY } from '@/utils/players'
import { type GridCell, wordCells, type WordSearchBoard } from '@/utils/wordSearch'

const mockHaptics = { correctGuess: jest.fn(), win: jest.fn() }
const mockSounds = { playCorrect: jest.fn(), playWin: jest.fn() }
jest.mock('@/hooks/useGameHaptics', () => ({ useGameHaptics: () => mockHaptics }))
jest.mock('@/hooks/useSoundEffects', () => ({ useSoundEffects: () => mockSounds }))
jest.mock('@/utils/navigation', () => ({ ...jest.requireActual('@/utils/navigation'), safeBack: jest.fn() }))
// Hint picks its word and its letter at random; here always the first word left in the list and its
// second letter, so each test knows where it lands.
jest.mock('@/utils/wordSearch', () => {
  const actual = jest.requireActual('@/utils/wordSearch')
  return { ...actual, pickLetterToReveal: jest.fn((words, foundIds, revealed) => actual.pickLetterToReveal(words, foundIds, revealed, () => 0)) }
})
jest.mock('@/effects/registry', () => {
  const { createElement } = jest.requireActual('react')
  const { Text } = jest.requireActual('react-native')
  return { DEFAULT_CELEBRATION: { Component: () => createElement(Text, { testID: 'fireworks' }) } }
})

// The drag has its own suite (WordSearchGrid). Here a test reaches the screen's handler directly, with
// the board the screen drew.
let mockGrid: { board: WordSearchBoard; cellSize: number; rings?: GridCell[]; disabled: boolean; entrance?: boolean; onSelect: (start: GridCell, end: GridCell) => void }
jest.mock('@/components/WordSearchGrid', () => ({
  WordSearchGrid: (props: typeof mockGrid) => {
    mockGrid = props
    return null
  }
}))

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

const renderScreen = (props: { turn?: PuzzleTurnProps } = {}) =>
  render(
    <Providers>
      <Portal.Host>
        <WordSearchScreen {...props} />
      </Portal.Host>
    </Providers>
  )

const findWord = async (index: number) => {
  const { start, end } = mockGrid.board.words[index]
  await act(async () => mockGrid.onSelect(start, end))
}
const findAll = async () => {
  for (let i = 0; i < mockGrid.board.words.length; i++) await findWord(i)
}
// The top pill's Hint, and the letter it circles on a word (its second, as the mock above picks).
const pressHint = (screen: { getByRole: (role: 'button', options: { name: string }) => unknown }) => fireEvent.press(screen.getByRole('button', { name: 'Hint' }) as Parameters<typeof fireEvent.press>[0])
const circled = (word: WordSearchBoard['words'][number]) => wordCells(word)[1]

describe('WordSearchScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    store.dispatch(activePlayerActions.setActivePlayer(null))
    store.dispatch(playerSettingsActions.reset())
    store.dispatch(puzzleStatsActions.reset())
    store.dispatch(roundActions.reset())
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  // Saved as it's played (Jay, 2026-12-03: a puzzle started and left is picked back up, as in Hangman).
  describe('the saved puzzle', () => {
    const waiting = () => store.getState().round.puzzleBoards.wordsearch?.[GUEST_PLAYER_KEY]

    it('picks a grid left part way back up, its words found, its letters circled and its time', async () => {
      jest.useFakeTimers()
      const first = await renderScreen()
      const board = mockGrid.board
      await act(async () => jest.advanceTimersByTime(5_000))
      await findWord(0)
      await pressHint(first)
      await first.unmount()
      expect(waiting()).toMatchObject({ elapsedMs: 5_000, hints: 1, progress: { found: [expect.objectContaining({ id: board.words[0].id })], revealed: [{ id: board.words[1].id, at: 1 }] } })

      const again = await renderScreen()
      expect(mockGrid.board).toEqual(board)
      expect(again.getByTestId('word-search-progress')).toHaveTextContent(`1 of ${board.words.length} found`)
      expect(mockGrid.rings).toEqual([circled(board.words[1])])
      await act(async () => jest.advanceTimersByTime(3_000))
      for (let index = 1; index < board.words.length; index += 1) await findWord(index)

      expect(store.getState().puzzleStats.device.wordsearch).toMatchObject({ solved: 1, bestTimeMs: 8_000, hints: 1 })
      expect(waiting()).toBeUndefined()
    })

    // An app closed from the background never unmounts the board, so its time is saved as it goes there.
    it('saves the time as the app goes to the background', async () => {
      const setAppState = fakeAppState()
      jest.useFakeTimers()
      await renderScreen()
      await act(async () => jest.advanceTimersByTime(4_000))

      await setAppState('background')

      expect(waiting()?.elapsedMs).toBe(4_000)
      await setAppState('active')
    })

    it('keeps a grid with a word found whatever the settings since, and draws an untouched one again', async () => {
      const untouched = await renderScreen()
      const fresh = mockGrid.board
      await untouched.unmount()
      store.dispatch(playerSettingsActions.setPuzzleOption({ playerKey: GUEST_PLAYER_KEY, game: 'wordsearch', key: 'grid', value: 'large' }))
      const redrawn = await renderScreen()
      expect(mockGrid.board).not.toEqual(fresh)
      expect(mockGrid.board.size).toBe(14)

      await findWord(0)
      const started = mockGrid.board
      await redrawn.unmount()
      store.dispatch(playerSettingsActions.setPuzzleOption({ playerKey: GUEST_PLAYER_KEY, game: 'wordsearch', key: 'grid', value: 'small' }))
      await renderScreen()
      expect(mockGrid.board).toEqual(started)
    })

    it("is each player's own", async () => {
      const guest = await renderScreen()
      await findWord(0)
      const guestBoard = mockGrid.board
      await guest.unmount()

      store.dispatch(activePlayerActions.setActivePlayer(null, 'p2'))
      const seatTwo = await renderScreen()
      expect(mockGrid.board).not.toEqual(guestBoard)
      await seatTwo.unmount()

      store.dispatch(activePlayerActions.setActivePlayer(null))
      await renderScreen()
      expect(mockGrid.board).toEqual(guestBoard)
    })

    it("neither saves a Pass & Play turn's grid nor picks up the player's own", async () => {
      const solo = await renderScreen()
      await findWord(0)
      await solo.unmount()
      const saved = waiting()

      await renderScreen({ turn: { onEnd: jest.fn(), onUnavailable: jest.fn() } })
      expect(mockGrid.board).not.toEqual(saved?.progress.board)
      await findWord(0)
      expect(waiting()).toBe(saved)
    })
  })

  // The grid's theme, its pack, is at the top on the left, and Hint is the lightbulb by the cog (Jay,
  // 2026-12-16).
  it('shows its words, none found, with its pack and Hint at the top', async () => {
    const { getByRole, getByTestId } = await renderScreen()

    expect(getByTestId('puzzle-theme')).toHaveTextContent(mockGrid.board.packLabel)
    expect(getByRole('button', { name: 'Hint' })).toBeTruthy()
    expect(getByTestId('word-search-progress')).toHaveTextContent(`0 of ${mockGrid.board.words.length} found`)
    for (const word of mockGrid.board.words) expect(getByTestId(`word-search-word-${word.id}`)).toHaveTextContent(word.answer)
    expect(mockGrid.rings).toEqual([])
  })

  // Hint circles a letter inside a word not found or circled yet (picked at random, here the first left in
  // the list and its second letter), never where the word starts.
  // The list never says which word it is (Jay, 2026-12-16: the letter "AND what it is a part of seems
  // like way too much help").
  it('circles a letter inside a word not found on each Hint, without saying which word', async () => {
    const screen = await renderScreen()
    const [first, second, third] = mockGrid.board.words

    await pressHint(screen)
    expect(mockGrid.rings).toEqual([circled(first)])
    expect(mockGrid.rings).not.toContainEqual(first.start)
    expect(screen.getByLabelText(first.answer)).toBeTruthy()
    expect(StyleSheet.flatten(screen.getByTestId(`word-search-word-${first.id}`).props.style)).toEqual(StyleSheet.flatten(screen.getByTestId(`word-search-word-${second.id}`).props.style))

    await findWord(1)
    await pressHint(screen)
    expect(mockGrid.rings).toEqual([circled(first), circled(third)])
    expect(screen.getByLabelText(`${second.answer}, found`)).toBeTruthy()

    await findWord(0)
    expect(mockGrid.rings).toEqual([circled(third)])
    expect(screen.getByLabelText(`${first.answer}, found`)).toBeTruthy()
  })

  it('turns Hint off once every word left is circled', async () => {
    store.dispatch(playerSettingsActions.setPuzzleOption({ playerKey: GUEST_PLAYER_KEY, game: 'wordsearch', key: 'grid', value: 'small' }))
    const screen = await renderScreen()

    for (let press = 0; press < 8; press += 1) await pressHint(screen)

    expect(mockGrid.rings).toHaveLength(8)
    expect(screen.getByRole('button', { name: 'Hint' })).toBeDisabled()
  })

  it('counts each Hint on the solved card and in the stats', async () => {
    const screen = await renderScreen()
    const { getByText } = screen
    jest.useFakeTimers()
    await pressHint(screen)
    await pressHint(screen)

    await findAll()
    await act(async () => jest.advanceTimersByTime(2000))

    expect(getByText(new RegExp(`You found all ${mockGrid.board.words.length} with 2 hints in`))).toBeTruthy()
    expect(store.getState().puzzleStats.device.wordsearch).toMatchObject({ solved: 1, hints: 2 })
  })

  // Hangman's opening sweep, bottom to top (Jay, 2026-12-16): the word list from its last row up, the
  // count, the grid (which wipes its own rows, see WordSearchGrid's tests), then the header; and again
  // for the next puzzle.
  it('comes in with the sweep, and again with the next grid', async () => {
    jest.mocked(withDelay).mockClear()
    const screen = await renderScreen()

    expect(mockGrid.entrance).toBe(true)
    expect(sweepDelays()).toEqual(expect.arrayContaining([KEYBOARD_SWEEP_DELAY_MS, PIPS_SWEEP_DELAY_MS, INFO_ROW_SWEEP_DELAY_MS]))

    jest.useFakeTimers()
    await findAll()
    await act(async () => jest.advanceTimersByTime(2000))
    jest.mocked(withDelay).mockClear()
    await fireEvent.press(screen.getByText('Next Puzzle'))

    expect(sweepDelays()).toEqual(expect.arrayContaining([KEYBOARD_SWEEP_DELAY_MS, PIPS_SWEEP_DELAY_MS, INFO_ROW_SWEEP_DELAY_MS]))
  })

  it('starts the next grid with nothing circled', async () => {
    const screen = await renderScreen()
    const { getByText } = screen
    jest.useFakeTimers()
    await pressHint(screen)
    const first = mockGrid.board

    await findAll()
    await act(async () => jest.advanceTimersByTime(2000))
    await fireEvent.press(getByText('Next Puzzle'))

    expect(mockGrid.board).not.toBe(first)
    expect(mockGrid.rings).toEqual([])
    expect(screen.getByRole('button', { name: 'Hint' })).toBeEnabled()
  })

  it("builds the grid from the active player's settings", async () => {
    store.dispatch(playerSettingsActions.setPuzzleOption({ playerKey: GUEST_PLAYER_KEY, game: 'wordsearch', key: 'grid', value: 'small' }))

    await renderScreen()

    expect(mockGrid.board.size).toBe(10)
    expect(mockGrid.board.words).toHaveLength(8)
  })

  it("draws only from the active player's packs", async () => {
    store.dispatch(playerSettingsActions.setPackKeys({ playerKey: GUEST_PLAYER_KEY, packKeys: ['geographyUSStates'] }))

    await renderScreen()

    expect(mockGrid.board.packKey).toBe('geographyUSStates')
  })

  it('crosses off a word when it is found', async () => {
    const { getByTestId, getByLabelText } = await renderScreen()
    const word = mockGrid.board.words[0]

    await findWord(0)

    expect(getByTestId('word-search-progress')).toHaveTextContent(`1 of ${mockGrid.board.words.length} found`)
    expect(getByLabelText(`${word.answer}, found`)).toBeTruthy()
    expect(mockHaptics.correctGuess).toHaveBeenCalledTimes(1)
    expect(mockSounds.playCorrect).toHaveBeenCalledTimes(1)
  })

  it('does nothing for letters that spell no word, or a word found already', async () => {
    const { getByTestId } = await renderScreen()
    const { start, end } = mockGrid.board.words[0]
    await findWord(0)

    await act(async () => mockGrid.onSelect(start, end))
    await act(async () => mockGrid.onSelect({ row: 0, col: 0 }, { row: 0, col: 0 }))

    expect(getByTestId('word-search-progress')).toHaveTextContent(`1 of ${mockGrid.board.words.length} found`)
    expect(mockHaptics.correctGuess).toHaveBeenCalledTimes(1)
  })

  it('celebrates the last word, then offers the next puzzle', async () => {
    const { getByTestId, getByText, queryByText, queryByTestId } = await renderScreen()
    const first = mockGrid.board
    jest.useFakeTimers()

    await findAll()

    expect(mockHaptics.win).toHaveBeenCalledTimes(1)
    expect(mockSounds.playWin).toHaveBeenCalledTimes(1)
    expect(mockGrid.disabled).toBe(true)
    expect(getByTestId('fireworks')).toBeTruthy()
    expect(queryByText('Puzzle Solved!')).toBeNull()

    await act(async () => jest.advanceTimersByTime(2000))
    expect(getByText('Puzzle Solved!')).toBeTruthy()
    expect(queryByTestId('fireworks')).toBeTruthy()

    await fireEvent.press(getByText('Next Puzzle'))
    expect(queryByText('Puzzle Solved!')).toBeNull()
    expect(queryByTestId('fireworks')).toBeNull()
    expect(mockGrid.board).not.toBe(first)
    expect(mockGrid.disabled).toBe(false)
    expect(getByTestId('word-search-progress')).toHaveTextContent(`0 of ${mockGrid.board.words.length} found`)
  })

  // Hangman's corners (Jay, 2026-11-19): Back to the setup screen, whose Ready deals a new grid, and the
  // Settings cog, where a New puzzle button used to be.
  it('leaves from Back and opens Settings from the cog, with no New puzzle button', async () => {
    const { getAllByLabelText, getByLabelText, queryByLabelText, queryByTestId } = await renderScreen()
    expect(queryByLabelText('New puzzle')).toBeNull()

    await fireEvent.press(getByLabelText('Settings'))
    expect(queryByTestId('dialog')).toBeTruthy()

    // The board's, under the page's own
    await fireEvent.press(getAllByLabelText('Back')[0]!)
    expect(safeBack).toHaveBeenCalledTimes(1)
  })

  it('sends a player with no usable pack to choose some', async () => {
    store.dispatch(playerSettingsActions.setPackKeys({ playerKey: GUEST_PLAYER_KEY, packKeys: [] }))
    const { getByText } = await renderScreen()

    await fireEvent.press(getByText('Choose Packs'))

    expect(safeBack).toHaveBeenCalledTimes(1)
  })

  // The puzzle games' stats (Jay, 2026-11-29): a puzzle solved alone, for whoever is playing.
  it("adds a grid found alone to the player's stats", async () => {
    await renderScreen()
    for (let index = 0; index < mockGrid.board.words.length; index += 1) await findWord(index)

    expect(store.getState().puzzleStats.device.wordsearch).toMatchObject({ solved: 1, hints: 0, turns: 0 })
    expect(store.getState().puzzleStats.device.wordsearch?.bestTimeMs).toEqual(expect.any(Number))
  })

  // The turn itself is counted by PuzzlePnpRound (PuzzlePnpRound.test.tsx).
  it('adds nothing to the solo stats for a grid found in a Pass & Play turn', async () => {
    const onEnd = jest.fn()
    await renderScreen({ turn: { onEnd, onUnavailable: jest.fn() } })
    for (let index = 0; index < mockGrid.board.words.length; index += 1) await findWord(index)

    expect(onEnd).toHaveBeenCalledTimes(1)
    expect(store.getState().puzzleStats.device).toEqual({})
  })

  // Only time with the board in front of the player counts: not the app in the background, nor Settings.
  it('times a solve without the time spent in the background or in Settings', async () => {
    const setAppState = fakeAppState()
    jest.useFakeTimers()
    const screen = await renderScreen()

    await act(async () => jest.advanceTimersByTime(5_000))
    await setAppState('background')
    // Suspended: time passes and no timer runs.
    jest.setSystemTime(Date.now() + 600_000)
    await setAppState('active')
    await fireEvent.press(screen.getByLabelText('Settings'))
    await act(async () => jest.advanceTimersByTime(60_000))
    await fireEvent.press(screen.getAllByLabelText('Back').at(-1)!)
    await act(async () => jest.advanceTimersByTime(5_000))
    for (let index = 0; index < mockGrid.board.words.length; index += 1) await findWord(index)

    expect(store.getState().puzzleStats.device.wordsearch?.bestTimeMs).toBe(10_000)
  })

  // Pass & Play (Jay, 2026-11-29): a race against the turn player's timer, a point per word found.
  describe('a Pass & Play turn', () => {
    it('scores the words found when time runs out, once, and stops the grid', async () => {
      const onEnd = jest.fn()
      store.dispatch(playerSettingsActions.setPuzzleOption({ playerKey: GUEST_PLAYER_KEY, game: 'wordsearch', key: 'timer', value: '30' }))
      jest.useFakeTimers()
      const screen = await renderScreen({ turn: { onEnd, onUnavailable: jest.fn() } })
      expect(screen.getByTestId('puzzle-turn-clock')).toHaveTextContent('0:30')
      // Circling letter after letter would win the race.
      expect(screen.queryByRole('button', { name: 'Hint' })).toBeNull()

      await findWord(0)
      await act(async () => jest.advanceTimersByTime(30_000))
      await act(async () => jest.advanceTimersByTime(30_000))

      expect(onEnd).toHaveBeenCalledTimes(1)
      expect(onEnd).toHaveBeenCalledWith({ points: 1, summary: `found 1 of ${mockGrid.board.words.length} words` })
      expect(mockGrid.disabled).toBe(true)
    })

    it('ends early once every word is found, without the solo card', async () => {
      const onEnd = jest.fn()
      const screen = await renderScreen({ turn: { onEnd, onUnavailable: jest.fn() } })

      for (let index = 0; index < mockGrid.board.words.length; index += 1) await findWord(index)

      expect(onEnd).toHaveBeenCalledTimes(1)
      expect(onEnd).toHaveBeenCalledWith({ points: mockGrid.board.words.length, summary: expect.stringMatching(/^found all \d+ words with \d:\d\d to spare$/) })
      expect(screen.queryByText('Puzzle Solved!')).toBeNull()
    })

    it("doesn't lose time while the app is in the background, however long", async () => {
      const setAppState = fakeAppState()
      const onEnd = jest.fn()
      jest.useFakeTimers()
      const screen = await renderScreen({ turn: { onEnd, onUnavailable: jest.fn() } })

      await act(async () => jest.advanceTimersByTime(5_000))
      await setAppState('background')
      jest.setSystemTime(Date.now() + 600_000)
      await setAppState('active')
      await act(async () => jest.advanceTimersByTime(250))
      expect(onEnd).not.toHaveBeenCalled()
      expect(screen.getByTestId('puzzle-turn-clock')).toHaveTextContent('0:40')

      await act(async () => jest.advanceTimersByTime(40_000))
      expect(onEnd).toHaveBeenCalledTimes(1)
    })

    it('says so when the packs can make no grid, rather than starting a turn that could never end', async () => {
      const onUnavailable = jest.fn()
      store.dispatch(playerSettingsActions.setPackKeys({ playerKey: GUEST_PLAYER_KEY, packKeys: [] }))
      const screen = await renderScreen({ turn: { onEnd: jest.fn(), onUnavailable } })

      expect(screen.getByText(/None of your selected packs/)).toBeTruthy()
      expect(onUnavailable).toHaveBeenCalled()
    })

    it("doesn't lose time while the Settings sheet is open", async () => {
      const onEnd = jest.fn()
      jest.useFakeTimers()
      const screen = await renderScreen({ turn: { onEnd, onUnavailable: jest.fn() } })

      await fireEvent.press(screen.getByLabelText('Settings'))
      await act(async () => jest.advanceTimersByTime(60_000))
      expect(onEnd).not.toHaveBeenCalled()
      expect(screen.getByTestId('puzzle-turn-clock')).toHaveTextContent('0:45')
    })
  })
})
