import { useAtComputer } from '@tastic/shell'
import { fireEvent, render } from '@testing-library/react-native'
import { Portal } from 'react-native-paper'

import { RulesSheet } from '@/components/RulesSheet'
import { CRYPTOGRAM_GAME_ID, HANGMAN_GAME_ID } from '@/constants/games'
import { Providers } from '@/testUtils/Providers'

jest.mock('@tastic/shell', () => ({ ...jest.requireActual('@tastic/shell'), useAtComputer: jest.fn(() => false) }))

const renderSheet = (game: typeof HANGMAN_GAME_ID | typeof CRYPTOGRAM_GAME_ID, onDismiss = jest.fn(), visible = true) =>
  render(
    <Providers>
      <Portal.Host>
        <RulesSheet game={game} visible={visible} onDismiss={onDismiss} />
      </Portal.Host>
    </Providers>
  )

describe('RulesSheet', () => {
  beforeEach(() => jest.mocked(useAtComputer).mockReturnValue(false))

  it("shows a game's rules, then how it plays in Pass & Play", async () => {
    const screen = await renderSheet(HANGMAN_GAME_ID)

    expect(screen.getByText('Hangman')).toBeTruthy()
    expect(screen.getByText('Fill in every letter to win. Six wrong letters finish the drawing, and the round is lost.')).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Pass & Play' })).toBeTruthy()
    expect(screen.getByText('The badges count words solved out of words played.')).toBeTruthy()
  })

  it('says tap on a touch screen, and click and type at a computer', async () => {
    const touch = await renderSheet(CRYPTOGRAM_GAME_ID)
    expect(touch.getByText(/^Tap a code letter, then tap a letter on the keyboard for what it stands for/)).toBeTruthy()
    await touch.unmount()

    jest.mocked(useAtComputer).mockReturnValue(true)
    const computer = await renderSheet(CRYPTOGRAM_GAME_ID)
    expect(computer.getByText(/^Click a code letter, then click a letter on the keyboard or type one/)).toBeTruthy()
  })

  it('closes with Done or a tap outside the card', async () => {
    const onDismiss = jest.fn()
    const screen = await renderSheet(HANGMAN_GAME_ID, onDismiss)

    await fireEvent.press(screen.getByTestId('rules-done'))
    await fireEvent.press(screen.getByLabelText('Close rules', { includeHiddenElements: true }))

    expect(onDismiss).toHaveBeenCalledTimes(2)
  })

  it('draws nothing while hidden', async () => {
    const screen = await renderSheet(HANGMAN_GAME_ID, jest.fn(), false)

    expect(screen.queryByText('Hangman')).toBeNull()
  })
})
