import { Provider } from '@rific/auto-paper'
import { FeedbackPressProvider } from '@rific/feedback-press'
import { type Profile, profilesActions } from '@tastic/profile'
import { act, fireEvent, render as rtlRender, waitFor } from '@testing-library/react-native'
import { type ReactElement, type ReactNode, useEffect } from 'react'
import { Pressable } from 'react-native'
import * as RNPaper from 'react-native-paper'
import { Provider as ReduxProvider } from 'react-redux'

import { HangmanAchievementList, HangmanStatsSections, statsReset } from '@/components/HangmanStats'
import { ACHIEVEMENT_CATALOG, VISIBLE_MODE_COUNT } from '@/constants/achievements'
import { type CatalogActions, CatalogProvider, useCatalogActions } from '@/hooks/useCatalog'
import { GameStatsProvider } from '@/hooks/useGameStats'
import { achievementsActions } from '@/redux/achievementsSlice'
import { puzzleStatsActions } from '@/redux/puzzleStatsSlice'
import { store } from '@/redux/store'
import type { StatsState, UnlockedAchievementsState } from '@/types/stats'
import { loadCustomPacksCache, saveCustomPack } from '@/utils/customPacks'
import { getPuzzleManifest, getPuzzlesForCategory } from '@/utils/puzzleCatalog'
import { createDefaultProfileStats, createDefaultStats } from '@/utils/statsValidation'
import { clearAllPuzzleUnlocks, clearPuzzleUnlocks, getDevicePuzzleUnlockMap, getPuzzleUnlockMap, type PuzzleUnlockMap } from '@/utils/unlocks'

// AsyncStorage is a no-op stub in tests, so the unlocked puzzles come from getDevicePuzzleUnlockMap
// (Everyone: every player's together) and getPuzzleUnlockMap (one profile's), the real ones,
// always empty, unless a test hands them a map. The reset's puzzle-unlock half is checked through
// clearAllPuzzleUnlocks.
jest.mock('@/utils/unlocks', () => {
  const actual = jest.requireActual('@/utils/unlocks')
  return { ...actual, getDevicePuzzleUnlockMap: jest.fn(actual.getDevicePuzzleUnlockMap), getPuzzleUnlockMap: jest.fn(actual.getPuzzleUnlockMap), clearAllPuzzleUnlocks: jest.fn().mockResolvedValue(undefined), clearPuzzleUnlocks: jest.fn().mockResolvedValue(undefined) }
})
const mockGetDeviceUnlockMap = jest.mocked(getDevicePuzzleUnlockMap)
const mockGetPuzzleUnlockMap = jest.mocked(getPuzzleUnlockMap)
const mockClearAllPuzzleUnlocks = jest.mocked(clearAllPuzzleUnlocks)
const mockClearPuzzleUnlocks = jest.mocked(clearPuzzleUnlocks)
const realGetDeviceUnlockMap: typeof getDevicePuzzleUnlockMap = jest.requireActual('@/utils/unlocks').getDevicePuzzleUnlockMap
const realGetPuzzleUnlockMap: typeof getPuzzleUnlockMap = jest.requireActual('@/utils/unlocks').getPuzzleUnlockMap

// What every other screen sharing the catalog counters can do while this one is open: a win, a
// backup import, a pack saved.
let catalog: CatalogActions | null = null
const CatalogProbe = () => {
  const actions = useCatalogActions()
  useEffect(() => {
    catalog = actions
  }, [actions])
  return null
}

// The app's nesting (see Providers.tsx): the stats store and GameStatsProvider (the screen reads one
// and resets through the other), the catalog counters it re-reads its packs and unlocks on, then
// FeedbackPressProvider outside auto-paper's Provider, whose Portal.Host the reset confirm renders
// into.
const Wrapper = ({ children }: { children: ReactNode }) => (
  <ReduxProvider store={store}>
    <GameStatsProvider>
      <CatalogProvider>
        <CatalogProbe />
        <FeedbackPressProvider paper={RNPaper}>
          <Provider statusBar={false} initialValue={{ appearance: 'light' }}>
            {children}
          </Provider>
        </FeedbackPressProvider>
      </CatalogProvider>
    </GameStatsProvider>
  </ReduxProvider>
)
const render = (ui: ReactElement) => rtlRender(ui, { wrapper: Wrapper })

// The packs the screen counts: the catalog's own manifest, as the loadout's rows read it.
const MANIFEST = getPuzzleManifest().filter((item) => item.count > 0)
const TOTAL = MANIFEST.reduce((sum, item) => sum + item.count, 0)
// What the shell's stats screen shows for the player its picker is on (null is Everyone), and its Reset.
const ResetButton = ({ profileId }: { profileId: string | null }) => {
  const reset = statsReset.useReset()
  return <Pressable testID='reset' onPress={() => reset(profileId)} />
}
const renderScreen = ({ profileId = null }: { profileId?: string | null } = {}) =>
  render(
    <>
      <HangmanStatsSections profileId={profileId} />
      <HangmanAchievementList profileId={profileId} />
      <ResetButton profileId={profileId} />
    </>
  )
