import { defaultColors } from '@rific/auto-paper'
import type { Profile } from '@tastic/profile'
import { colorDistance } from '@tastic/shell'

import { DEFAULT_HARMONY, type PlayerThemeState } from '@/redux/playerThemeSlice'
import { initialRoundState, type RoundState } from '@/redux/roundSlice'
import { pickGuestSeatColors } from '@/utils/guestSeats'
import { GUEST_PLAYER_KEY, guestSeatKey } from '@/utils/players'
import { createDefaultPnpSession, type PnpPlayer } from '@/utils/pnpSession'

const swatch = (label: string) => defaultColors.find((color) => color.label === label)!.value
const RED = swatch('Red')
const CORAL = swatch('Coral')
const ORANGE = swatch('Orange')
const AMBER = swatch('Amber')
const CYAN = swatch('Cyan')
const SKY = swatch('Sky')
const YELLOW = swatch('Yellow')
const INDIGO = swatch('Indigo')
const DEEP_PURPLE = swatch('Deep Purple')
const MAGENTA = swatch('Magenta')

const ALICE: Profile = { id: 'profile-a', name: 'Alice', color: RED, tag: 'AL', createdAt: 1, updatedAt: 1 }

// A table of these seats, in order (a profile's seat by its profile).
const tableOf = (players: PnpPlayer[]): Pick<RoundState, 'pnp'> => ({ pnp: { ...initialRoundState.pnp, session: { ...createDefaultPnpSession(), players } } })
const guest = (id: string): PnpPlayer => ({ id, name: 'Player', profileId: null })
const profileSeat = (id: string, profile: Profile): PnpPlayer => ({ id, name: profile.name, profileId: profile.id })

const pick = (players: PnpPlayer[], { profiles = [] as Profile[], playerTheme = {} as PlayerThemeState } = {}) => pickGuestSeatColors({ round: tableOf(players), profiles, playerTheme })

describe('pickGuestSeatColors', () => {
  // Spaced by how unlike they look (the shell's colorDistance), not taken in order: Coral beside Red read as
  // one color on a chip, and spacing by hue alone gave two greens. Seat 1's guest is Single Player's, never
  // given colors here: with none kept yet, their pill's first swatch.
  it("starts each guest seat after the first on the swatch most unlike the rest, seat 1's (Single Player's guest's) first swatch included, in the default harmony", () => {
    expect(pick([guest('p1'), guest('p2'), guest('p3')])).toEqual([
      { playerKey: guestSeatKey('p2'), theme: { color: SKY, harmony: DEFAULT_HARMONY } },
      { playerKey: guestSeatKey('p3'), theme: { color: YELLOW, harmony: DEFAULT_HARMONY } }
    ])
  })

  it("spaces the others from the colors Single Player's guest has, at seat 1", () => {
    const playerTheme: PlayerThemeState = { [GUEST_PLAYER_KEY]: { color: CYAN, harmony: 'triadic' } }

    expect(pick([guest('p1'), guest('p2')], { playerTheme })).toEqual([{ playerKey: guestSeatKey('p2'), theme: { color: MAGENTA, harmony: DEFAULT_HARMONY } }])
  })

  // Jay, 2026-12-13: by hue, seats 3 and 6 were Lime and Emerald, 0.09 apart, which read as one green. Now the
  // nearest pair is about 0.15 apart, the gap the shell keeps its CPUs' colors (CPU_COLOR_GAP).
  it('gives a full table of eight guests eight colors, the nearest two still far apart', () => {
    const colors = [RED, ...pick(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'].map(guest)).map((picked) => picked.theme.color as string)]

    expect(colors.map((color) => defaultColors.find((swatch) => swatch.value === color)!.label)).toEqual(['Red', 'Sky', 'Yellow', 'Magenta', 'Indigo', 'Emerald', 'Amber', 'Violet'])
    for (const [index, color] of colors.entries()) for (const other of colors.slice(index + 1)) expect(colorDistance(color, other)).toBeGreaterThan(0.14)
  })

  it('skips the colors a seated profile and another guest seat are showing', () => {
    const playerTheme: PlayerThemeState = { [guestSeatKey('p2')]: { color: CORAL.toUpperCase(), harmony: 'triadic' } }

    expect(pick([profileSeat('p1', ALICE), guest('p2'), guest('p3')], { profiles: [ALICE], playerTheme })).toEqual([{ playerKey: guestSeatKey('p3'), theme: { color: SKY, harmony: DEFAULT_HARMONY } }])
  })

  // A profile shows their Hangman pick while their profile keeps the color it was picked against.
  it("skips a profile's Hangman pick rather than their profile's color", () => {
    const playerTheme: PlayerThemeState = { [ALICE.id]: { color: ORANGE, harmony: 'triadic', profileColor: ALICE.color } }

    expect(pick([profileSeat('p1', ALICE), guest('p2')], { profiles: [ALICE], playerTheme })).toEqual([{ playerKey: guestSeatKey('p2'), theme: { color: INDIGO, harmony: DEFAULT_HARMONY } }])
  })

  // A profile's seat keeps its own guest's colors for when the seat is handed back (seat 1's guest is
  // Single Player's), but they aren't showing.
  it('ignores the guest of a seat a profile sits in', () => {
    const playerTheme: PlayerThemeState = { [GUEST_PLAYER_KEY]: { color: RED, harmony: 'triadic' }, [guestSeatKey('p4')]: { color: CORAL, harmony: 'triadic' } }

    expect(pick([profileSeat('p1', { ...ALICE, color: AMBER }), guest('p2'), guest('p3')], { profiles: [{ ...ALICE, color: AMBER }], playerTheme })).toEqual([
      { playerKey: guestSeatKey('p2'), theme: { color: DEEP_PURPLE, harmony: DEFAULT_HARMONY } },
      { playerKey: guestSeatKey('p3'), theme: { color: CYAN, harmony: DEFAULT_HARMONY } }
    ])
  })

  // A seat whose profile has just left the roster plays as its own guest.
  it("colors a seat whose profile isn't on the roster as its own guest's", () => {
    expect(pick([guest('p1'), profileSeat('p2', ALICE), guest('p3')])).toEqual([
      { playerKey: guestSeatKey('p2'), theme: { color: SKY, harmony: DEFAULT_HARMONY } },
      { playerKey: guestSeatKey('p3'), theme: { color: YELLOW, harmony: DEFAULT_HARMONY } }
    ])
  })

  it('picks nothing when every seat already has colors', () => {
    const playerTheme: PlayerThemeState = { [guestSeatKey('p1')]: { color: RED, harmony: 'triadic' }, [guestSeatKey('p2')]: { color: { primary: RED, secondary: CORAL, tertiary: ORANGE }, harmony: 'triadic' } }

    expect(pick([guest('p1'), guest('p2')], { playerTheme })).toEqual([])
  })
})
