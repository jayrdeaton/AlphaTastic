import AsyncStorage from '@react-native-async-storage/async-storage'
import { defaultColors } from '@rific/auto-paper'
import * as Gestures from '@rific/gestures'
import { type Profile, profilesActions } from '@tastic/profile'
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native'
import { router, useIsFocused } from 'expo-router'
import { BackHandler, StyleSheet, View } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'

import { DEFAULT_MODE } from '@/modes/registry'
import { achievementsActions } from '@/redux/achievementsSlice'
import { activePlayerActions } from '@/redux/activePlayerSlice'
import { playerSettingsActions } from '@/redux/playerSettingsSlice'
import { DEFAULT_HARMONY, playerThemeActions } from '@/redux/playerThemeSlice'
import { roundActions, type SavedPuzzle, selectSoloRound } from '@/redux/roundSlice'
import { store } from '@/redux/store'
import { loadoutFor, peopleChoice, pickPeople, playersButton, removeSeat } from '@/testUtils/loadout'
import { Providers } from '@/testUtils/Providers'
import { seatTwoWriting } from '@/testUtils/table'
import { GUEST_PLAYER_KEY, guestSeatKey } from '@/utils/players'
import { getPuzzleManifest } from '@/utils/puzzleCatalog'

// The Pass & Play page (Jay, 2026-10-18): the Single Player page's layout, with the table in place of
// the one player (seats with focus, the Players button, remove, standings badges, New session) and the word
// source, and its Ready on the packs (pack turns). Ready while the players write, and New
// session, are PnpFlow.test.tsx's.

const session = () => store.getState().round.pnp.session
const names = () => session().players.map((player) => player.name)
const active = () => store.getState().activePlayer.profileId
const CAT: SavedPuzzle = { phrase: 'CAT', modeId: DEFAULT_MODE.id, sourceMode: 'custom', difficultyTier: 'hard' }
const MANIFEST = getPuzzleManifest().filter((item) => item.count > 0)

const ALICE: Profile = { id: 'profile-a', name: 'Alice', color: '#9c27b0', tag: 'AL', createdAt: 1, updatedAt: 1 }
const BOB: Profile = { id: 'profile-b', name: 'Bob', color: '#4caf50', tag: 'BO', createdAt: 2, updatedAt: 2 }

// A word in play for the current pick, and the same round won and counted.
const putWordInPlay = () => {
  store.dispatch(roundActions.startPnpAuthoring())
  store.dispatch(roundActions.setPnpWord(CAT))
  store.dispatch(roundActions.startPnpPlaying())
}
const winRound = () => {
  putWordInPlay()
  store.dispatch(roundActions.savePnpProgress({ guessedLetters: ['C', 'A', 'T'], hinted: [], clueAt: null }))
  store.dispatch(roundActions.recordPnpResult({ roundId: store.getState().round.pnp.id, result: 'win' }))
  store.dispatch(roundActions.startPnpAuthoring())
}
const seat = (id: string, profile: Profile | null) => store.dispatch(roundActions.setPnpSeatProfile({ id, profile }))

// Android's back button: the newest listener first, stopping at the first that handles it.
type BackListener = () => boolean | null | undefined
let backListeners: BackListener[] = []
let addBackListener: jest.SpyInstance
// Whether a listener took the press: none does with nothing open, and then it's the router's.
const pressBack = async () => {
  let handled = false
  await act(async () => {
    for (const listener of [...backListeners].reverse()) if (listener()) return void (handled = true)
  })
  return handled
}

// A seat's popover only shows once hud's useAutoAlign has measured its trigger, and the jest preset's
// View never answers measureInWindow: this one does, from near the page's top left.
let measure: jest.SpyInstance

beforeEach(() => {
  jest.clearAllMocks()
  store.dispatch(achievementsActions.reset())
  store.dispatch(roundActions.reset())
  seatTwoWriting()
  store.dispatch(activePlayerActions.setActivePlayer(null))
  store.dispatch(playerSettingsActions.reset())
  store.dispatch(playerThemeActions.reset())
  store.dispatch(profilesActions.setAll([]))
  backListeners = []
  addBackListener = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    backListeners.push(listener as BackListener)
    return {
      remove: () => {
        backListeners = backListeners.filter((item) => item !== listener)
      }
    }
  })
  measure = jest.spyOn(View.prototype as unknown as { measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void }, 'measureInWindow').mockImplementation((callback) => callback(80, 160, 120, 28))
})

afterEach(() => {
  addBackListener.mockRestore()
  measure.mockRestore()
})

const renderLoadout = () => render(<Providers>{loadoutFor()}</Providers>)
type Screen = Awaited<ReturnType<typeof renderLoadout>>

// A seat's pill is named for whoever sits there, as the fleet's pickers write it.
const pill = (screen: Screen, name: string) => screen.getByLabelText(name.toUpperCase())
const ready = (screen: Screen) => screen.getByLabelText('READY?')

