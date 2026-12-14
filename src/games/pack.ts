import type { PackDefinition } from '@tastic/shell'
import type { Href } from 'expo-router'

import { BoardBackground } from '@/components/BoardBackground'
import { HangmanAchievementList, statsReset } from '@/components/HangmanStats'
import { HowToPlay } from '@/components/HowToPlay'
import { PackHero } from '@/components/PackHero'
import { PackProviders, PackToaster, useFeedbackSounds, useScreenOptions } from '@/components/PackRoot'
import { SettingsSections } from '@/components/SettingsSections'
import { HANGMAN_GAME_ID, isPuzzleGameId } from '@/constants/games'
import { release } from '@/constants/release'
import { labelType, TITLE_FONTS, titleType } from '@/constants/typography'
import { hangman } from '@/games/hangman'
import { cryptogram, jumble, wordSearch } from '@/games/puzzleGames'
import { useActivePlayer } from '@/hooks/useActivePlayer'
import { useAlphaTable } from '@/hooks/useAlphaTable'
import { store, storeSource } from '@/redux/store'
import { gameHref, loadoutHref, puzzleGameHref } from '@/utils/navigation'

export const games = [hangman, wordSearch, jumble, cryptogram]

// The board a cold launch goes back to: the Hangman game that was open, or its setup page if none is
// marked (a web page reloaded after leaving the board); for a puzzle game, the player's saved puzzle, or
// the table's next turn when a Pass & Play board was open.
const resumeHref = (gameId: string): Href | null => {
  const { activeMode, activeDoor } = store.getState().round
  if (isPuzzleGameId(gameId)) return puzzleGameHref(gameId, activeMode === 'pnp' ? 'pnp' : undefined) as unknown as Href
  if (gameId !== HANGMAN_GAME_ID) return null
  return (activeMode ? gameHref(activeMode, activeDoor ?? activeMode) : loadoutHref()) as unknown as Href
}

// The app as a @tastic/shell pack: Home (the hero and a card per game), stats, profiles, Settings and
// the root are the shell's; the games, their setup page and everything drawn on the board are here.
// The active player's profile (null for a guest), for the Stats screen to open on.
const useStatsPlayer = (): string | null => useActivePlayer().profileId

export const pack: PackDefinition = {
  ...storeSource,
  name: 'AlphaTastic',
  wordmark: ['Alpha', 'Tastic'],
  colorCaption: 'AlphaTastic only',
  games,
  // Every game's setup page starts with who's playing, so Home doesn't carry a picker too.
  homePlayerPicker: false,
  resumeHref,
  HeroTitle: PackHero,
  Backdrop: BoardBackground,
  Provider: PackProviders,
  Toaster: PackToaster,
  HowToPlay,
  useScreenOptions,
  useFeedbackSounds,
  SettingsSections,
  // The board's own letters, as a font, for every title and label (constants/typography.ts).
  fonts: TITLE_FONTS,
  titleStyle: titleType,
  labelStyle: labelType,
  // The Pass & Play table every game's setup page seats (the shell's TableLoadoutScreen): the round slice's
  // session, since each player there keeps their own art, packs, colors and standings.
  useTable: useAlphaTable,
  // Stats open on whoever is playing (Jay, 2026-11-19): a profile, or Everyone for a guest.
  useStatsPlayer,
  AchievementList: HangmanAchievementList,
  resetStats: statsReset,
  // Each game's name over its sections on All Games (the shell's default), now that every game has
  // stats: Hangman's and the puzzle games' sections are both SOLO and PASS & PLAY.
  edgeGuard: false,
  otaVersion: release.otaVersion
}
