import { useToastHeader } from '@tastic/shell'
import { fireEvent, render } from '@testing-library/react-native'
import { type ReactNode } from 'react'
import { PaperProvider } from 'react-native-paper'

import { FullScreenLayer } from '@/components/FullScreenLayer'
import { ScreenHeader } from '@/components/ScreenHeader'

// Where each header tells the toasts it ends, in the order it says so (null: not at all).
jest.mock('@tastic/shell', () => ({ ...jest.requireActual('@tastic/shell'), useToastHeader: jest.fn() }))
const lastBottom = () => jest.mocked(useToastHeader).mock.calls.at(-1)?.[0]

const Wrapper = ({ children }: { children: ReactNode }) => <PaperProvider>{children}</PaperProvider>
const header = (title: string) => <ScreenHeader icon='close' label='Close' title={title} onPress={() => undefined} />
const layOut = async (screen: Awaited<ReturnType<typeof render>>, height: number) => {
  for (const view of screen.getAllByTestId('screen-header')) await fireEvent(view, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 375, height } } })
}

// The toasts come down under a screen's header (Jay, 2026-12-17), but only one that's on screen: Choose Packs and
// its pages wait mounted off the edge while closed, and their headers counted there put the setup page's toasts
// lower than its own corners.
describe('ScreenHeader and the toasts', () => {
  beforeEach(() => {
    jest.mocked(useToastHeader).mockClear()
  })

  it('places the toasts under itself once laid out', async () => {
    const screen = await render(header('Choose Packs'), { wrapper: Wrapper })
    expect(lastBottom()).toBeNull()

    await layOut(screen, 68)

    expect(lastBottom()).toBe(68)
  })

  it('places nothing while its layer waits off the edge, and again once the layer closes', async () => {
    const layer = (visible: boolean) => (
      <FullScreenLayer visible={visible} from='bottom'>
        {header('Choose Packs')}
      </FullScreenLayer>
    )
    const screen = await render(layer(false), { wrapper: Wrapper })
    await layOut(screen, 68)
    expect(lastBottom()).toBeNull()

    await screen.rerender(layer(true))
    expect(lastBottom()).toBe(68)

    await screen.rerender(layer(false))
    expect(lastBottom()).toBeNull()
  })

  it('places nothing from a page whose own layer is up inside one that is closed', async () => {
    const layers = (outer: boolean) => (
      <FullScreenLayer visible={outer} from='bottom'>
        <FullScreenLayer visible from='right'>
          {header('Movies')}
        </FullScreenLayer>
      </FullScreenLayer>
    )
    const screen = await render(layers(true), { wrapper: Wrapper })
    await layOut(screen, 68)
    expect(lastBottom()).toBe(68)

    await screen.rerender(layers(false))

    expect(lastBottom()).toBeNull()
  })
})
