import { defaultColors, getOklch, resolveSeedColor } from '@rific/auto-paper'
import type { Profile } from '@tastic/profile'
import { colorDistance } from '@tastic/shell'

import { DEFAULT_HARMONY, type PlayerThemeEntry, type PlayerThemeState, resolvePlayerTheme } from '@/redux/playerThemeSlice'
import type { RoundState } from '@/redux/roundSlice'

import { guestSeatKey, type PlayerKey, playerKeyFor } from './players'
import { seatPlayer } from './pnpSession'

// Each Pass & Play guest seat is a player of its own (utils/players.ts' guestSeatKey), and a table of
// guests should be told apart at a glance (Jay, 2026-10-18): so a guest seat starts on a color of its
// own, the auto-paper swatch that looks farthest from every color the table is showing (a seated
// profile's colors, as resolvePlayerTheme has them, or another guest seat's), in the default harmony.
// Taking the next swatch in order put Coral beside Red, which read as the same color on a chip. "Looks
// farthest" is the shell's measure (colorDistance, OKLab, as its table's later seats are picked; Jay,
// 2026-12-13): spacing by hue alone gave a table of guests two greens, Lime at seat 3 and Emerald at 6,
// since hue ignores how light and how vivid a color is. Its art, difficulty and packs start at the defaults (no playerSettings entry: the default
// art, Any and every pack). A guest seat is given its colors the first time it's shown (the Pass & Play
// page, see LoadoutScreen) or made the active player (useProfiles' selectPlayer), whichever comes
// first, so a new seat and one in a table stored before guest seats had colors are treated alike.
// Seat 1's guest is Single Player's (players.ts' SINGLE_PLAYER_SEAT_ID): their own colors count like
// any seat's, and they're never given new ones (they have some from the first launch: Theme's
// PlayerThemeSync files the colors on screen as the active player's).

export type GuestSeatColor = { playerKey: PlayerKey; theme: PlayerThemeEntry }

type ColorState = { round: Pick<RoundState, 'pnp'>; profiles: readonly Profile[]; playerTheme: PlayerThemeState }

const colorKey = (color: string): string => color.toLowerCase()

// A swatch this gray (Brown, Taupe, Blue Grey) is only a guest's color once every colorful one is taken,
// as the shell's seats leave them out (its furthestSwatch).
const MIN_CHROMA = 0.08

// The free swatch that looks farthest from every color shown (ties to the earlier swatch), so the first
// guest is the first swatch (Hangman's own red) and each after it is as unlike the rest as a swatch can be.
const pickSpacedSwatch = (shown: ReadonlySet<string>): string => {
  const clearance = (color: string): number => Math.min(Infinity, ...[...shown].map((other) => colorDistance(color, other)))
  let best: string | null = null
  let bestClearance = -1
  for (const swatch of defaultColors) {
    if (shown.has(colorKey(swatch.value))) continue
    if ((getOklch(swatch.value)?.c ?? 0) < MIN_CHROMA) continue
    const apart = clearance(swatch.value)
    if (apart > bestClearance) {
      best = swatch.value
      bestClearance = apart
    }
  }
  return best ?? defaultColors.find((swatch) => !shown.has(colorKey(swatch.value)))?.value ?? defaultColors[0].value
}

// The colors every guest seat at the table with none kept yet should start on, in seat order (each one
// taken counts as shown for the seats after it). Empty when every seat already has colors.
export const pickGuestSeatColors = ({ round, profiles, playerTheme }: ColorState): GuestSeatColor[] => {
  const shown = new Set<string>()
  const uncolored: string[] = []
  for (const seat of round.pnp.session.players) {
    const { profileId, seatId } = seatPlayer(seat, profiles)
    const profileColor = profileId ? (profiles.find((profile) => profile.id === profileId)?.color ?? null) : null
    // A profile always has colors to show (its own at least); only a guest seat can have none yet.
    const colors = resolvePlayerTheme(playerTheme[playerKeyFor(profileId, seatId)], profileColor)
    if (colors) shown.add(colorKey(resolveSeedColor(colors.color)))
    else if (seatId) uncolored.push(seatId)
    // Seat 1's guest, Single Player's, with nothing kept yet shows the first swatch, as its pill does.
    else if (!profileId) shown.add(colorKey(defaultColors[0].value))
  }
  return uncolored.map((seatId) => {
    // Eight seats at most, among twenty swatches, so one is always free; the first is the fallback anyway.
    const color = pickSpacedSwatch(shown)
    shown.add(colorKey(color))
    return { playerKey: guestSeatKey(seatId), theme: { color, harmony: DEFAULT_HARMONY } }
  })
}
