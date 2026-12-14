import { fireEvent, type RenderResult } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'
import type { JSX } from 'react'

import GameLoadoutRoute from '@/app/loadout/[game]'
import { HANGMAN_GAME_ID } from '@/constants/games'

// A game's setup page as the app routes to it (/loadout/[game]: the shell's table, the game's useLoadout and
// pack.useTable), for a test to render inside Providers. The route reads the game from the router's params,
// which the expo-router mock hands back as set here.
export const loadoutFor = (game: string = HANGMAN_GAME_ID): JSX.Element => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ game })
  return <GameLoadoutRoute />
}

// Who plays is the shell's Players button after the last seat (Jay, 2026-12-11, in place of Add player in the
// header): its trigger reads PLAYERS over the count, and its menu's PEOPLE row is 1 to 8. Its popover only shows
// once hud's useAutoAlign has measured the trigger, so the test answers View's measureInWindow, as for a seat's.
type Queries = Pick<RenderResult, 'getByLabelText' | 'queryByLabelText'>
const peopleLabel = (count: number) => `${count} ${count === 1 ? 'person' : 'people'}`
export const playersButton = (screen: Pick<RenderResult, 'getByLabelText'>) => screen.getByLabelText(/^PLAYERS, /)
export const peopleChoice = (screen: Pick<RenderResult, 'getByLabelText'>, count: number) => screen.getByLabelText(peopleLabel(count))

// Seats the table at this many people: added at the end as guests, or the last seats dropped (each asking first
// where something goes with it). The menu stays open on a pick (Jay, 2026-12-12), so this closes it after, as a tap
// away would, leaving the page as a test expects to find it.
export const pickPeople = async (screen: Queries, count: number) => {
  if (!screen.queryByLabelText(peopleLabel(count))) await fireEvent.press(playersButton(screen))
  await fireEvent.press(peopleChoice(screen, count))
  if (screen.queryByLabelText(peopleLabel(count))) await fireEvent.press(playersButton(screen))
}

// A seat's Remove is the last row of its own menu (Jay, 2026-12-12, in place of an x on the seat). This shows the seat
// if it isn't (a press on another seat shows it), opens its menu with a press on the seat shown, and presses Remove,
// which closes the menu and asks first where the game says something goes with the seat.
export const removeSeat = async (screen: Queries, name: string) => {
  const label = `Remove ${name}`
  for (let press = 0; press < 2 && !screen.queryByLabelText(label); press++) await fireEvent.press(screen.getByLabelText(name.toUpperCase()))
  await fireEvent.press(screen.getByLabelText(label))
}
