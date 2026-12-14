import { act, render } from '@testing-library/react-native'
import { type ReactNode } from 'react'
import { Text } from 'react-native'
import { PaperProvider } from 'react-native-paper'
import { useReducedMotion } from 'react-native-reanimated'

import { FREEZE_AFTER_MS, FullScreenLayer } from '@/components/FullScreenLayer'

// Each value a probe inside the layer was drawn with, in order.
let drawn: string[] = []
const Probe = ({ value }: { value: string }) => {
  drawn.push(value)
  return <Text>{value}</Text>
}

const Wrapper = ({ children }: { children: ReactNode }) => <PaperProvider>{children}</PaperProvider>
const layer = (visible: boolean, value: string) => (
  <FullScreenLayer visible={visible} from='bottom'>
    <Probe value={value} />
  </FullScreenLayer>
)
const wait = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })

// A layer away off the screen's edge is frozen once its slide out is over, so nothing in it re-renders while it
// waits (Choose Packs' 58 cards re-rendered on every seat switched on the setup page, out of sight).
describe('FullScreenLayer', () => {
  beforeEach(() => {
    drawn = []
  })

  afterEach(() => {
    jest.mocked(useReducedMotion).mockReturnValue(false)
  })

  it('mounts drawn even while away, so a first open costs no more than any other', async () => {
    await render(layer(false, 'first'), { wrapper: Wrapper })
    expect(drawn).toEqual(['first'])
  })

  it('draws nothing while it waits once its slide out is over, and comes back drawn as it is now', async () => {
    const screen = await render(layer(false, 'first'), { wrapper: Wrapper })
    await wait(FREEZE_AFTER_MS + 20)

    await screen.rerender(layer(false, 'second'))
    await screen.rerender(layer(false, 'third'))
    expect(drawn).toEqual(['first'])

    await screen.rerender(layer(true, 'third'))
    expect(drawn).toEqual(['first', 'third'])
    expect(screen.getByText('third')).toBeTruthy()
  })

  it('keeps drawing while it slides out, so nothing in it changes or vanishes on the way', async () => {
    const screen = await render(layer(true, 'first'), { wrapper: Wrapper })
    await screen.rerender(layer(false, 'first'))
    await wait(FREEZE_AFTER_MS / 2)

    await screen.rerender(layer(false, 'second'))
    expect(drawn.at(-1)).toBe('second')
  })

  it('draws again once shown, and freezes again only after its next slide out', async () => {
    const screen = await render(layer(false, 'first'), { wrapper: Wrapper })
    await wait(FREEZE_AFTER_MS + 20)
    await screen.rerender(layer(true, 'second'))
    await screen.rerender(layer(true, 'third'))
    expect(drawn).toEqual(['first', 'second', 'third'])

    await screen.rerender(layer(false, 'third'))
    await wait(FREEZE_AFTER_MS + 20)
    await screen.rerender(layer(false, 'fourth'))
    expect(drawn).not.toContain('fourth')
  })

  it('freezes at once with Reduce Motion, where it has no slide out', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true)
    const screen = await render(layer(true, 'first'), { wrapper: Wrapper })
    await screen.rerender(layer(false, 'first'))
    await wait(0)

    await screen.rerender(layer(false, 'second'))
    expect(drawn).not.toContain('second')
  })
})
