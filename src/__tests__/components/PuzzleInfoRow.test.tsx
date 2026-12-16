import { Provider } from '@rific/auto-paper'
import { fireEvent, render, within } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

import { PuzzleInfoRow } from '@/components/PuzzleInfoRow'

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

// Rendered through @rific/auto-paper's real Provider (not a hand-built PaperProvider theme) -
// easy/medium/hard now read straight off theme.colors.{success,warning,danger} for the pill's own
// fill and theme.colors.on{Success,Warning,Danger} for its text (see useDifficultyColors), which
// only exist on a theme useComputedTheme actually produced. The pill is a solid vibrant fill now
// (not an outline on the page's own surface - see PuzzleInfoRow's own comment on why), so the
// contrast that actually matters is fill vs its own text, not either one against SURFACE.
const renderDifficultyPill = async (tier: 'easy' | 'medium' | 'hard', dark: boolean) => {
  const utils = await render(
    <Provider statusBar={false} initialValue={{ appearance: dark ? 'dark' : 'light' }}>
      <PuzzleInfoRow difficultyTier={tier} hintRevealed={false} onRevealHint={jest.fn()} />
    </Provider>
  )
  const pill = utils.getByLabelText(`Difficulty: ${tier[0].toUpperCase()}${tier.slice(1)}`)
  const label = utils.getByText(tier[0].toUpperCase() + tier.slice(1))
  return { fill: StyleSheet.flatten(pill.props.style).backgroundColor as string, text: StyleSheet.flatten(label.props.style).color as string }
}

describe('PuzzleInfoRow difficulty badge contrast - driven through the component by the real theme', () => {
  // easy/medium/hard map onto success/warning/danger, which are fixed (not seed-derived - see
  // useComputedTheme.ts's SEMANTIC_BASE_COLORS), so there's no longer an accent color to sweep
  // across: just light and dark mode.
  for (const dark of [false, true]) {
    for (const tier of ['easy', 'medium', 'hard'] as const) {
      it(`keeps ${tier}'s badge text at WCAG AA contrast (>= 4.5:1) against its own fill in ${dark ? 'dark' : 'light'} mode`, async () => {
        const { fill, text } = await renderDifficultyPill(tier, dark)
        const ratio = contrastRatio(fill, text)
        expect(ratio).toBeGreaterThanOrEqual(4.5)
      })
    }
  }

  it('keeps the semantic hue recognizable as green/amber/red', async () => {
    const easy = await renderDifficultyPill('easy', false)
    const hard = await renderDifficultyPill('hard', false)

    // Green: G channel clearly dominant. Red: R channel clearly dominant.
    const [er, eg, eb] = toRgb(easy.fill)
    const [hr, hg, hb] = toRgb(hard.fill)
    expect(eg).toBeGreaterThan(er)
    expect(eg).toBeGreaterThan(eb)
    expect(hr).toBeGreaterThan(hg)
    expect(hr).toBeGreaterThan(hb)
  })
})

// The room the row takes with its Hint open, held from the start so opening it never moves the board
// below (Jay, 2026-12-15). Layout itself isn't run under Jest, so these pin what the room is made of.
describe('PuzzleInfoRow hint room', () => {
  const renderRow = (props: Partial<Parameters<typeof PuzzleInfoRow>[0]> = {}) =>
    render(
      <Provider statusBar={false}>
        <PuzzleInfoRow difficultyTier='medium' packLabel='Theme Superheroes' hint='Comics' hintRevealed={false} onRevealHint={jest.fn()} {...props} />
      </Provider>
    )

  it("lays out this board's pills with the Hint open, out of sight and out of a screen reader's way", async () => {
    const screen = await renderRow()

    const room = screen.getByTestId('hint-room', { includeHiddenElements: true })
    expect(StyleSheet.flatten(room.props.style).opacity).toBe(0)
    expect(within(room).getByText('Theme | Superheroes  |  Comics', { includeHiddenElements: true })).toBeTruthy()
    expect(within(room).getByText('Medium', { includeHiddenElements: true })).toBeTruthy()
    // The default queries, as a screen reader, find only the row itself.
    expect(screen.queryByTestId('hint-room')).toBeNull()
    expect(screen.queryByText('Theme | Superheroes  |  Comics')).toBeNull()
    expect(screen.getByText('Hint')).toBeTruthy()
  })

  it('holds the same room once the Hint is opened', async () => {
    const onRevealHint = jest.fn()
    const screen = await renderRow({ onRevealHint })
    await fireEvent.press(screen.getByText('Hint'))
    expect(onRevealHint).toHaveBeenCalledTimes(1)

    await screen.rerender(
      <Provider statusBar={false}>
        <PuzzleInfoRow difficultyTier='medium' packLabel='Theme Superheroes' hint='Comics' hintRevealed onRevealHint={onRevealHint} />
      </Provider>
    )

    expect(screen.getAllByText('Theme | Superheroes  |  Comics')).toHaveLength(1)
    expect(within(screen.getByTestId('hint-room', { includeHiddenElements: true })).getAllByText('Theme | Superheroes  |  Comics', { includeHiddenElements: true })).toHaveLength(1)
  })

  // The puzzle games' theme (Jay, 2026-12-16): with nothing to call when pressed, the pill is open from
  // the start, read as the pack and clue, with no Hint to press.
  it('shows the theme open, not as a button, without onRevealHint', async () => {
    const screen = await render(
      <Provider statusBar={false}>
        <PuzzleInfoRow difficultyTier='medium' packLabel='Theme Superheroes' hint='Comics' />
      </Provider>
    )

    const theme = screen.getByTestId('puzzle-theme')
    expect(theme.props.accessibilityLabel).toBe('Theme | Superheroes. Comics')
    expect(theme.props.accessibilityRole).toBeUndefined()
    expect(screen.getByText('Theme | Superheroes  |  Comics')).toBeTruthy()
    expect(screen.queryByText('Hint')).toBeNull()
    expect(screen.queryByLabelText('Show hint')).toBeNull()
  })

  it('holds room for every board in reserveFor, the tallest deciding the band', async () => {
    const screen = await renderRow({
      reserveFor: [
        { difficultyTier: 'easy', hint: 'Short' },
        { difficultyTier: 'hard', hint: 'A much longer clue that wraps onto a second line' }
      ]
    })

    const room = within(screen.getByTestId('hint-room', { includeHiddenElements: true }))
    expect(room.getByText('Theme | Superheroes  |  Short', { includeHiddenElements: true })).toBeTruthy()
    expect(room.getByText('Theme | Superheroes  |  A much longer clue that wraps onto a second line', { includeHiddenElements: true })).toBeTruthy()
    expect(room.queryByText('Theme | Superheroes  |  Comics', { includeHiddenElements: true })).toBeNull()
  })
})
