import { fireEvent, render } from '@testing-library/react-native'
import { StyleSheet, Text } from 'react-native'
import { withDelay } from 'react-native-reanimated'

import { WipeIn } from '@/components/WipeIn'

// The mock's own withDelay, watched, so a test can read the delay each piece asked for.
jest.mock('react-native-reanimated', () => {
  const reanimated = jest.requireActual('../../__mocks__/react-native-reanimated')
  return { ...reanimated, withDelay: jest.fn((_ms: number, value: unknown) => value) }
})

type Node = { props: { style?: unknown } }
const styleOf = (node: Node) => StyleSheet.flatten(node.props.style as never) as { opacity?: number; overflow?: string; margin?: number; padding?: number; transform?: { translateX: number }[] }
const translateX = (node: Node) => styleOf(node).transform?.[0]?.translateX
const measure = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 20 } } })

// Nothing animates under Jest, so a piece that has started is shown as it ends up; these pin where it
// starts from and what it's handed.
describe('WipeIn', () => {
  beforeEach(() => jest.mocked(withDelay).mockClear())

  it('keeps a piece out of sight until its box is measured', async () => {
    const screen = await render(
      <WipeIn testID='wipe'>
        <Text>Piece</Text>
      </WipeIn>
    )

    expect(styleOf(screen.getByTestId('wipe')).opacity).toBe(0)
  })

  it('wipes it in from the left after its delay, leaving it where it lies', async () => {
    const screen = await render(
      <WipeIn testID='wipe' delayMs={250}>
        <Text>Piece</Text>
      </WipeIn>
    )
    expect(withDelay).toHaveBeenCalledWith(250, expect.anything())

    await fireEvent(screen.getByTestId('wipe'), 'layout', measure(120))

    const box = screen.getByTestId('wipe')
    expect(styleOf(box)).toMatchObject({ opacity: 1, overflow: 'hidden' })
    expect(translateX(box)).toBeCloseTo(0)
    expect(translateX(screen.getByText('Piece').parent!)).toBeCloseTo(0)
  })

  it('holds it out of sight until it starts: its clipping box slid out to the left, the piece kept in place', async () => {
    const screen = await render(
      <WipeIn testID='wipe' start={false}>
        <Text>Piece</Text>
      </WipeIn>
    )
    await fireEvent(screen.getByTestId('wipe'), 'layout', measure(120))

    expect(translateX(screen.getByTestId('wipe'))).toBe(-120)
    expect(translateX(screen.getByText('Piece').parent!)).toBe(120)
    expect(withDelay).not.toHaveBeenCalled()
  })

  it('shows it as it is when not enabled', async () => {
    const screen = await render(
      <WipeIn testID='wipe' enabled={false} delayMs={250}>
        <Text>Piece</Text>
      </WipeIn>
    )

    expect(styleOf(screen.getByTestId('wipe')).opacity).toBe(1)
    expect(withDelay).not.toHaveBeenCalled()
  })

  it('leaves room for what draws past its box, without moving it', async () => {
    const screen = await render(
      <WipeIn testID='wipe' bleed={8}>
        <Text>Piece</Text>
      </WipeIn>
    )

    expect(styleOf(screen.getByTestId('wipe'))).toMatchObject({ margin: -8, padding: 8 })
  })
})
