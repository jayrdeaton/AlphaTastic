import { defaultColors, resolveSeedColor, useThemeSettings } from '@rific/auto-paper'
import type { TableSeatEntry, TableSource } from '@tastic/shell'
import { useIsFocused } from 'expo-router'
import { type ReactNode, useCallback, useEffect, useMemo } from 'react'
import { useDispatch, useSelector, useStore } from 'react-redux'

import { HarmonySwatches } from '@/components/PlayerSwatches'
import { DEFAULT_HARMONY, type PlayerTheme, resolvePlayerTheme } from '@/redux/playerThemeSlice'
import { roundActions } from '@/redux/roundSlice'
import type { RootState } from '@/redux/store'
import { getSeatPlayer, getSeatPlayerKey } from '@/utils/packTurns'
import { playerKeyFor } from '@/utils/players'
import { getFocusedSeat, seatPlayer } from '@/utils/pnpSession'

import { usePlayerData } from './usePlayerData'
import { selectProfile, useProfilesActions } from './useProfiles'

// The colors a seat that isn't the active player's is drawn in when nothing is kept for its player yet:
// auto-paper's first swatch, the app's own starting red. Only for a moment: the page gives every guest seat
// colors of its own as it's shown (utils/guestSeats.ts).
const FALLBACK_SEAT_COLORS: PlayerTheme = { color: defaultColors[0].value, harmony: DEFAULT_HARMONY }

// Makes the table's focused seat's player the active one, unless they already are: its profile while the
// roster has it, otherwise the seat's own guest (pnpSession's seatPlayer), each guest seat a player of its
// own.
export const useActivateFocusedSeat = (): (() => void) => {
  const store = useStore<RootState>()
  const { selectPlayer } = useProfilesActions()
  return useCallback(() => {
    const state = store.getState()
    const player = getSeatPlayer(state, getFocusedSeat(state.round.pnp.session).id)
    const { profileId, seatId } = state.activePlayer
    if (player && playerKeyFor(profileId, seatId) !== playerKeyFor(player.profileId, player.seatId)) selectPlayer(player.profileId, player.seatId)
  }, [store, selectPlayer])
}

