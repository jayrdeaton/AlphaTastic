import { act, fireEvent, render } from '@testing-library/react-native'
import { Portal } from 'react-native-paper'

import type { PuzzleTurnProps } from '@/components/PuzzlePnpRound'
import { WordSearchScreen } from '@/components/WordSearchScreen'
import { activePlayerActions } from '@/redux/activePlayerSlice'
import { playerSettingsActions } from '@/redux/playerSettingsSlice'
import { puzzleStatsActions } from '@/redux/puzzleStatsSlice'
import { roundActions } from '@/redux/roundSlice'
import { store } from '@/redux/store'
import { fakeAppState } from '@/testUtils/appState'
import { Providers } from '@/testUtils/Providers'
import { safeBack } from '@/utils/navigation'
import { GUEST_PLAYER_KEY } from '@/utils/players'
import type { GridCell, WordSearchBoard } from '@/utils/wordSearch'

const mockHaptics = { correctGuess: jest.fn(), win: jest.fn() }
const mockSounds = { playCorrect: jest.fn(), playWin: jest.fn() }
jest.mock('@/hooks/useGameHaptics', () => ({ useGameHaptics: () => mockHaptics }))
jest.mock('@/hooks/useSoundEffects', () => ({ useSoundEffects: () => mockSounds }))
jest.mock('@/utils/navigation', () => ({ ...jest.requireActual('@/utils/navigation'), safeBack: jest.fn() }))
// Reveal Letter picks its word at random; here always the first left in the list, so each test knows which.
jest.mock('@/utils/wordSearch', () => {
  const actual = jest.requireActual('@/utils/wordSearch')
  return { ...actual, pickWordToReveal: jest.fn((words, foundIds, revealed) => actual.pickWordToReveal(words, foundIds, revealed, () => 0)) }
})
jest.mock('@/effects/registry', () => {
  const { createElement } = jest.requireActual('react')
  const { Text } = jest.requireActual('react-native')
  return { DEFAULT_CELEBRATION: { Component: () => createElement(Text, { testID: 'fireworks' }) } }
})

// The drag has its own suite (WordSearchGrid). Here a test reaches the screen's handler directly, with
// the board the screen drew.
let mockGrid: { board: WordSearchBoard; cellSize: number; rings?: GridCell[]; disabled: boolean; onSelect: (start: GridCell, end: GridCell) => void }
jest.mock('@/components/WordSearchGrid', () => ({
  WordSearchGrid: (props: typeof mockGrid) => {
    mockGrid = props
    return null
  }
}))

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
      await fireEvent.press(first.getByText('Reveal Letter'))
      await first.unmount()
      expect(waiting()).toMatchObject({ elapsedMs: 5_000, hints: 1, progress: { found: [expect.objectContaining({ id: board.words[0].id })], revealed: [board.words[1].id] } })

      const again = await renderScreen()
      expect(mockGrid.board).toEqual(board)
      expect(again.getByTestId('word-search-progress')).toHaveTextContent(`1 of ${board.words.length} found`)
      expect(mockGrid.rings).toEqual([board.words[1].start])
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

  // The grid's theme is open at the top: the word list gives it away anyway (Jay, 2026-12-16).
  it('shows its words, none found, with its pack open at the top and no Hint to press', async () => {
    const { getByText, getByTestId, queryByLabelText } = await renderScreen()

    expect(getByText(mockGrid.board.packLabel)).toBeTruthy()
    expect(queryByLabelText('Show hint')).toBeNull()
    expect(getByTestId('word-search-progress')).toHaveTextContent(`0 of ${mockGrid.board.words.length} found`)
    for (const word of mockGrid.board.words) expect(getByTestId(`word-search-word-${word.id}`)).toHaveTextContent(word.answer)
    expect(mockGrid.rings).toEqual([])
  })

  // Its hint is Reveal Letter: the first letter of a word not found or circled yet (picked at random,
  // here the first left in the list), circled.
  it('circles the first letter of a word not found on each Reveal Letter, and names its place', async () => {
    const { getByText, getByLabelText } = await renderScreen()
    const [first, second, third] = mockGrid.board.words

    await fireEvent.press(getByText('Reveal Letter'))
    expect(mockGrid.rings).toEqual([first.start])
    expect(getByLabelText(`${first.answer}, starts at row ${first.start.row + 1}, column ${first.start.col + 1}`)).toBeTruthy()

    await findWord(1)
    await fireEvent.press(getByText('Reveal Letter'))
    expect(mockGrid.rings).toEqual([first.start, third.start])
    expect(getByLabelText(`${second.answer}, found`)).toBeTruthy()

    await findWord(0)
    expect(mockGrid.rings).toEqual([third.start])
    expect(getByLabelText(`${first.answer}, found`)).toBeTruthy()
  })

  it('turns Reveal Letter off once every word left is circled', async () => {
    store.dispatch(playerSettingsActions.setPuzzleOption({ playerKey: GUEST_PLAYER_KEY, game: 'wordsearch', key: 'grid', value: 'small' }))
    const { getByRole } = await renderScreen()

    for (let press = 0; press < 8; press += 1) await fireEvent.press(getByRole('button', { name: 'Reveal Letter' }))

    expect(mockGrid.rings).toHaveLength(8)
    expect(getByRole('button', { name: 'Reveal Letter' })).toBeDisabled()
  })

  it('counts each Reveal Letter on the solved card and in the stats', async () => {
    const { getByText } = await renderScreen()
    jest.useFakeTimers()
    await fireEvent.press(getByText('Reveal Letter'))
    await fireEvent.press(getByText('Reveal Letter'))

    await findAll()
    await act(async () => jest.advanceTimersByTime(2000))

    expect(getByText(new RegExp(`You found all ${mockGrid.board.words.length} with 2 hints in`))).toBeTruthy()
    expect(store.getState().puzzleStats.device.wordsearch).toMatchObject({ solved: 1, hints: 2 })
  })

  it('starts the next grid with nothing circled', async () => {
    const { getByText } = await renderScreen()
    jest.useFakeTimers()
    await fireEvent.press(getByText('Reveal Letter'))
    const first = mockGrid.board

    await findAll()
    await act(async () => jest.advanceTimersByTime(2000))
    await fireEvent.press(getByText('Next Puzzle'))

    expect(mockGrid.board).not.toBe(first)
    expect(mockGrid.rings).toEqual([])
    expect(getByText('Reveal Letter')).toBeTruthy()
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
    const { getByLabelText, queryByLabelText, queryByTestId } = await renderScreen()
    expect(queryByLabelText('New puzzle')).toBeNull()

    await fireEvent.press(getByLabelText('Settings'))
    expect(queryByTestId('dialog')).toBeTruthy()

    await fireEvent.press(getByLabelText('Back'))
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
    await fireEvent.press(screen.getByText('Done'))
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
      expect(screen.queryByText('Reveal Letter')).toBeNull()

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
