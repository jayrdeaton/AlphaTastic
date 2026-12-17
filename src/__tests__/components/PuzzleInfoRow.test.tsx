import { Provider } from '@rific/auto-paper'
import { useToastHeader } from '@tastic/shell'
import { fireEvent, render, within } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { withDelay } from 'react-native-reanimated'

import { PuzzleInfoRow } from '@/components/PuzzleInfoRow'
import { TITLE_FONT } from '@/constants/typography'
import { INFO_ROW_SWEEP_DELAY_MS } from '@/modes/shared/sceneReveal'

// Where the row tells the toasts it ends (see 'PuzzleInfoRow and the toasts').
jest.mock('@tastic/shell', () => ({ ...jest.requireActual('@tastic/shell'), useToastHeader: jest.fn() }))

// The mock's own withDelay, watched, so a test can read when the header's wipe is due.
jest.mock('react-native-reanimated', () => {
  const reanimated = jest.requireActual('../../__mocks__/react-native-reanimated')
  return { ...reanimated, withDelay: jest.fn((_ms: number, value: unknown) => value) }
})

// Handles both hex (what easy/medium/hard all resolve to today, via getColorRoles) and literal
// `rgba(r, g, b, a)` strings (what MD3's own untouched error/onError resolve to - see
// useComputedTheme.ts) - React Native's StyleSheet accepts either format, so parsing both here is
// just robustness, not a statement about which format any particular tier currently uses.
const toRgb = (color: string): [number, number, number] => {
  const rgbaMatch = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/)
  if (rgbaMatch) return [Number(rgbaMatch[1]), Number(rgbaMatch[2]), Number(rgbaMatch[3])]
  const n = parseInt(color.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

// Same WCAG relative-luminance/contrast-ratio formula used elsewhere in this codebase to verify
// color choices - reimplemented here, independently, so this test can't be fooled by a bug shared
// between the component and its own verification.
const relativeLuminance = (color: string): number => {
  const channels = toRgb(color).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}
const contrastRatio = (hexA: string, hexB: string): number => {
  const [l1, l2] = [relativeLuminance(hexA), relativeLuminance(hexB)].sort((a, b) => b - a)
  return (l1 + 0.05) / (l2 + 0.05)
}

// The difficulty leads the caption under the pack's name, after a dot in its color so it reads at a
// glance (Jay, 2026-12-16). Rendered through @rific/auto-paper's real Provider: easy, medium and hard
// read the theme's success, warning and danger, which only exist on a theme it computed.
const renderDifficulty = async (tier: 'easy' | 'medium' | 'hard', dark: boolean) => {
  const utils = await render(
    <Provider statusBar={false} initialValue={{ appearance: dark ? 'dark' : 'light' }}>
      <PuzzleInfoRow difficultyTier={tier} packLabel='Movies' />
    </Provider>
  )
  const caption = utils.getByTestId('puzzle-caption')
  return { dot: StyleSheet.flatten(utils.getByTestId('difficulty-dot').props.style).backgroundColor as string, text: StyleSheet.flatten(within(caption).getByText(tier[0].toUpperCase() + tier.slice(1), { exact: false }).props.style).color as string, utils }
}

describe('PuzzleInfoRow difficulty caption', () => {
  it('reads the difficulty after the dot, to a screen reader too', async () => {
    const { utils } = await renderDifficulty('medium', false)

    expect(utils.getByLabelText('Difficulty: Medium')).toBeTruthy()
    expect(utils.getByText('Medium')).toBeTruthy()
  })

  for (const dark of [false, true]) {
    it(`keeps the caption's text at WCAG AA contrast (>= 4.5:1) on the board in ${dark ? 'dark' : 'light'} mode`, async () => {
      const { text } = await renderDifficulty('hard', dark)
      // The board's base is the surface in light appearance, and darker than it in dark.
      expect(contrastRatio(text, dark ? '#000000' : '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
    })
  }

  it('keeps the dot recognizable as green, amber or red', async () => {
    const [er, eg, eb] = toRgb((await renderDifficulty('easy', false)).dot)
    const [mr, mg, mb] = toRgb((await renderDifficulty('medium', false)).dot)
    const [hr, hg, hb] = toRgb((await renderDifficulty('hard', false)).dot)

    expect(eg).toBeGreaterThan(er)
    expect(eg).toBeGreaterThan(eb)
    expect(mr).toBeGreaterThan(mb)
    expect(mg).toBeGreaterThan(mb)
    expect(hr).toBeGreaterThan(hg)
    expect(hr).toBeGreaterThan(hb)
  })
})

// The theme: the pack's name as the board's title, in the title lettering like the setup page's, then
// the difficulty and any clue (Jay, 2026-12-16), shown from the start, on the left beside the back arrow.
// Layout itself isn't run under Jest, so these pin what the row and its room are made of.
describe('PuzzleInfoRow theme', () => {
  const renderRow = (props: Partial<Parameters<typeof PuzzleInfoRow>[0]> = {}) =>
    render(
      <Provider statusBar={false}>
        <PuzzleInfoRow difficultyTier='medium' packLabel='Theme Superheroes' hint='Comics' {...props} />
      </Provider>
    )

  it("letters the pack's name as the board's title, at the left", async () => {
    const screen = await renderRow()

    const title = screen.getByTestId('puzzle-theme')
    expect(title).toHaveTextContent('Theme | Superheroes')
    expect(title.props.accessibilityRole).toBe('header')
    expect(StyleSheet.flatten(title.props.style)).toMatchObject({ fontFamily: TITLE_FONT, textTransform: 'uppercase', fontSize: 24 })
    expect(StyleSheet.flatten(title.parent!.props.style).alignItems).toBe('flex-start')
  })

  it("shrinks a long pack name to fit the header's room", async () => {
    const screen = await renderRow({ packLabel: 'Countries & Territories' })
    // The row's own box, the room's parent, measures the room the title has.
    await fireEvent(screen.getByTestId('hint-room', { includeHiddenElements: true }).parent!, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 199, height: 38 } } })

    const { fontSize } = StyleSheet.flatten(screen.getByTestId('puzzle-theme').props.style)
    expect(fontSize).toBeLessThan(24)
    expect(fontSize).toBeGreaterThanOrEqual(16)
  })

  it('puts the clue after the difficulty, in the caption, read as two sentences', async () => {
    const screen = await renderRow()

    expect(screen.getByTestId('puzzle-caption')).toHaveTextContent('Medium · Comics')
    expect(screen.getByLabelText('Difficulty: Medium. Comics')).toBeTruthy()
  })

  it('shows a clue alone with no difficulty, the pack alone with neither, and nothing at all with none', async () => {
    const clueOnly = await renderRow({ packLabel: undefined, difficultyTier: undefined })
    expect(clueOnly.queryByTestId('puzzle-theme')).toBeNull()
    expect(clueOnly.queryByTestId('difficulty-dot')).toBeNull()
    expect(clueOnly.getByLabelText('Comics')).toBeTruthy()

    const packOnly = await renderRow({ hint: undefined, difficultyTier: undefined })
    expect(packOnly.getByTestId('puzzle-theme')).toHaveTextContent('Theme | Superheroes')
    expect(packOnly.queryByTestId('puzzle-caption')).toBeNull()

    const empty = await renderRow({ packLabel: undefined, hint: undefined, difficultyTier: undefined })
    expect(empty.queryByTestId('hint-room', { includeHiddenElements: true })).toBeNull()
  })

  it("holds the tallest theme's room out of sight and out of a screen reader's way", async () => {
    const screen = await renderRow({
      reserveFor: [
        { difficultyTier: 'easy', hint: 'Short' },
        { difficultyTier: 'hard', hint: 'A much longer clue that wraps' }
      ]
    })

    const room = screen.getByTestId('hint-room', { includeHiddenElements: true })
    expect(StyleSheet.flatten(room.props.style).opacity).toBe(0)
    expect(within(room).getByText('Easy · Short', { includeHiddenElements: true })).toBeTruthy()
    expect(within(room).getByText('Hard · A much longer clue that wraps', { includeHiddenElements: true })).toBeTruthy()
    // The default queries, as a screen reader, find only the row itself.
    expect(screen.queryByTestId('hint-room')).toBeNull()
    expect(screen.getAllByTestId('puzzle-theme')).toHaveLength(1)
  })

  // The last of the board's opening sweep, wiped in from the left (Jay, 2026-12-16: "I want that header
  // we just added to wipe in too"), held on Hangman's board until the board has been measured (started).
  it("wipes in last in the board's sweep, once the board has started", async () => {
    jest.mocked(withDelay).mockClear()
    const screen = await renderRow({ started: false })
    expect(withDelay).not.toHaveBeenCalledWith(INFO_ROW_SWEEP_DELAY_MS, expect.anything())

    await screen.rerender(
      <Provider statusBar={false}>
        <PuzzleInfoRow difficultyTier='medium' packLabel='Theme Superheroes' hint='Comics' started />
      </Provider>
    )

    expect(withDelay).toHaveBeenCalledWith(INFO_ROW_SWEEP_DELAY_MS, expect.anything())
    expect(StyleSheet.flatten(screen.getByTestId('puzzle-header-wipe').props.style).overflow).toBe('hidden')
  })

  it('never offers a Hint of its own: that is the lightbulb by the cog', async () => {
    const screen = await renderRow()

    expect(screen.queryByText('Hint')).toBeNull()
    expect(screen.queryByLabelText('Hint')).toBeNull()
  })
})

// The toasts come down under the board's title row, not over it (Jay, 2026-12-17): the row starts 15pt under the
// safe area (its hintSlot's marginTop), so its bottom is that plus its height, the room held for a clue included.
describe('PuzzleInfoRow and the toasts', () => {
  it('places them under the row once laid out', async () => {
    const placed = jest.mocked(useToastHeader)
    placed.mockClear()
    const utils = await render(
      <Provider statusBar={false}>
        <PuzzleInfoRow difficultyTier='easy' packLabel='Movies' hint='Comedy' />
      </Provider>
    )
    expect(placed.mock.calls.at(-1)?.[0]).toBeNull()

    await fireEvent(utils.getByTestId('hint-room', { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 199, height: 52.4 } } })

    expect(placed.mock.calls.at(-1)?.[0]).toBe(15 + 53)
  })
})
