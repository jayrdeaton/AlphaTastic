import { FeedbackPressProvider } from '@rific/feedback-press'
import { fireEvent, render } from '@testing-library/react-native'
import { type ReactNode, useState } from 'react'
import * as RNPaper from 'react-native-paper'
import { PaperProvider } from 'react-native-paper'

import { type BoardHint, BoardHintProvider, HintCornerButton, useRegisterBoardHint } from '@/components/BoardHint'

const Wrapper = ({ children }: { children: ReactNode }) => (
  <FeedbackPressProvider paper={RNPaper}>
    <PaperProvider>{children}</PaperProvider>
  </FeedbackPressProvider>
)

// A board handing its Hint up, and a screen drawing it, as Game and GameScreen do.
const Board = ({ onHint, disabled }: { onHint: () => void; disabled: boolean }) => {
  useRegisterBoardHint(onHint, disabled, 'Reveals a letter')
  return null
}
const Screen = ({ children }: { children: ReactNode }) => {
  const [hint, setHint] = useState<BoardHint | null>(null)
  return (
    <BoardHintProvider value={setHint}>
      {children}
      <HintCornerButton hint={hint} fg='black' insets={{ top: 0, right: 0 }} />
    </BoardHintProvider>
  )
}
const renderBoard = (board: ReactNode) => render(<Screen>{board}</Screen>, { wrapper: Wrapper })

describe('HintCornerButton', () => {
  it('draws a lightbulb labeled Hint, saying what a press does', async () => {
    const onHint = jest.fn()
    const screen = await render(<HintCornerButton hint={{ onHint, disabled: false, accessibilityHint: 'Reveals a letter' }} fg='black' insets={{ top: 0, right: 0 }} />, { wrapper: Wrapper })

    const button = screen.getByLabelText('Hint')
    expect(button.props.accessibilityHint).toBe('Reveals a letter')
    await fireEvent.press(button)
    expect(onHint).toHaveBeenCalledTimes(1)
  })

  it('draws nothing where there is no Hint', async () => {
    const screen = await render(<HintCornerButton hint={null} fg='black' insets={{ top: 0, right: 0 }} />, { wrapper: Wrapper })

    expect(screen.queryByLabelText('Hint')).toBeNull()
  })
})

describe('useRegisterBoardHint', () => {
  it("hands the board's Hint to the screen, its latest press handler and its state", async () => {
    const first = jest.fn()
    const latest = jest.fn()
    const screen = await renderBoard(<Board onHint={first} disabled={false} />)

    await screen.rerender(
      <Screen>
        <Board onHint={latest} disabled={false} />
      </Screen>
    )
    await fireEvent.press(screen.getByLabelText('Hint'))
    expect(first).not.toHaveBeenCalled()
    expect(latest).toHaveBeenCalledTimes(1)

    await screen.rerender(
      <Screen>
        <Board onHint={latest} disabled />
      </Screen>
    )
    expect(screen.getByLabelText('Hint').props.accessibilityState).toMatchObject({ disabled: true })
  })

  it('takes the Hint away once the board goes', async () => {
    const screen = await renderBoard(<Board onHint={jest.fn()} disabled={false} />)
    expect(screen.getByLabelText('Hint')).toBeTruthy()

    await screen.rerender(<Screen>{null}</Screen>)
    expect(screen.queryByLabelText('Hint')).toBeNull()
  })
})
