import type { Profile } from '@tastic/profile'
import { useProfiles as useShellProfiles } from '@tastic/shell'
import { useEffect, useMemo, useRef } from 'react'
import { useDispatch, useSelector, useStore } from 'react-redux'

import { activePlayerActions } from '@/redux/activePlayerSlice'
import { roundActions } from '@/redux/roundSlice'
import type { AppDispatch, RootState } from '@/redux/store'
import { getFocusedSeat } from '@/utils/pnpSession'

import { usePlayerData } from './usePlayerData'

export type ProfilesActions = {
  // Who is playing: a profile, a Pass & Play guest seat's guest, or Single Player's guest.
  selectPlayer: (profileId: string | null, seatId?: string | null) => void
}

// The fleet's shared roster, which the shell keeps in step with the other games (its ProfilesProvider).
export const useProfiles = (): Profile[] => useSelector((state: RootState) => state.profiles)

export const selectProfile = (state: RootState, profileId: string | null): Profile | null => (profileId ? (state.profiles.find((profile) => profile.id === profileId) ?? null) : null)

export const useActiveProfile = (): Profile | null => useSelector((state: RootState) => selectProfile(state, state.activePlayer.profileId))

export const useProfilesActions = (): ProfilesActions => {
  const dispatch = useDispatch<AppDispatch>()
  const { colorGuestSeats } = usePlayerData()
  return useMemo(
    () => ({
      // A guest seat is given its starting colors first, so Theme's PlayerThemeSync never files the
      // colors already on screen as the seat's own.
      selectPlayer: (profileId, seatId = null) => {
        if (!profileId && seatId) colorGuestSeats()
        dispatch(activePlayerActions.setActivePlayer(profileId, seatId))
      }
    }),
    [dispatch, colorGuestSeats]
  )
}

// The shell's seat 1 is whoever is playing here. Its Settings' Profile row (Home's and the setup pages')
// names seat 1's profile and opens their Edit Profile, or Profiles while a guest plays; AlphaTastic keeps
// who's playing in its own activePlayer slice (a profile or one of several guests), so the profile is
// mirrored into the shell's selection, and any guest is its Guest (null). Home's seat colors come back
// through the pack's seatTheme, which keeps what's on screen.
//
// It runs the other way once: a profile made from Settings' Profiles row, or from a seat's Manage, is
// picked for the shell's seat 1 (its EditProfileRoute, since 0.19), and here becomes the one playing, in
// the table's shown seat (Jay, 2026-12-13: "become the one playing, and sit in the seat shown"; mirroring
// one way had put whoever played before straight back). A seat that has played this session is taken
// over without the switch confirm a seat's own picker asks: the player made the profile to sit there.
export const ShellSeatOne = (): null => {
  const dispatch = useDispatch<AppDispatch>()
  const store = useStore<RootState>()
  const { selectPlayer } = useProfilesActions()
  const { lastSelected, selectProfile: selectShellProfile } = useShellProfiles()
  const profileId = useSelector((state: RootState) => state.activePlayer.profileId)
  const seatOne = lastSelected[1] ?? null
  const shellSeatRef = useRef(seatOne)
  useEffect(() => {
    const shellMoved = seatOne !== shellSeatRef.current
    shellSeatRef.current = seatOne
    if (seatOne === profileId) return
    const picked = shellMoved ? selectProfile(store.getState(), seatOne) : null
    if (picked) {
      const seat = getFocusedSeat(store.getState().round.pnp.session)
      dispatch(roundActions.setPnpSeatProfile({ id: seat.id, profile: { id: picked.id, name: picked.name } }))
      selectPlayer(picked.id)
      return
    }
    selectShellProfile(1, profileId)
  }, [profileId, seatOne, store, dispatch, selectPlayer, selectShellProfile])
  return null
}

// A profile deleted on the Profiles screen here or in another game is forgotten: their settings, colors,
// waiting round, stats and unlocked puzzles go, and any Pass & Play seat they held becomes a guest's. Only
// on the shell's word that it was deleted (Jay, 2026-12-27): one that's just missing from the roster gives
// up its seat and stops playing, and keeps the rest, since a missing or empty shared roster reads as no
// profiles at all. Waits for the shell's launch reconcile, so a roster still being read moves nobody.
export const PlayerRoster = (): null => {
  const store = useStore<RootState>()
  const { loaded, deletedProfileIds } = useShellProfiles()
  const dispatch = useDispatch()
  const roster = useProfiles()
  const { forgetPlayer, clearLeftGuestSeats } = usePlayerData()
  const forgottenRef = useRef(new Set<string>())

  useEffect(() => {
    void clearLeftGuestSeats()
  }, [clearLeftGuestSeats])

  useEffect(() => {
    if (!loaded) return
    for (const profileId of deletedProfileIds) {
      if (forgottenRef.current.has(profileId)) continue
      forgottenRef.current.add(profileId)
      void forgetPlayer(profileId)
    }
    const state = store.getState()
    const kept = new Set(roster.map((profile) => profile.id))
    if (state.activePlayer.profileId && !kept.has(state.activePlayer.profileId)) dispatch(activePlayerActions.setActivePlayer(null))
    for (const { profileId } of state.round.pnp.session.players) if (profileId && !kept.has(profileId)) dispatch(roundActions.clearPnpProfile(profileId))
  }, [loaded, roster, deletedProfileIds, store, dispatch, forgetPlayer])

  return null
}