// The Pass & Play table as the shell's setup page draws it (pack.useTable): AlphaTastic keeps its own, the
// round slice's pnp.session, since each player there has their own art, packs, difficulty, colors and stats,
// and a session's standings and pack turns go by seat. Every seat is a player: its profile while the roster
// has it, else its own guest (utils/players.ts' guestSeatKey), seat 1's being the device's guest.
//
// A seat's color is its player's: the active player's is the live theme's seed (the focused seat is always
// the active player on the setup page), anyone else's their kept pick or their profile's color
// (resolvePlayerTheme). Each seat's menus are drawn in its player's harmony (wrapSeat), so the color page
// previews the palette each color would give them.
export const useAlphaTable = (): TableSource => {
  const dispatch = useDispatch()
  const store = useStore<RootState>()
  const session = useSelector((state: RootState) => state.round.pnp.session)
  const profiles = useSelector((state: RootState) => state.profiles)
  const playerTheme = useSelector((state: RootState) => state.playerTheme)
  const activeKey = useSelector((state: RootState) => playerKeyFor(state.activePlayer.profileId, state.activePlayer.seatId))
  const { settings, set } = useThemeSettings()
  const { forgetGuestSeat } = usePlayerData()
  const activateFocusedSeat = useActivateFocusedSeat()

  // Each seat's player's colors, by seat id: the live theme's for the active player.
  const themes = useMemo(
    () =>
      Object.fromEntries(
        session.players.map((seat) => {
          const player = seatPlayer(seat, profiles)
          const key = playerKeyFor(player.profileId, player.seatId)
          if (key === activeKey) return [seat.id, { color: resolveSeedColor(settings.color), harmony: settings.harmony }]
          const profile = player.profileId ? profiles.find((each) => each.id === player.profileId) : undefined
          return [seat.id, resolvePlayerTheme(playerTheme[key], profile?.color ?? null) ?? FALLBACK_SEAT_COLORS]
        })
      ) as Record<string, PlayerTheme>,
    [session.players, profiles, playerTheme, activeKey, settings.color, settings.harmony]
  )

  const seats = useMemo(
    () =>
      session.players.map((seat): TableSeatEntry => ({
        id: seat.id,
        // A profile that has left the roster plays as the seat's guest until it's forgotten.
        profileId: seatPlayer(seat, profiles).profileId,
        color: resolveSeedColor(themes[seat.id]?.color ?? FALLBACK_SEAT_COLORS.color)
      })),
    [session.players, profiles, themes]
  )

  const focus = useCallback(
    (id: string) => {
      dispatch(roundActions.focusPnpSeat(id))
      activateFocusedSeat()
    },
    [dispatch, activateFocusedSeat]
  )
  const add = useCallback(() => dispatch(roundActions.addPnpPlayer()), [dispatch])
  // What the seat's own guest kept (their art, colors, packs, waiting round and unlocked puzzles) goes with
  // the seat once it has really left (removePnpPlayer keeps one seat), and the focus moves on with it.
  const remove = useCallback(
    (id: string) => {
      dispatch(roundActions.removePnpPlayer(id))
      if (store.getState().round.pnp.session.players.some((player) => player.id === id)) return
      activateFocusedSeat()
      void forgetGuestSeat(id)
    },
    [dispatch, store, activateFocusedSeat, forgetGuestSeat]
  )
  // Everything kept by seat goes with it, its guest's things included.
  const reorder = useCallback((ids: readonly string[]) => dispatch(roundActions.reorderPnpPlayers([...ids])), [dispatch])
  // Who sits in a seat; the focused seat's new player is the active one at once.
  const seatProfile = useCallback(
    (id: string, profileId: string | null) => {
      const profile = profileId ? selectProfile(store.getState(), profileId) : undefined
      dispatch(roundActions.setPnpSeatProfile({ id, profile: profile ? { id: profile.id, name: profile.name } : null }))
      activateFocusedSeat()
    },
    [store, dispatch, activateFocusedSeat]
  )
  // Only the focused seat opens its menu, and it's the active player, so a color picked there is the live
  // theme's, which Theme's PlayerThemeSync files as theirs.
  const setColor = useCallback(
    (id: string, color: string) => {
      const state = store.getState()
      if (getSeatPlayerKey(state, id) === playerKeyFor(state.activePlayer.profileId, state.activePlayer.seatId)) set({ color })
    },
    [store, set]
  )
  const wrapSeat = useCallback((id: string, button: ReactNode) => <HarmonySwatches harmony={themes[id]?.harmony ?? DEFAULT_HARMONY}>{button}</HarmonySwatches>, [themes])

  return useMemo(() => ({ seats, focusedId: getFocusedSeat(session).id, add, remove, reorder, focus, seatProfile, setColor, wrapSeat }), [seats, session, add, remove, reorder, focus, seatProfile, setColor, wrapSeat])
}

// What every AlphaTastic setup page does with the table while it's the one showing: each guest seat is
// given colors of its own as it's first shown (utils/guestSeats.ts), and the focused seat's player is the
// active one, every time the page is shown (whoever a game, a share link or another page left playing) and
// whenever who plays for it changes from outside (a seated profile forgotten because another game deleted
// it leaves the seat its own guest's).
//
// A table of one is whoever is playing, though: a player picked on another game's setup page takes the seat
// (a profile, or back to the seat's guest for a guest), as 1 Player's page showed them, rather than the seat
// taking the page back.
export const useTableFocus = (): void => {
  const dispatch = useDispatch()
  const store = useStore<RootState>()
  const isFocused = useIsFocused()
  const { colorGuestSeats } = usePlayerData()
  const activateFocusedSeat = useActivateFocusedSeat()
  const players = useSelector((state: RootState) => state.round.pnp.session.players)
  useEffect(() => {
    colorGuestSeats()
  }, [players, colorGuestSeats])

  const seatActivePlayer = useCallback(() => {
    const state = store.getState()
    const { players: seats } = state.round.pnp.session
    if (seats.length !== 1) return
    const [seat] = seats
    const active = selectProfile(state, state.activePlayer.profileId)
    if (active && active.id !== seat.profileId) dispatch(roundActions.setPnpSeatProfile({ id: seat.id, profile: { id: active.id, name: active.name } }))
    else if (state.activePlayer.profileId === null && seat.profileId !== null) dispatch(roundActions.setPnpSeatProfile({ id: seat.id, profile: null }))
  }, [store, dispatch])
  const focusedSeatKey = useSelector((state: RootState) => getSeatPlayerKey(state, getFocusedSeat(state.round.pnp.session).id))
  useEffect(() => {
    if (!isFocused) return
    seatActivePlayer()
    activateFocusedSeat()
  }, [isFocused, focusedSeatKey, seatActivePlayer, activateFocusedSeat])
}
