import { LoadoutRoute } from '@tastic/shell'
import { JSX } from 'react'
import { Portal } from 'react-native-paper'

// A game's setup page, from its card on Home: the shell's table (each game's useLoadout, the seats from
// pack.useTable), in a Portal host of its own so its Settings sheet, confirms and Choose Packs stay with it.
// An id the pack doesn't have goes Home.
const GameLoadoutRoute = (): JSX.Element => (
  <Portal.Host>
    <LoadoutRoute />
  </Portal.Host>
)

export default GameLoadoutRoute