describe('the Pass & Play page', () => {
  // One page for any number of players (Jay, 2026-11-19): a fresh table is one guest on the packs,
  // what 1 Player was.
  it('starts a fresh table as one guest on the packs, with room to add more and nothing to remove or switch', async () => {
    store.dispatch(roundActions.reset())
    const screen = await renderLoadout()

    expect(names()).toEqual(['Player 1'])
    expect(session()).toMatchObject({ focusedId: 'p1', source: 'packs' })
    expect(playersButton(screen)).toBeTruthy()
    expect(screen.queryByLabelText(/^Remove /)).toBeNull()
    expect(screen.queryByText('Write-In')).toBeNull()
    // Nothing decided yet: no standings, and no session to clear.
    expect(screen.queryByLabelText(/solved$/)).toBeNull()
    expect(screen.queryByLabelText('New session')).toBeNull()
  })

  // Writing takes two: Packs | Write-In comes with a second player and goes with them, back to the packs.
  it('offers Write-In once there are two, and goes back to the packs at one', async () => {
    store.dispatch(roundActions.reset())
    const screen = await renderLoadout()

    await pickPeople(screen, 2)
    await fireEvent.press(screen.getByText('Write-In'))
    expect(session().source).toBe('write')

    await fireEvent.press(pill(screen, 'Player 2'))
    await removeSeat(screen, 'Player 2')

    expect(names()).toEqual(['Player 1'])
    expect(session().source).toBe('packs')
    expect(screen.queryByText('Write-In')).toBeNull()
    expect(screen.getByTestId('packs-card')).toBeTruthy()
  })

  it("has the Single Player page's layout: where the words come from, the art row, then Ready", async () => {
    const screen = await renderLoadout()

    expect(screen.getByLabelText('Classic art')).toBeTruthy()
    expect(screen.getByText('Packs')).toBeTruthy()
    expect(screen.getByText('Write-In')).toBeTruthy()
    expect(screen.getByLabelText('READY?')).toBeTruthy()
    // No list of rows any more: the seats are pills, and the standings ride on them.
    for (const gone of ['Players', 'Standings', 'Words', 'Add Player', 'Continue', 'New Session']) expect(screen.queryByText(gone)).toBeNull()
  })

  // Guests go by their seats (Jay, 2026-10-18): there's no renaming one.
  it('offers no renaming', async () => {
    const screen = await renderLoadout()

    expect(screen.queryByLabelText(/^Rename /)).toBeNull()
    expect(screen.queryByTestId('player-name-input')).toBeNull()
  })

  describe('seats', () => {
    // Who plays is the Players button after the last seat (Jay, 2026-12-11): PEOPLE runs 1 to 8, and a new count
    // seats guests at the end or drops the last seats.
    it('adds guests up to eight from the Players button, each named for its seat', async () => {
      const screen = await renderLoadout()

      await pickPeople(screen, 3)
      expect(names()).toEqual(['Player 1', 'Player 2', 'Player 3'])
      expect(pill(screen, 'Player 3')).toBeTruthy()
      expect(screen.getByLabelText('PLAYERS, 3')).toBeTruthy()

      // The menu stays open on a pick (Jay, 2026-12-12: a count, then the CPUs, without opening it twice), on the
      // new count, with nothing past eight.
      await fireEvent.press(playersButton(screen))
      await fireEvent.press(peopleChoice(screen, 8))
      expect(names()).toEqual(['Player 1', 'Player 2', 'Player 3', 'Player 4', 'Player 5', 'Player 6', 'Player 7', 'Player 8'])
      expect(peopleChoice(screen, 8).props.accessibilityState?.selected).toBe(true)
      expect(screen.queryByLabelText('9 people')).toBeNull()
    })

    it('drops the last seats for fewer people, asking first where a standing goes with one', async () => {
      store.dispatch(roundActions.addPnpPlayer())
      winRound()
      const screen = await renderLoadout()

      await pickPeople(screen, 2)
      expect(names()).toEqual(['Player 1', 'Player 2'])
      expect(screen.queryByText('Remove Player 3?')).toBeNull()

      await pickPeople(screen, 1)
      expect(screen.getByText('Remove Player 2?')).toBeTruthy()
      expect(names()).toEqual(['Player 1', 'Player 2'])

      await fireEvent.press(screen.getByText('Remove'))
      expect(names()).toEqual(['Player 1'])
      expect(session().focusedId).toBe('p1')
    })

    // In the seats' row after the last seat, kept there when the seats are dragged (Jay, 2026-12-11); there's no
    // Add player in the header any more.
    it('puts the Players button after the seats, with no Add player in the header', async () => {
      const screen = await renderLoadout()

      expect(within(screen.getByTestId('table-seats')).getByLabelText(/^PLAYERS, /)).toBeTruthy()
      expect(screen.queryByLabelText('Add player')).toBeNull()
    })

    // With a seat's picker open, the rest of the seats' row lets a press through to what closes it (the shell's
    // table), the Players button too, so no menu is left over a seat about to come or go.
    it("lets a press on the Players button through to close an open seat's picker first", async () => {
      const screen = await renderLoadout()
      await fireEvent.press(pill(screen, 'Player 1'))
      expect(screen.getByText('Manage')).toBeTruthy()
      expect(screen.getByTestId('players-slot').props.pointerEvents).toBe('none')

      await fireEvent(screen.getByTestId('table-seats-block'), 'responderRelease')
      expect(screen.queryByText('Manage')).toBeNull()
      expect(screen.getByTestId('players-slot').props.pointerEvents).toBe('auto')

      await pickPeople(screen, 3)
      expect(names()).toEqual(['Player 1', 'Player 2', 'Player 3'])
    })

    // Jay tried one press opening the picker too (2026-12-12) and went back: walking the players through their art took
    // an extra press each, since an open menu takes the next press.
    it("focuses a seat on the first press, making its player the page's, and opens its picker on the next", async () => {
      store.dispatch(profilesActions.setAll([ALICE]))
      seat('p2', ALICE)
      store.dispatch(playerSettingsActions.setDifficulty({ playerKey: ALICE.id, difficulty: 'hard' }))
      store.dispatch(roundActions.setPnpSource('packs'))
      const screen = await renderLoadout()
      expect(screen.getByLabelText('DIFFICULTY, ANY')).toBeTruthy()

      await fireEvent.press(pill(screen, 'Alice'))

      expect(session().focusedId).toBe('p2')
      expect(active()).toBe(ALICE.id)
      expect(screen.getByLabelText('DIFFICULTY, HARD')).toBeTruthy()
      expect(screen.queryByText('Manage')).toBeNull()

      await fireEvent.press(pill(screen, 'Alice'))

      expect(screen.getByText('Manage')).toBeTruthy()
      expect(screen.getByLabelText('Color, AlphaTastic only')).toBeTruthy()
      expect(screen.getByLabelText('Remove Alice')).toBeTruthy()
    })

    // Whoever a game (Pass & Play hands the device around) or Single Player left playing.
    it('makes the focused seat the active player whenever the page is shown', async () => {
      store.dispatch(profilesActions.setAll([ALICE, BOB]))
      seat('p2', BOB)
      store.dispatch(roundActions.focusPnpSeat('p2'))
      store.dispatch(activePlayerActions.setActivePlayer(ALICE.id))

      await renderLoadout()

      expect(active()).toBe(BOB.id)
    })

    // A table of one is whoever is playing: a profile picked on another game's setup page takes the
    // seat, as 1 Player's page showed them, and a guest picked there hands it back to its guest.
    it('seats whoever is playing at a table of one, rather than taking the page back', async () => {
      store.dispatch(roundActions.reset())
      store.dispatch(profilesActions.setAll([ALICE, BOB]))
      seat('p1', BOB)
      store.dispatch(activePlayerActions.setActivePlayer(ALICE.id))

      const screen = await renderLoadout()

      expect(active()).toBe(ALICE.id)
      expect(session().players.map((player) => player.profileId)).toEqual([ALICE.id])
      expect(pill(screen, 'Alice')).toBeTruthy()
      await screen.unmount()

      store.dispatch(activePlayerActions.setActivePlayer(null))
      await renderLoadout()
      expect(session().players.map((player) => player.profileId)).toEqual([null])
    })

    it("removes the focused seat with others to spare straight away when it'd take nothing, the guests after it moving up and the focus with them", async () => {
      store.dispatch(roundActions.addPnpPlayer())
      store.dispatch(roundActions.addPnpPlayer())
      store.dispatch(roundActions.focusPnpSeat('p2'))
      const screen = await renderLoadout()

      await removeSeat(screen, 'Player 2')

      expect(screen.queryByText('Remove Player 2?')).toBeNull()
      expect(session().players.map((player) => [player.id, player.name])).toEqual([
        ['p1', 'Player 1'],
        ['p3', 'Player 2'],
        ['p4', 'Player 3']
      ])
      expect(session().focusedId).toBe('p3')
    })

    it("offers Remove in the shown seat's own menu, down to one", async () => {
      store.dispatch(roundActions.addPnpPlayer())
      const screen = await renderLoadout()
      // No x on any seat: Remove is only in an open seat's menu.
      expect(screen.queryByLabelText(/^Remove Player/)).toBeNull()

      await removeSeat(screen, 'Player 2')
      expect(names()).toEqual(['Player 1', 'Player 2'])
      await removeSeat(screen, 'Player 2')
      expect(names()).toEqual(['Player 1'])

      // The last seat's menu has no Remove.
      await fireEvent.press(pill(screen, 'Player 1'))
      expect(screen.queryByLabelText(/^Remove Player/)).toBeNull()
    })

    // Jay, 2026-10-20: a parent's seat, for the children to play on their own. Seat 1's guest is Single
    // Player's, who keeps what they have; the seat after it takes the focus and the page.
    it("removes seat 1, Single Player's guest keeping their things", async () => {
      store.dispatch(profilesActions.setAll([ALICE, BOB]))
      store.dispatch(roundActions.addPnpPlayer())
      seat('p2', ALICE)
      seat('p3', BOB)
      store.dispatch(playerSettingsActions.setDifficulty({ playerKey: GUEST_PLAYER_KEY, difficulty: 'hard' }))
      store.dispatch(roundActions.startSolo({ playerKey: GUEST_PLAYER_KEY, puzzle: CAT }))
      const screen = await renderLoadout()

      await removeSeat(screen, 'Player 1')

      expect(session().players.map((player) => player.id)).toEqual(['p2', 'p3'])
      expect(session().focusedId).toBe('p2')
      expect(active()).toBe(ALICE.id)
      expect(store.getState().playerSettings[GUEST_PLAYER_KEY]?.difficulty).toBe('hard')
      expect(selectSoloRound(store.getState().round, GUEST_PLAYER_KEY).puzzle).toEqual(CAT)
    })

    it('asks first when their standing would go with them, and keeps them on Cancel', async () => {
      store.dispatch(roundActions.addPnpPlayer())
      winRound()
      store.dispatch(roundActions.focusPnpSeat('p2'))
      const screen = await renderLoadout()

      await removeSeat(screen, 'Player 2')
      expect(screen.getByText('Remove Player 2?')).toBeTruthy()
      expect(screen.getByText('Their standing this session goes with them.')).toBeTruthy()

      await fireEvent.press(screen.getByText('Cancel'))
      expect(names()).toEqual(['Player 1', 'Player 2', 'Player 3'])
      await waitFor(() => expect(screen.queryByText('Remove Player 2?')).toBeNull())

      await removeSeat(screen, 'Player 2')
      await fireEvent.press(screen.getByText('Remove'))
      expect(names()).toEqual(['Player 1', 'Player 2'])
      expect(session().standings).toEqual({})
    })

    it('asks first when the word waiting on the board would go too', async () => {
      store.dispatch(roundActions.addPnpPlayer())
      putWordInPlay()
      store.dispatch(roundActions.focusPnpSeat('p2'))
      const screen = await renderLoadout()

      await removeSeat(screen, 'Player 2')
      expect(screen.getByText('The word waiting on the board goes too.')).toBeTruthy()

      await fireEvent.press(screen.getByText('Remove'))
      expect(session().players.map((player) => player.id)).toEqual(['p1', 'p3'])
      expect(store.getState().round.pnp).toMatchObject({ phase: 'authoring', puzzle: null })
    })

    // Jay, 2026-10-20: "dragging to reorder would be dope". The drag itself is react-native-sortables';
    // its mock (src/__mocks__/react-native-sortables.ts) hands the drop's order back as the library does.
    describe('dragged into a new place', () => {
      const flex = (screen: Screen) => screen.getByTestId('sortable-flex')
      const drop = (screen: Screen, order: (keys: string[]) => string[]) => fireEvent(flex(screen), 'dragEnd', { order })

      // The Players button has its own row above the seats (Jay, 2026-12-12), so New session is the one handle kept in place.
      it('lets the seats be dragged, each a handle, with New session kept at the end', async () => {
        winRound()
        const screen = await renderLoadout()

        expect(flex(screen).props.sortEnabled).toBe(true)
        expect(screen.getAllByTestId('sortable-handle').map((handle) => handle.props.mode)).toEqual(['draggable', 'draggable', 'fixed-order'])
      })

      it("puts the seats in their new order, the guests named for their new places, each seat's standing and focus going with it", async () => {
        store.dispatch(profilesActions.setAll([ALICE]))
        store.dispatch(roundActions.addPnpPlayer())
        seat('p3', ALICE)
        winRound()
        store.dispatch(roundActions.focusPnpSeat('p3'))
        const screen = await renderLoadout()
        const standings = session().standings

        await drop(screen, ([first, second, third, ...rest]) => [third, first, second, ...rest])

        expect(session().players.map((player) => [player.id, player.name])).toEqual([
          ['p3', 'Alice'],
          ['p1', 'Player 2'],
          ['p2', 'Player 3']
        ])
        expect(session().standings).toEqual(standings)
        expect(session().focusedId).toBe('p3')
        expect(active()).toBe(ALICE.id)
      })

      // The web clicks at pointer-up, on the pill that was dragged.
      it("takes no press from the drop's own pointer-up as a tap, and the next one as ever", async () => {
        const now = jest.spyOn(Date, 'now').mockReturnValue(1000)
        const screen = await renderLoadout()
        await fireEvent(flex(screen), 'dragStart')
        await drop(screen, ([first, second]) => [second, first])

        // p2, first now.
        await fireEvent.press(pill(screen, 'Player 1'))
        expect(session().focusedId).toBe('p1')

        now.mockReturnValue(2000)
        await fireEvent.press(pill(screen, 'Player 1'))
        expect(session().focusedId).toBe('p2')
        now.mockRestore()
      })
    })

    // Jay, 2026-10-18: the toaster's swipe (@rific/gestures' SwipeToDismiss), on any seat (seat 1 too
    // since 2026-10-20), by the glyph's rules. Firing 'dismiss' is the swipe completing; the gesture is the package's to test.
    describe('swiped away', () => {
      const swipeAway = (screen: Screen, seatId: string) => fireEvent(screen.getByTestId(`seat-${seatId}`), 'dismiss')
      // The mock's own record (src/__mocks__/@rific/gestures.ts), the instance the page was given.
      const restored = () => (Gestures as unknown as { restoredSwipes: string[] }).restoredSwipes

      beforeEach(() => {
        restored().length = 0
      })

      it('lets any seat be swiped away once there are two, and none at one', async () => {
        store.dispatch(roundActions.reset())
        const screen = await renderLoadout()
        expect(screen.getByTestId('seat-p1').props.onDismiss).toBeUndefined()

        await pickPeople(screen, 2)

        for (const id of ['p1', 'p2']) expect(screen.getByTestId(`seat-${id}`).props.onDismiss).toEqual(expect.any(Function))
      })

      it("removes a seat that isn't the focused one straight away when it'd take nothing, the focus staying put", async () => {
        store.dispatch(roundActions.addPnpPlayer())
        store.dispatch(roundActions.addPnpPlayer())
        const screen = await renderLoadout()

        await swipeAway(screen, 'p2')

        expect(screen.queryByText('Remove Player 2?')).toBeNull()
        expect(session().players.map((player) => [player.id, player.name])).toEqual([
          ['p1', 'Player 1'],
          ['p3', 'Player 2'],
          ['p4', 'Player 3']
        ])
        expect(session().focusedId).toBe('p1')
        // Seat 1's guest is Single Player's.
        expect(store.getState().activePlayer).toEqual({ profileId: null, seatId: null })
      })

      it('moves the focus on when the focused seat is swiped away', async () => {
        store.dispatch(roundActions.addPnpPlayer())
        store.dispatch(roundActions.focusPnpSeat('p2'))
        const screen = await renderLoadout()

        await swipeAway(screen, 'p2')

        expect(session().players.map((player) => player.id)).toEqual(['p1', 'p3'])
        expect(session().focusedId).toBe('p3')
      })

      it('asks first when their standing would go with them, and brings the seat back on Cancel', async () => {
        store.dispatch(roundActions.addPnpPlayer())
        winRound()
        const screen = await renderLoadout()

        await swipeAway(screen, 'p2')
        expect(screen.getByText('Remove Player 2?')).toBeTruthy()
        expect(restored()).toEqual([])

        await fireEvent.press(screen.getByText('Cancel'))
        expect(names()).toEqual(['Player 1', 'Player 2', 'Player 3'])
        await waitFor(() => expect(screen.queryByText('Remove Player 2?')).toBeNull())
        expect(restored()).toEqual(['seat-p2'])

        await swipeAway(screen, 'p2')
        await fireEvent.press(screen.getByText('Remove'))
        expect(names()).toEqual(['Player 1', 'Player 2'])
        expect(restored()).toEqual(['seat-p2'])
      })

      it("closes an open seat's picker as one is swiped away", async () => {
        store.dispatch(roundActions.addPnpPlayer())
        const screen = await renderLoadout()
        await fireEvent.press(pill(screen, 'Player 1'))
        expect(screen.getByText('Manage')).toBeTruthy()

        await swipeAway(screen, 'p3')

        expect(names()).toEqual(['Player 1', 'Player 2'])
        expect(screen.queryByText('Manage')).toBeNull()
      })
    })

    it('hands the page to the player who takes the removed seat', async () => {
      store.dispatch(profilesActions.setAll([ALICE]))
      store.dispatch(roundActions.addPnpPlayer())
      seat('p3', ALICE)
      store.dispatch(roundActions.focusPnpSeat('p2'))
      const screen = await renderLoadout()
      expect(active()).toBeNull()

      await removeSeat(screen, 'Player 2')

      expect(session().focusedId).toBe('p3')
      expect(active()).toBe(ALICE.id)
    })
  })

  // Each guest seat is a player of its own (Jay, 2026-10-18): its own art, difficulty, packs, colors,
  // waiting round and unlocked puzzles, under the seat's own key. Seat 1's guest is Single Player's
  // (2026-10-19), under theirs.
  describe("each guest seat's own player", () => {
    const activePlayer = () => store.getState().activePlayer
    const colorOf = (seatId: string) => store.getState().playerTheme[guestSeatKey(seatId)]?.color
    // Every react-native-svg Circle's and Path's fill under a seat (its chip's palette: the svg mock
    // renders each as a host element of that name).
    type JsonNode = { type: string; props: Record<string, unknown>; children: (JsonNode | string)[] | null }
    const seatFills = (screen: Screen, seatId: string) => {
      const fills = { Circle: [] as unknown[], Path: [] as unknown[] }
      const walk = (node: unknown) => {
        if (!node || typeof node !== 'object') return
        if (Array.isArray(node)) return node.forEach(walk)
        const { type, props, children } = node as JsonNode
        if (type === 'Circle' || type === 'Path') fills[type].push(props.fill)
        children?.forEach(walk)
      }
      walk(screen.getByTestId(`seat-${seatId}`).toJSON())
      return fills
    }

    it("makes the focused guest seat's own guest the page's player, seat 1's being Single Player's guest, with their own difficulty and packs", async () => {
      store.dispatch(roundActions.setPnpSource('packs'))
      store.dispatch(playerSettingsActions.setDifficulty({ playerKey: GUEST_PLAYER_KEY, difficulty: 'hard' }))
      store.dispatch(playerSettingsActions.setDifficulty({ playerKey: guestSeatKey('p2'), difficulty: 'easy' }))
      store.dispatch(playerSettingsActions.setPackKeys({ playerKey: guestSeatKey('p2'), packKeys: [MANIFEST[0].key] }))
      const screen = await renderLoadout()

      expect(activePlayer()).toEqual({ profileId: null, seatId: null })
      expect(screen.getByLabelText('DIFFICULTY, HARD')).toBeTruthy()
      expect(screen.getByText(`All ${MANIFEST.length} packs`)).toBeTruthy()

      await fireEvent.press(pill(screen, 'Player 2'))

      expect(activePlayer()).toEqual({ profileId: null, seatId: 'p2' })
      expect(screen.getByLabelText('DIFFICULTY, EASY')).toBeTruthy()
      expect(screen.getByText(`1 of ${MANIFEST.length} packs`)).toBeTruthy()
      expect(store.getState().playerSettings[GUEST_PLAYER_KEY]?.difficulty).toBe('hard')
    })

    it('files a pick made on the page under the focused guest seat alone', async () => {
      store.dispatch(roundActions.setPnpSource('packs'))
      store.dispatch(roundActions.focusPnpSeat('p2'))
      const screen = await renderLoadout()

      await fireEvent.press(screen.getByLabelText('DIFFICULTY, ANY'))
      await fireEvent.press(screen.getByText('Hard'))

      expect(store.getState().playerSettings[guestSeatKey('p2')]?.difficulty).toBe('hard')
      expect(store.getState().playerSettings[GUEST_PLAYER_KEY]).toBeUndefined()
    })

    it('starts every guest seat on a color nobody else at the table is showing, the swatch most unlike them, in the default harmony', async () => {
      // Single Player's guest sits first in Red, and the third seat's guest already has Orange: the others
      // take the swatches that look most unlike both, by the shell's colorDistance (see guestSeats.ts).
      store.dispatch(playerThemeActions.setPlayerTheme({ playerKey: GUEST_PLAYER_KEY, theme: { color: defaultColors[0].value, harmony: DEFAULT_HARMONY } }))
      store.dispatch(roundActions.addPnpPlayer())
      store.dispatch(roundActions.addPnpPlayer())
      store.dispatch(playerThemeActions.setPlayerTheme({ playerKey: guestSeatKey('p3'), theme: { color: defaultColors[2].value, harmony: 'triadic' } }))
      const screen = await renderLoadout()

      expect([colorOf('p2'), colorOf('p3'), colorOf('p4')]).toEqual([defaultColors.find((color) => color.label === 'Blue')!.value, defaultColors[2].value, defaultColors.find((color) => color.label === 'Magenta')!.value])
      expect(store.getState().playerTheme[guestSeatKey('p2')]).toEqual({ color: defaultColors.find((color) => color.label === 'Blue')!.value, harmony: DEFAULT_HARMONY })
      // Single Player's guest keeps their own.
      expect(colorOf('p1')).toBe(defaultColors[0].value)

      // A seat added later skips every color at the table too.
      await pickPeople(screen, 5)
      expect(colorOf('p5')).toBe(defaultColors.find((color) => color.label === 'Emerald')!.value)
    })

    it("draws each guest seat's pill in its own colors, and the focused seat's in the colors on screen, which are theirs", async () => {
      store.dispatch(playerThemeActions.setPlayerTheme({ playerKey: guestSeatKey('p1'), theme: { color: '#8bc34a', harmony: 'analogous' } }))
      store.dispatch(playerThemeActions.setPlayerTheme({ playerKey: guestSeatKey('p2'), theme: { color: '#00bcd4', harmony: 'triadic' } }))
      const screen = await renderLoadout()

      // Flat chips since 2026-10-18: each pill's chip is its seat's own color, with no palette drawn.
      await waitFor(() => expect(store.getState().theme.color).toBe('#8bc34a'))
      expect(seatFills(screen, 'p1')).toEqual({ Circle: [], Path: [] })
      expect(JSON.stringify(screen.getByTestId('seat-p1').toJSON())).toContain('"backgroundColor":"#8bc34a"')
      expect(JSON.stringify(screen.getByTestId('seat-p2').toJSON())).toContain('"backgroundColor":"#00bcd4"')
    })

    it("hands the seat's own guest back their art and colors when a profile sitting there gives the seat back", async () => {
      store.dispatch(profilesActions.setAll([ALICE]))
      store.dispatch(roundActions.setPnpSource('packs'))
      store.dispatch(playerSettingsActions.setDifficulty({ playerKey: guestSeatKey('p2'), difficulty: 'hard' }))
      store.dispatch(playerThemeActions.setPlayerTheme({ playerKey: guestSeatKey('p2'), theme: { color: '#00bcd4', harmony: 'triadic' } }))
      store.dispatch(roundActions.focusPnpSeat('p2'))
      const screen = await renderLoadout()
      await waitFor(() => expect(store.getState().theme.color).toBe('#00bcd4'))

      await act(async () => {
        seat('p2', ALICE)
      })
      expect(activePlayer()).toEqual({ profileId: ALICE.id, seatId: null })
      expect(screen.getByLabelText('DIFFICULTY, ANY')).toBeTruthy()
      await waitFor(() => expect(store.getState().theme.color).toBe(ALICE.color))
      await fireEvent.press(pill(screen, 'Alice'))
      await fireEvent.press(screen.getByText('Guest'))

      expect(activePlayer()).toEqual({ profileId: null, seatId: 'p2' })
      expect(screen.getByLabelText('DIFFICULTY, HARD')).toBeTruthy()
      await waitFor(() => expect(store.getState().theme.color).toBe('#00bcd4'))
    })

    // A seated profile deleted in another game is forgotten: the seat, and the page, are its guest's
    // (seat 1's: Single Player's guest).
    it("hands the page to the focused seat's own guest when its profile leaves the roster", async () => {
      store.dispatch(profilesActions.setAll([ALICE]))
      seat('p1', ALICE)
      await renderLoadout()
      expect(activePlayer()).toEqual({ profileId: ALICE.id, seatId: null })

      await act(async () => {
        store.dispatch(profilesActions.setAll([]))
      })

      expect(activePlayer()).toEqual({ profileId: null, seatId: null })
      expect(colorOf('p1')).toEqual(expect.any(String))
    })

    it('forgets everything a guest seat kept when the seat is removed, so a new seat given its id starts fresh', async () => {
      const removeItem = jest.spyOn(AsyncStorage, 'removeItem')
      store.dispatch(playerThemeActions.setPlayerTheme({ playerKey: GUEST_PLAYER_KEY, theme: { color: defaultColors[0].value, harmony: DEFAULT_HARMONY } }))
      store.dispatch(roundActions.addPnpPlayer())
      store.dispatch(roundActions.focusPnpSeat('p3'))
      const key = guestSeatKey('p3')
      store.dispatch(playerSettingsActions.setDifficulty({ playerKey: key, difficulty: 'hard' }))
      store.dispatch(playerThemeActions.setPlayerTheme({ playerKey: key, theme: { color: '#00bcd4', harmony: 'triadic' } }))
      store.dispatch(roundActions.startSolo({ playerKey: key, puzzle: { phrase: 'DOG', modeId: DEFAULT_MODE.id, sourceMode: 'random' } }))
      const screen = await renderLoadout()
      expect(activePlayer()).toEqual({ profileId: null, seatId: 'p3' })

      await removeSeat(screen, 'Player 3')

      expect(session().players.map((player) => player.id)).toEqual(['p1', 'p2'])
      expect(activePlayer()).toEqual({ profileId: null, seatId: 'p2' })
      expect(store.getState().playerSettings[key]).toBeUndefined()
      expect(store.getState().playerTheme[key]).toBeUndefined()
      expect(store.getState().round.solo[key]).toBeUndefined()
      expect(removeItem).toHaveBeenCalledWith(`hangman:puzzle_unlocks_v1:${key}`)

      await pickPeople(screen, 3)

      expect(session().players.map((player) => player.id)).toEqual(['p1', 'p2', 'p3'])
      expect(store.getState().playerSettings[key]).toBeUndefined()
      // Across the wheel from Single Player's guest's Red, at seat 1, and the Lime seat 2 was given.
      expect(store.getState().playerTheme[key]).toEqual({ color: defaultColors.find((color) => color.label === 'Cyan')!.value, harmony: DEFAULT_HARMONY })
      removeItem.mockRestore()
    })

    // Single Player's guest is never seat 2's guest or later's (seat 1's is theirs).
    // Seat 1's guest is the device's guest, whichever way the table was left.
    it("hands a table of one back to seat 1's guest from a guest seat that has left", async () => {
      store.dispatch(roundActions.reset())
      store.dispatch(playerSettingsActions.setDifficulty({ playerKey: guestSeatKey('p2'), difficulty: 'hard' }))
      store.dispatch(activePlayerActions.setActivePlayer(null, 'p2'))
      const screen = await renderLoadout()

      expect(activePlayer()).toEqual({ profileId: null, seatId: null })
      expect(pill(screen, 'Player 1')).toBeTruthy()
      expect(screen.getByLabelText('DIFFICULTY, ANY')).toBeTruthy()
    })
  })

  // Jay, 2026-10-18: switching the word source, and adding or removing players, were jarring. Jest's
  // reanimated mock animates nothing (an Animated.View is a plain View carrying the props), so these pin
  // what the page asks for: which views animate, and when not.
  describe('how the page moves', () => {
    const laidOut = renderLoadout
    // react-native-sortables lays the seats out and glides them itself (src/__mocks__/react-native-sortables.ts
    // carries its props): what the shell's table sets is how a seat comes and goes.
    const seatMotion = (screen: Screen) => {
      const { itemEntering, itemExiting } = screen.getByTestId('sortable-flex').props
      return { itemEntering, itemExiting }
    }

    afterEach(() => {
      jest.mocked(useReducedMotion).mockReturnValue(false)
      jest.mocked(useIsFocused).mockReturnValue(true)
    })

    it('has every seat grow in and shrink away while the page is in view', async () => {
      const screen = await laidOut()

      expect(seatMotion(screen)).toEqual({ itemEntering: expect.anything(), itemExiting: expect.anything() })
    })

    it("animates nothing with the system's Reduce Motion on", async () => {
      jest.mocked(useReducedMotion).mockReturnValue(true)
      putWordInPlay()
      const screen = await laidOut()

      expect(seatMotion(screen)).toEqual({ itemEntering: null, itemExiting: null })
    })

    // It stays mounted under the game (see Hidden screens): nothing may move there.
    it('animates nothing while the page is out of sight', async () => {
      jest.mocked(useIsFocused).mockReturnValue(false)
      const screen = await laidOut()

      expect(seatMotion(screen)).toEqual({ itemEntering: null, itemExiting: null })
    })

    // Both sources' cards sit in one cell as tall as the taller, both filling it, cross-fading in place,
    // so a switch moves nothing (Jay, 2026-11-19).
    it("keeps both word sources' cards laid out together and filling one cell, the one not chosen hidden and untouchable", async () => {
      const screen = await laidOut()
      const options = (testID: string) => screen.getByTestId(testID, { includeHiddenElements: true }).props
      const below = within(screen.getByTestId('loadout-options'))
      for (const card of ['packs-card', 'keep-words-card']) expect(StyleSheet.flatten(options(card).style)).toMatchObject({ flexGrow: 1 })

      expect(options('loadout-write-options')).toMatchObject({ pointerEvents: 'auto', 'aria-hidden': false })
      expect(options('loadout-packs-options')).toMatchObject({ pointerEvents: 'none', 'aria-hidden': true })
      expect(below.getByTestId('packs-card', { includeHiddenElements: true })).toBeTruthy()

      await fireEvent.press(screen.getByText('Packs'))

      expect(options('loadout-packs-options')).toMatchObject({ pointerEvents: 'auto', 'aria-hidden': false })
      expect(options('loadout-write-options')).toMatchObject({ pointerEvents: 'none', 'aria-hidden': true })
      expect(below.getByTestId('keep-words-card', { includeHiddenElements: true })).toBeTruthy()
    })
  })

  describe('standings', () => {
    it("shows every seat's standing on its pill once a round is decided", async () => {
      store.dispatch(roundActions.addPnpPlayer())
      winRound()
      const screen = await renderLoadout()

      expect(screen.getByLabelText('Player 2: 1 of 1 solved').props.children).toBe('1/1')
      expect(screen.getByLabelText('Player 1: 0 of 0 solved').props.children).toBe('0/0')
      expect(screen.getByLabelText('Player 3: 0 of 0 solved')).toBeTruthy()
    })

    it("names a profile's badge from the roster", async () => {
      store.dispatch(profilesActions.setAll([BOB]))
      seat('p2', BOB)
      winRound()
      store.dispatch(profilesActions.update({ id: BOB.id, patch: { name: 'Bobby' } }))
      const screen = await renderLoadout()

      expect(screen.getByLabelText('Bobby: 1 of 1 solved')).toBeTruthy()
    })
  })

  describe('where the words come from', () => {
    // Written words are drawn in art too, so the art row stays when the difficulty's pill goes.
    // A line saying how writing plays holds Difficulty's place, so the switch moves nothing.
    it('starts on the players writing, with the art row and Keep Each Word, and no packs or difficulty', async () => {
      const screen = await renderLoadout()

      expect(session().source).toBe('write')
      expect(screen.getByLabelText('Classic art')).toBeTruthy()
      expect(screen.getByText('Keep Each Word')).toBeTruthy()
      expect(screen.getByText('Players take turns writing words for each other.')).toBeTruthy()
      expect(screen.queryByTestId('packs-card')).toBeNull()
      expect(screen.queryByLabelText('DIFFICULTY, ANY')).toBeNull()
    })

    it("switches to the packs, showing the focused player's difficulty and packs, and back, kept with the table", async () => {
      const screen = await renderLoadout()

      await fireEvent.press(screen.getByText('Packs'))

      expect(session().source).toBe('packs')
      expect(screen.getByLabelText('DIFFICULTY, ANY')).toBeTruthy()
      expect(screen.getByText(`All ${MANIFEST.length} packs`)).toBeTruthy()
      expect(screen.queryByText('Keep Each Word')).toBeNull()
      expect(screen.queryByText('Players take turns writing words for each other.')).toBeNull()

      await fireEvent.press(screen.getByText('Write-In'))
      expect(session().source).toBe('write')
      expect(screen.getByText('Keep Each Word')).toBeTruthy()
    })

    // The standings are the seat's, whichever way it played, and a written word left waiting stays for
    // when the players write again.
    it('carries the standings on through a switch of word source, leaving a written word waiting as it was', async () => {
      store.dispatch(roundActions.addPnpPlayer())
      winRound()
      putWordInPlay()
      store.dispatch(roundActions.savePnpProgress({ guessedLetters: ['C'], hinted: [], clueAt: null }))
      const written = store.getState().round.pnp
      const screen = await renderLoadout()

      await fireEvent.press(screen.getByText('Packs'))
      expect(screen.getByLabelText('Player 2: 1 of 1 solved')).toBeTruthy()
      await fireEvent.press(ready(screen))
      expect(session().turnId).toBe('p1')
      expect({ ...store.getState().round.pnp, session: undefined }).toEqual({ ...written, session: undefined })

      await fireEvent.press(screen.getByText('Write-In'))
      await fireEvent.press(ready(screen))
      expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play/[game]', params: { game: 'hangman', mode: 'pnp' } })
      expect({ ...store.getState().round.pnp, session: undefined }).toEqual({ ...written, session: undefined })
    })
  })

  // The table on the packs takes turns (utils/packTurns.ts): Ready plays the turn under way or starts
  // the next, whose board is the game screen's (PackTurns.test.tsx).
  describe('Ready on the packs', () => {
    const SOLO_FROM_PNP = { pathname: '/play/[game]', params: { game: 'hangman', mode: 'solo', door: 'pnp' } }

    beforeEach(() => {
      store.dispatch(roundActions.setPnpSource('packs'))
    })

    it('starts the first turn with the first seat, whoever the page shows, on the solo game from this door', async () => {
      store.dispatch(profilesActions.setAll([ALICE]))
      seat('p2', ALICE)
      store.dispatch(roundActions.focusPnpSeat('p2'))
      const screen = await renderLoadout()

      await fireEvent.press(ready(screen))

      expect(session()).toMatchObject({ turnId: 'p1', recordedTurnRound: null })
      expect(router.push).toHaveBeenCalledWith(SOLO_FROM_PNP)
      // The turn's round is the game screen's to put up, and the written word's round is left alone.
      expect(selectSoloRound(store.getState().round, ALICE.id).puzzle).toBeNull()
      expect(store.getState().round.pnp.phase).toBeNull()
    })

    it("continues the turn under way, by its player's name", async () => {
      store.dispatch(profilesActions.setAll([ALICE]))
      seat('p1', ALICE)
      store.dispatch(roundActions.startPackTurn())
      store.dispatch(roundActions.focusPnpSeat('p2'))
      const screen = await renderLoadout()

      await fireEvent.press(ready(screen))

      expect(session()).toMatchObject({ turnId: 'p1', recordedTurnRound: null })
      expect(router.push).toHaveBeenCalledWith(SOLO_FROM_PNP)
    })

    it('starts the next turn once the last one is counted, the fair pick after it', async () => {
      store.dispatch(profilesActions.setAll([ALICE]))
      seat('p1', ALICE)
      store.dispatch(roundActions.addPnpPlayer())
      store.dispatch(roundActions.startPackTurn())
      store.dispatch(roundActions.startSolo({ playerKey: ALICE.id, puzzle: CAT }))
      store.dispatch(roundActions.saveSoloProgress({ playerKey: ALICE.id, guessedLetters: ['C', 'A', 'T'], hinted: [], clueAt: null }))
      store.dispatch(roundActions.recordPackTurn({ playerKey: ALICE.id, roundId: 1, result: 'win' }))
      const screen = await renderLoadout()

      // Counted into the seat's badge, as a written word is.
      expect(screen.getByLabelText('Alice: 1 of 1 solved')).toBeTruthy()
      await fireEvent.press(ready(screen))

      expect(session()).toMatchObject({ turnId: 'p2', recordedTurnRound: null })
      expect(screen.getByLabelText('New session')).toBeTruthy()
    })

    // Their page says why (the packs card), and Ready is off on it.
    it("shows the page as the turn's player's when they have nothing to draw from, rather than playing", async () => {
      store.dispatch(profilesActions.setAll([BOB]))
      seat('p1', BOB)
      store.dispatch(playerSettingsActions.setPackKeys({ playerKey: BOB.id, packKeys: [] }))
      store.dispatch(roundActions.focusPnpSeat('p2'))
      const screen = await renderLoadout()
      expect(screen.getByTestId('ready-holder').props.accessibilityState?.disabled).toBe(false)

      await fireEvent.press(ready(screen))

      expect(router.push).not.toHaveBeenCalled()
      expect(session()).toMatchObject({ focusedId: 'p1', turnId: null })
      expect(active()).toBe(BOB.id)
      expect(screen.getByText('Choose at least one pack to play.')).toBeTruthy()
      expect(screen.getByTestId('ready-holder').props.accessibilityState?.disabled).toBe(true)
    })

    // Every puzzle comes by turns, from each player's own selection: Choose Packs' pack browser only
    // browses here.
    it("browses a pack's puzzles without playing from them", async () => {
      const screen = await renderLoadout()

      await fireEvent.press(screen.getByLabelText(/ packs\. /))
      await fireEvent.press(within(screen.getByTestId('packs-screen-panel')).getByLabelText(`View ${MANIFEST[0].label} contents`))

      const browser = within(screen.getByTestId('pack-puzzles-panel'))
      expect(browser.getByText('Only This Pack')).toBeTruthy()
      expect(browser.queryByText('Play This Pack')).toBeNull()
    })
  })

  // Each seat's picker: who sits there, a guest or a profile.
  describe('seating profiles', () => {
    beforeEach(() => {
      store.dispatch(profilesActions.setAll([ALICE, BOB]))
    })

    // The focused seat's pill opens its picker; any other needs focusing first.
    const pick = async (screen: Screen, seatName: string, row: string) => {
      if (!screen.queryByText('Manage')) await fireEvent.press(pill(screen, seatName))
      if (!screen.queryByText('Manage')) await fireEvent.press(pill(screen, seatName))
      await fireEvent.press(screen.getByText(row))
    }

    it('lists Guest, every profile, then Manage', async () => {
      const screen = await renderLoadout()

      await fireEvent.press(pill(screen, 'Player 1'))

      expect(screen.getByText('Guest')).toBeTruthy()
      expect(screen.getByText('Alice')).toBeTruthy()
      expect(screen.getByText('Bob')).toBeTruthy()
      expect(screen.getByText('Manage')).toBeTruthy()
    })

    it("seats a profile under its own name and chip, keeping the seat's turn, and the focused seat's player is the page's at once", async () => {
      const screen = await renderLoadout()

      await pick(screen, 'Player 1', 'Alice')

      expect(session().players[0]).toEqual({ id: 'p1', name: 'Alice', profileId: ALICE.id })
      expect(session()).toMatchObject({ writerId: 'p1', guesserId: 'p2' })
      expect(pill(screen, 'Alice')).toBeTruthy()
      expect(screen.getByText('AL')).toBeTruthy()
      expect(active()).toBe(ALICE.id)
      // The popover closed with the pick.
      expect(screen.queryByText('Manage')).toBeNull()
    })

    it('sits a profile in one seat at most', async () => {
      seat('p2', ALICE)
      const screen = await renderLoadout()

      await pick(screen, 'Player 1', 'Alice')

      expect(session().players.map((player) => player.profileId)).toEqual([null, ALICE.id])
      // Still open: a taken profile's row does nothing.
      expect(screen.getByText('Manage')).toBeTruthy()
    })

    it("hands a seat back to a guest from Guest, under its own seat's Player N", async () => {
      seat('p2', BOB)
      const screen = await renderLoadout()

      await pick(screen, 'Bob', 'Guest')

      expect(session().players[1]).toEqual({ id: 'p2', name: 'Player 2', profileId: null })
      expect(pill(screen, 'Player 2')).toBeTruthy()
    })

    // A seat's standing belongs to the seat: whoever sits there next carries it on.
    it('asks before switching who sits in a seat with a standing, saying who takes it over, and keeps it on Cancel', async () => {
      winRound()
      const screen = await renderLoadout()

      await pick(screen, 'Player 2', 'Bob')

      expect(screen.getByText('Switch to Bob?')).toBeTruthy()
      expect(screen.getByText("Bob takes over Player 2's standing this session: 1 of 1 solved.")).toBeTruthy()
      expect(session().players[1].profileId).toBeNull()

      await fireEvent.press(screen.getByText('Cancel'))
      await waitFor(() => expect(screen.queryByText('Switch to Bob?')).toBeNull())
      expect(session().players[1].profileId).toBeNull()

      await pick(screen, 'Player 2', 'Bob')
      await fireEvent.press(screen.getByText('Switch'))

      expect(session().players[1]).toEqual({ id: 'p2', name: 'Bob', profileId: BOB.id })
      expect(session().standings).toEqual({ p2: { played: 1, wins: 1 } })
      expect(active()).toBe(BOB.id)
    })

    it("names the seat's guest in the confirm when handing a seat with a standing back to a guest", async () => {
      seat('p2', BOB)
      winRound()
      const screen = await renderLoadout()

      await pick(screen, 'Bob', 'Guest')

      expect(screen.getByText('Switch to Player 2?')).toBeTruthy()
      expect(screen.getByText("Player 2 takes over Bob's standing this session: 1 of 1 solved.")).toBeTruthy()
    })

    it('switches a seat that has played nothing straight away', async () => {
      winRound()
      const screen = await renderLoadout()

      await pick(screen, 'Player 1', 'Alice')

      expect(screen.queryByText('Switch to Alice?')).toBeNull()
      expect(session().players[0].profileId).toBe(ALICE.id)
    })

    it('opens the Profiles screen from Manage', async () => {
      const screen = await renderLoadout()

      await pick(screen, 'Player 1', 'Manage')

      expect(router.push).toHaveBeenCalledWith({ pathname: '/profiles', params: { seat: '1' } })
      expect(screen.queryByText('Manage')).toBeNull()
    })

    // A tap on another seat while the menu is open only closes it, as anywhere else on the page (Jay, 2026-12-10):
    // the other seats take no touches then, and the seats' group closes the menu on what reaches it.
    it('closes on a press away, a press on another seat included, which shows that seat only once closed', async () => {
      const screen = await renderLoadout()
      await fireEvent.press(pill(screen, 'Player 1'))

      await fireEvent.press(screen.getAllByLabelText('Dismiss').at(-1)!)
      expect(screen.queryByText('Manage')).toBeNull()

      await fireEvent.press(pill(screen, 'Player 1'))
      expect(screen.getByTestId('seat-slot-p2').props.pointerEvents).toBe('none')
      await fireEvent(screen.getByTestId('table-seats-block'), 'responderRelease')
      expect(screen.queryByText('Manage')).toBeNull()
      expect(session().focusedId).toBe('p1')

      await fireEvent.press(pill(screen, 'Player 2'))
      expect(session().focusedId).toBe('p2')
    })

    it('closes an open seat picker on Android back first, then leaves back to the router', async () => {
      const screen = await renderLoadout()
      await fireEvent.press(pill(screen, 'Player 1'))

      expect(await pressBack()).toBe(true)
      expect(screen.queryByText('Manage')).toBeNull()

      expect(await pressBack()).toBe(false)
    })

    it('cancels the switch confirm on Android back, leaving the seat as it was', async () => {
      winRound()
      const screen = await renderLoadout()
      await pick(screen, 'Player 2', 'Bob')

      await pressBack()

      await waitFor(() => expect(screen.queryByText('Switch to Bob?')).toBeNull())
      expect(session().players[1].profileId).toBeNull()
      expect(router.replace).not.toHaveBeenCalled()
    })
  })
})