const seedStats = (patch: Partial<StatsState>, unlocked: UnlockedAchievementsState = {}) => store.dispatch(achievementsActions.update({ stats: { ...createDefaultStats(), ...patch }, unlocked }))
// Every player's unlocked puzzles together, what Everyone counts.
const storeUnlocks = (map: PuzzleUnlockMap) => mockGetDeviceUnlockMap.mockResolvedValue(map)

type Screen = Awaited<ReturnType<typeof renderScreen>>
// A StatRow is its label then its value, side by side in one row.
const rowValue = (screen: Screen, label: string): unknown => (screen.getByText(label).parent!.children[1] as unknown as { props: { children: unknown } }).props.children
const n = (value: number) => value.toLocaleString('en-US')

describe('HangmanStats', () => {
  beforeEach(async () => {
    jest.clearAllMocks()
    mockGetDeviceUnlockMap.mockImplementation(realGetDeviceUnlockMap)
    mockGetPuzzleUnlockMap.mockImplementation(realGetPuzzleUnlockMap)
    store.dispatch(achievementsActions.reset())
    store.dispatch(profilesActions.setAll([]))
    // Back to the stub storage's empty custom-pack list, in case a test saved one.
    await loadCustomPacksCache()
    catalog = null
  })

  it('shows Progress, Solo, Pass & Play, Activity and every achievement', async () => {
    const screen = await renderScreen()

    for (const label of ['PROGRESS', 'SOLO', 'PASS & PLAY', 'ACTIVITY', 'ALL ACHIEVEMENTS']) expect(screen.getByText(label)).toBeTruthy()
    for (const achievement of ACHIEVEMENT_CATALOG) expect(screen.getAllByText(achievement.title).length).toBeGreaterThan(0)
  })

  it('shows every stat from the store', async () => {
    seedStats({
      solo: { played: 15, wins: 12, losses: 3, draws: 0 },
      soloStreak: { currentWinStreak: 2, bestWinStreak: 7 },
      flawlessWins: 4,
      noHintWins: 6,
      wonModeIds: ['classic', 'candle', 'flower'],
      lettersGuessed: 1500,
      lettersCorrect: 900,
      customPacksCreated: 2,
      pnp: { played: 5, wins: 4, losses: 1, draws: 0 },
      distinctDaysPlayed: 9,
      currentDayStreak: 3,
      bestDayStreak: 5
    })
    const screen = await renderScreen()
    const expected: [string, string][] = [
      ['Played', '15'],
      ['Won', '12'],
      ['Lost', '3'],
      ['Win Rate', '80%'],
      ['Current Streak', '2'],
      ['Best Streak', '7'],
      ['Flawless Wins', '4'],
      ['Wins Without a Hint', '6'],
      ['Modes Won', `3 / ${VISIBLE_MODE_COUNT}`],
      ['Letters Guessed', '1,500'],
      ['Letters Correct', '900'],
      ['Custom Packs Created', '2'],
      ['Rounds Played', '5'],
      ['Words Solved', '4'],
      ['Words Missed', '1'],
      ['Solve Rate', '80%'],
      ['Days Played', '9'],
      ['Day Streak', '3'],
      ['Best Day Streak', '5']
    ]

    expect(expected.map(([label]) => [label, rowValue(screen, label)])).toEqual(expected)
  })

  it('shows a "-" rate, not 0%, before anything is played', async () => {
    const screen = await renderScreen()

    expect(rowValue(screen, 'Win Rate')).toBe('-')
    expect(rowValue(screen, 'Solve Rate')).toBe('-')
  })

  it("counts puzzles unlocked and packs completed over the catalog and every player's unlocked puzzles, and achievements earned from the store", async () => {
    const [full, partial] = MANIFEST
    seedStats({}, { first_game_played: 1, first_ever_win: 2, retired_achievement: 3 })
    storeUnlocks({ [full.key]: getPuzzlesForCategory(full.key).map((puzzle) => puzzle.id), [partial.key]: ['some-puzzle'] })
    const screen = await renderScreen()

    // The unlock map loads a moment after mount.
    await waitFor(() => expect(rowValue(screen, 'Puzzles Unlocked')).toBe(`${n(full.count + 1)} / ${n(TOTAL)}`))
    expect(rowValue(screen, 'Packs Completed')).toBe(`1 / ${MANIFEST.length}`)
    // An id no longer in the catalog doesn't count.
    expect(rowValue(screen, 'Achievements Earned')).toBe(`2 / ${ACHIEVEMENT_CATALOG.length}`)
  })

  // The counters are app-wide (a .alphatastic backup opened from another app imports over whatever screen
  // is showing), so the rows follow them while this page is open.
  it('reads the unlock map again whenever the unlocks change elsewhere', async () => {
    const [pack] = MANIFEST
    const screen = await renderScreen()
    await waitFor(() => expect(mockGetDeviceUnlockMap).toHaveBeenCalledTimes(1))
    expect(rowValue(screen, 'Puzzles Unlocked')).toBe(`0 / ${n(TOTAL)}`)

    storeUnlocks({ [pack.key]: ['one', 'two'] })
    await act(async () => catalog!.refreshUnlocks())

    await waitFor(() => expect(rowValue(screen, 'Puzzles Unlocked')).toBe(`2 / ${n(TOTAL)}`))
    expect(mockGetDeviceUnlockMap).toHaveBeenCalledTimes(2)
  })

  it('counts a custom pack once the custom packs change, completed when every word in it is won', async () => {
    storeUnlocks({ 'custom:test': ['a', 'b', 'c'] })
    const screen = await renderScreen()
    await waitFor(() => expect(mockGetDeviceUnlockMap).toHaveBeenCalledTimes(1))
    // Its unlocks don't count while the pack itself isn't in the catalog.
    expect(rowValue(screen, 'Puzzles Unlocked')).toBe(`0 / ${n(TOTAL)}`)

    await act(async () => {
      await saveCustomPack({ key: 'custom:test', label: 'My Words', entries: [{ answer: 'CAT' }, { answer: 'DOG' }, { answer: 'BIRD' }] })
      catalog!.refreshCustomPacks()
    })

    await waitFor(() => expect(rowValue(screen, 'Packs Completed')).toBe(`1 / ${MANIFEST.length + 1}`))
    expect(rowValue(screen, 'Puzzles Unlocked')).toBe(`3 / ${n(TOTAL + 3)}`)
  })

  it('shows when an earned achievement was unlocked', async () => {
    seedStats({ flawlessWins: 1 }, { flawless_bronze: Date.now() })
    const screen = await renderScreen()

    expect(screen.getAllByText('Unlocked today')).toHaveLength(1)
  })

  it('names what each reset erases', () => {
    expect(statsReset.labels(null)).toEqual({ label: 'Reset All Stats', title: 'Reset Everything?', body: expect.stringContaining('every stat, achievement and unlocked puzzle') })
    expect(statsReset.labels('Alice')).toEqual({ label: "Reset Alice's Stats", title: 'Reset Alice?', body: expect.stringContaining('The totals under Everyone stay') })
  })

  it("clears every stat, achievement and every player's unlocked puzzles once the reset is confirmed, then has every screen re-read the unlocks", async () => {
    const [pack] = MANIFEST
    seedStats({ solo: { played: 2, wins: 2, losses: 0, draws: 0 } }, { first_ever_win: Date.now() })
    storeUnlocks({ [pack.key]: ['one', 'two'] })
    store.dispatch(puzzleStatsActions.recordSolve({ game: 'jumble', profileId: null, timeMs: 60_000, hints: 1 }))
    const screen = await renderScreen()
    await waitFor(() => expect(rowValue(screen, 'Puzzles Unlocked')).toBe(`2 / ${n(TOTAL)}`))

    // What the storage holds once clearAllPuzzleUnlocks has run.
    storeUnlocks({})
    await fireEvent.press(screen.getByTestId('reset'))

    // refreshUnlocks bumps unlockVersion, which is what re-reads the map here (and on every other
    // screen counting unlocks).
    await waitFor(() => expect(rowValue(screen, 'Puzzles Unlocked')).toBe(`0 / ${n(TOTAL)}`))
    expect(mockClearAllPuzzleUnlocks).toHaveBeenCalledTimes(1)
    expect(mockGetDeviceUnlockMap).toHaveBeenCalledTimes(2)
    // Only after the unlocks are cleared, or the re-read would find them still there.
    expect(mockClearAllPuzzleUnlocks.mock.invocationCallOrder[0]).toBeLessThan(mockGetDeviceUnlockMap.mock.invocationCallOrder[1])
    expect(store.getState().achievements).toEqual({ stats: createDefaultStats(), unlocked: {} })
    // The puzzle games' stats too: Reset All Stats is every game's.
    expect(store.getState().puzzleStats).toEqual({ device: {}, profiles: {} })
    expect(rowValue(screen, 'Won')).toBe('0')
  })

  describe("a profile's own numbers", () => {
    const PROFILE = 'profile-a'
    const ALICE: Profile = { id: PROFILE, name: 'Alice', color: '#2196f3', tag: 'A', createdAt: 1, updatedAt: 1 }
    const BOB: Profile = { id: 'profile-b', name: 'Bob', color: '#4caf50', tag: 'B', createdAt: 2, updatedAt: 2 }
    const record = (played: number, wins: number) => ({ played, wins, losses: played - wins, draws: 0 })
    beforeEach(() => {
      store.dispatch(profilesActions.setAll([ALICE, BOB]))
    })

    it("shows the profile's own numbers, with the device's left out", async () => {
      seedStats({ solo: record(10, 8), customPacksCreated: 3, profiles: { [PROFILE]: { ...createDefaultProfileStats(), solo: record(4, 1), customPacksCreated: 1 } } })
      const screen = await renderScreen({ profileId: PROFILE })

      expect(rowValue(screen, 'Played')).toBe('4')
      expect(rowValue(screen, 'Won')).toBe('1')
      expect(rowValue(screen, 'Win Rate')).toBe('25%')
      expect(rowValue(screen, 'Custom Packs Created')).toBe('1')
    })

    it("starts from nothing for a profile that hasn't finished a round", async () => {
      seedStats({ solo: record(10, 8) })
      const screen = await renderScreen({ profileId: PROFILE })

      expect(rowValue(screen, 'Played')).toBe('0')
      expect(rowValue(screen, 'Win Rate')).toBe('-')
    })

    it("counts the profile's own unlocked puzzles and achievements", async () => {
      const [full] = MANIFEST
      seedStats({ profiles: { [PROFILE]: createDefaultProfileStats() } }, { first_game_played: 1, first_ever_win: 2, [`${PROFILE}:first_game_played`]: 3 })
      storeUnlocks({ [full.key]: ['some-puzzle', 'another'] })
      mockGetPuzzleUnlockMap.mockResolvedValue({ [full.key]: getPuzzlesForCategory(full.key).map((puzzle) => puzzle.id) })
      const screen = await renderScreen({ profileId: PROFILE })

      await waitFor(() => expect(rowValue(screen, 'Packs Completed')).toBe(`1 / ${MANIFEST.length}`))
      expect(mockGetPuzzleUnlockMap).toHaveBeenCalledWith(PROFILE)
      expect(mockGetDeviceUnlockMap).not.toHaveBeenCalled()
      expect(rowValue(screen, 'Puzzles Unlocked')).toBe(`${n(full.count)} / ${n(TOTAL)}`)
      expect(rowValue(screen, 'Achievements Earned')).toBe(`1 / ${ACHIEVEMENT_CATALOG.length}`)
    })

    it("resets only the profile shown: their stats, achievements and unlocked puzzles, keeping the totals under Everyone and everyone else's", async () => {
      seedStats({ solo: record(10, 8), profiles: { [PROFILE]: { ...createDefaultProfileStats(), solo: record(4, 1) }, [BOB.id]: { ...createDefaultProfileStats(), solo: record(2, 2) } } }, { first_game_played: 1, [`${PROFILE}:first_game_played`]: 2, [`${BOB.id}:first_game_played`]: 3 })
      store.dispatch(puzzleStatsActions.reset())
      store.dispatch(puzzleStatsActions.recordTurn({ game: 'wordsearch', profileId: PROFILE, points: 5 }))
      store.dispatch(puzzleStatsActions.recordTurn({ game: 'wordsearch', profileId: BOB.id, points: 2 }))
      const screen = await renderScreen({ profileId: PROFILE })

      await fireEvent.press(screen.getByTestId('reset'))

      await waitFor(() => expect(mockClearPuzzleUnlocks).toHaveBeenCalledWith(PROFILE))
      expect(mockClearAllPuzzleUnlocks).not.toHaveBeenCalled()
      const { stats, unlocked } = store.getState().achievements
      expect(stats.profiles[PROFILE]).toBeUndefined()
      expect(stats.profiles[BOB.id]?.solo.played).toBe(2)
      expect(stats.solo.played).toBe(10)
      // Nothing of Alice's is left; the others' are kept (the package re-sweeps the catalog as it
      // removes her, so their seeded wins earn their badges too).
      expect(Object.keys(unlocked).filter((id) => id.startsWith(`${PROFILE}:`))).toEqual([])
      expect(unlocked).toMatchObject({ first_game_played: 1, [`${BOB.id}:first_game_played`]: 3 })
      // Their puzzle games' stats too, Everyone's totals and Bob's kept.
      expect(store.getState().puzzleStats.profiles[PROFILE]).toBeUndefined()
      expect(store.getState().puzzleStats.profiles[BOB.id]?.wordsearch?.points).toBe(2)
      expect(store.getState().puzzleStats.device.wordsearch?.points).toBe(7)
      expect(rowValue(screen, 'Played')).toBe('0')
    })
  })
})
