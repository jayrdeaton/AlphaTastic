import type { GuideStep } from '@tastic/hud/guide'

import { GuideGames, GuidePacks, GuidePlayers } from '@/components/GuideArt'

// The pack's How to Play cards (the shell's PackGuide): shown on Home's first launch, never while a cold
// launch resumes a game, and from Home's Settings. They teach what every game shares; each game's own
// rules are its rules sheet (constants/gameRules.ts), from its tile's rules button. Every sentence is
// true in all four games:
// - Four Games: one player's packs are every game's (usePackSelection; Hangman's draws and the puzzle
//   games' packDraw.ts read the same selection).
// - Your Packs: every setup page has the packs card, which opens Choose Packs; Movies and Dinosaurs
//   are built-in packs. A Write-In word isn't from a pack, so the body says puzzles, not every puzzle.
// - Play Together: Add player sits at the top of every setup page (LoadoutShell's centerAction).
// CardTastic's copy rules: Title Case titles, bodies short enough for two lines on the narrowest card
// (264pt of 14pt text on a 360pt phone), no questions, no filler, and never tap or click, so one set
// of cards is right on a touch screen and at a computer.
export const getGuideSteps = (_context: { touch: boolean }): GuideStep[] => [
  { title: 'Four Games', body: 'Hangman, Word Search, Jumble and Cryptogram, from the same puzzle packs.', art: <GuideGames /> },
  { title: 'Your Packs', body: 'Puzzles come from the packs you pick, from Movies to Dinosaurs.', art: <GuidePacks /> },
  { title: 'Play Together', body: 'Add players at the top of a setup page, then pass the device around.', art: <GuidePlayers /> }
]
