import { act, render, renderHook } from '@testing-library/react-native'
import type { Href } from 'expo-router'
import { Provider as PaperProvider } from 'react-native-paper'
import { Provider as ReduxProvider } from 'react-redux'

import { HowToPlay } from '@/components/HowToPlay'
import { CRYPTOGRAM_GAME_ID, HANGMAN_GAME_ID, JUMBLE_GAME_ID, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { LABEL_FONT, TITLE_FONT } from '@/constants/typography'
import { games, pack } from '@/games/pack'
import { activePlayerActions } from '@/redux/activePlayerSlice'
import { roundActions } from '@/redux/roundSlice'
import { store } from '@/redux/store'
import { DEFAULT_THEME, getLiveTheme, setLiveTheme } from '@/utils/liveTheme'
import { gameHref, loadoutHref, puzzleGameHref } from '@/utils/navigation'

const resumeHref = (id: string): Href | null | undefined => pack.resumeHref?.(id)

describe('the pack', () => {
  beforeEach(() => {
    store.dispatch(roundActions.reset())
    setLiveTheme(DEFAULT_THEME)
  })

  // How to Play (Jay, 2026-11-30): each game's own cards, over its board the first time it's started, with no
  // set for the whole pack, in the pack's own dialog. Each has its rules sheet too.
  it('teaches each game with its own How to Play cards and rules sheet, and nothing for the whole pack', () => {
    expect(pack.guide).toBeUndefined()
    const state = () => store.getState()
    const titles = games.map(({ guide }) => guide.getSteps(guide.selectInput(state()), { touch: true, mode: 'solo' }).map(({ title }) => title))
    expect(titles).toHaveLength(4)
    expect(new Set(titles.map(([first]) => first)).size).toBe(4)
    for (const game of games) {
      expect(game.guide.atStart).toBe(true)
      expect(game.Rules).toEqual(expect.any(Function))
    }
    expect(pack.HowToPlay).toBe(HowToPlay)
  })

  it("remembers each game's cards on their own", () => {
    const seen = () => games.map(({ guide }) => guide.selectVersionSeen(store.getState()))
    expect(seen()).toEqual([0, 0, 0, 0])

    const [, { guide }] = games
    store.dispatch(guide.markSeen(guide.version) as Parameters<typeof store.dispatch>[0])

    expect(seen()).toEqual([0, guide.version, 0, 0])
  })

  it('is AlphaTastic, with no player picker on Home', () => {
    expect(pack).toMatchObject({ name: 'AlphaTastic', wordmark: ['Alpha', 'Tastic'], colorCaption: 'AlphaTastic only', homePlayerPicker: false, edgeGuard: false })
  })

  it('solves its wordmark on Home, one word to a line', async () => {
    const { HeroTitle } = pack
    const screen = await render(
      <PaperProvider>
        <HeroTitle words={pack.wordmark} color='#000000' p1Color='#f44336' p2Color='#2196f3' active={false} />
      </PaperProvider>
    )

    expect(screen.getByLabelText('AlphaTastic')).toBeTruthy()
  })

  // Jay, 2026-11-19: the board's own letters, as a font, for titles alone.
  it("loads its title font and letters the shell's titles and labels with it", () => {
    expect(Object.keys(pack.fonts ?? {})).toEqual([TITLE_FONT, LABEL_FONT])
    expect(pack.titleStyle).toEqual({ fontFamily: TITLE_FONT, fontWeight: 'normal', textTransform: 'uppercase', letterSpacing: 1 })
    expect(pack.labelStyle).toEqual({ fontFamily: LABEL_FONT, fontWeight: 'normal', textTransform: 'uppercase', fontSize: 14, lineHeight: 20, letterSpacing: 0 })
    expect(pack.fontFamily).toBeUndefined()
  })

  // Jay, 2026-11-19: Stats opens on whoever is playing, a guest being Everyone.
  it('opens Stats on the active player', async () => {
    const useStatsPlayer = pack.useStatsPlayer!
    const { result } = await renderHook(() => useStatsPlayer(), { wrapper: ({ children }) => <ReduxProvider store={store}>{children}</ReduxProvider> })
    expect(result.current).toBeNull()

    await act(async () => {
      store.dispatch(activePlayerActions.setActivePlayer('profile-a'))
    })
    expect(result.current).toBe('profile-a')
    store.dispatch(activePlayerActions.setActivePlayer(null))
  })

  it('has a card for each game, each opening a setup page', () => {
    expect(games.map((game) => game.id)).toEqual([HANGMAN_GAME_ID, WORD_SEARCH_GAME_ID, JUMBLE_GAME_ID, CRYPTOGRAM_GAME_ID])
    for (const game of games) {
      expect(game.Preview).toEqual(expect.any(Function))
      expect(game.useLoadout).toEqual(expect.any(Function))
      expect(game.keepStatusBar).toBe(true)
    }
  })

  // Every game's board is saved as it's played (the puzzle games' since 2026-12-03), so a cold launch
  // comes back to whichever was open.
  it('comes back to any game after a cold launch', () => {
    expect(games.map((game) => Boolean(game.resumable))).toEqual([true, true, true, true])
  })

  it("goes back to a puzzle game's saved puzzle, or to its table when a turn was open", () => {
    expect(resumeHref(WORD_SEARCH_GAME_ID)).toEqual(puzzleGameHref(WORD_SEARCH_GAME_ID))
    store.dispatch(roundActions.setActiveMode('pnp'))
    expect(resumeHref(WORD_SEARCH_GAME_ID)).toEqual(puzzleGameHref(WORD_SEARCH_GAME_ID, 'pnp'))
  })

  it('goes back to the Hangman board left open, in the mode it was played from', () => {
    store.dispatch(roundActions.setActiveMode('solo', 'pnp'))

    expect(resumeHref(HANGMAN_GAME_ID)).toEqual(gameHref('solo', 'pnp'))
  })

  it("goes to Hangman's setup page with no board marked open", () => {
    expect(resumeHref(HANGMAN_GAME_ID)).toEqual(loadoutHref())
  })

  // Home would otherwise put its seat colors on screen over the active player's.
  it("answers the shell's seat theme with the colors on screen", () => {
    setLiveTheme({ color: '#123456', harmony: 'triadic' })

    expect(pack.seatTheme?.({ 1: '#f44336', 2: '#2196f3' }, false)).toEqual(getLiveTheme())
  })
})
