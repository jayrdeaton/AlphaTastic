import { render } from '@testing-library/react-native'

import { puzzleStatsSections } from '@/components/PuzzleStats'
import { puzzleStatsActions } from '@/redux/puzzleStatsSlice'
import { store } from '@/redux/store'
import { Providers } from '@/testUtils/Providers'

const renderSections = (game: 'wordsearch' | 'jumble', profileId: string | null = null) => {
  const Sections = puzzleStatsSections(game)
  return render(
    <Providers>
      <Sections profileId={profileId} />
    </Providers>
  )
}
describe("a puzzle game's stats", () => {
  beforeEach(() => store.dispatch(puzzleStatsActions.reset()))

  it('shows dashes, not zeros, for a time or a best with nothing played', async () => {
    const screen = await renderSections('jumble')

    expect(screen.getByText('Puzzles Solved')).toBeTruthy()
    expect(screen.getAllByText('-')).toHaveLength(3)
  })

  it("shows Everyone's record, or one profile's", async () => {
    store.dispatch(puzzleStatsActions.recordSolve({ game: 'jumble', profileId: 'profile-a', timeMs: 65_000, hints: 2 }))
    store.dispatch(puzzleStatsActions.recordSolve({ game: 'jumble', profileId: null, timeMs: 125_000, hints: 0 }))
    store.dispatch(puzzleStatsActions.recordTurn({ game: 'jumble', profileId: 'profile-a', points: 4 }))

    const everyone = await renderSections('jumble')
    // Two solved, with two hints between them.
    expect(everyone.getAllByText('2')).toHaveLength(2)
    expect(everyone.getByText('1:05')).toBeTruthy()
    expect(everyone.getByText('1:35')).toBeTruthy()
    await everyone.unmount()

    const alice = await renderSections('jumble', 'profile-a')
    expect(alice.getAllByText('1:05')).toHaveLength(2)
    expect(alice.getAllByText('4')).toHaveLength(2)
  })

  it('counts hints, except in Word Search, which has none', async () => {
    const jumble = await renderSections('jumble')
    expect(jumble.getByText('Hints Used')).toBeTruthy()
    await jumble.unmount()

    const wordSearch = await renderSections('wordsearch')
    expect(wordSearch.queryByText('Hints Used')).toBeNull()
    expect(wordSearch.getByText('Turns Played')).toBeTruthy()
  })
})
