import type { GuideStep } from '@tastic/hud/guide'

import { GuideCode, GuideDirections, GuideGrid, GuideGuess, GuideHelp, GuideMisses, GuidePlayers, GuideScramble, GuideWriteIn } from '@/components/GuideArt'

import { CRYPTOGRAM_GAME_ID, type GameId, HANGMAN_GAME_ID, JUMBLE_GAME_ID, WORD_SEARCH_GAME_ID } from './games'

// Each game's own How to Play cards (Jay, 2026-11-30: one set per game, as in the other packs, not one
// for all four): three cards, over its board the first time it's started (games/gameGuide.ts). Its rules in
// full are its rules sheet (constants/gameRules.ts), from the Rules row in its Settings. Every sentence has to
// be true alone and at the table, whatever the settings, so each names what the code does:
// - Hangman: a right letter fills every blank it's in; every art allows six misses (each mode's
//   maxMistakes), a wrong letter or a Hint each (Game), and the pips above the keyboard show them in
//   every art, Letters Only included, where the drawing may be added to, wear away or not be there at
//   all. At the table: turns from the packs,
//   or Write-In.
// - Word Search: a drag snaps to a straight line and reads from either end (wordSearch.ts). Straight is
//   across and down; Directions adds diagonals, then every way, backward too (puzzleOptions.ts).
// - Jumble: a tile goes into the highlighted space or is dragged into any one, and a placed one goes
//   back on a press (jumble.ts, JumbleBoard).
//   Hint, the lightbulb at the top, shows the answer's clue first, if it has one, then fixes one right
//   letter, in a place picked at random, and is off during a Pass & Play turn.
// - Cryptogram: no letter stands for itself (createCipher); writing a letter fills in every copy of the
//   code letter (assignGuess).
// - The puzzle games' Pass & Play: a race for points against the turn player's Timer (PuzzlePnpRound).
// The fleet's copy rules: Title Case titles, bodies short enough for two lines on the narrowest card
// (264pt of 14pt text on a 360pt phone), no questions, no filler, and tap only on a touch screen.
type Input = { touch: boolean }

const puzzleRace = (): GuideStep => ({ title: 'Pass & Play', body: 'Players added on the setup page take turns racing the clock for points.', art: <GuidePlayers /> })

const STEPS: Record<GameId, (input: Input) => GuideStep[]> = {
  [HANGMAN_GAME_ID]: ({ touch }) => [
    { title: 'Guess the Word', body: `${touch ? 'Tap a letter' : 'Click a letter or type it'}. A right one fills in every blank it belongs in.`, art: <GuideGuess /> },
    { title: 'Six Misses', body: 'Six misses lose the round. A Hint costs one. The dots keep count.', art: <GuideMisses /> },
    { title: 'Pass & Play', body: 'Players added on the setup page take turns, or write words for each other.', art: <GuidePlayers /> }
  ],
  [WORD_SEARCH_GAME_ID]: () => [{ title: 'Find the Words', body: 'Drag from one end of a word to the other, in a straight line.', art: <GuideGrid /> }, { title: 'Which Way to Look', body: 'Words run across and down. Directions can add diagonal and backward ones.', art: <GuideDirections /> }, puzzleRace()],
  [JUMBLE_GAME_ID]: ({ touch }) => [{ title: 'Spell the Answer', body: touch ? 'Tap or drag letters into the blanks. Tap a placed one to take it back.' : 'Click, type or drag letters into the blanks. Click one to take it back.', art: <GuideScramble /> }, { title: 'If You Get Stuck', body: 'Playing alone, Hint at the top shows any clue, then a right letter.', art: <GuideHelp /> }, puzzleRace()],
  [CRYPTOGRAM_GAME_ID]: ({ touch }) => [{ title: 'Crack the Code', body: 'Every letter has been swapped for another, and none stands for itself.', art: <GuideCode /> }, { title: 'Write It In', body: touch ? 'Tap a code letter, then the letter it stands for. It fills in everywhere.' : 'Click a code letter, then type what it stands for. It fills in everywhere.', art: <GuideWriteIn /> }, puzzleRace()]
}

export const getGuideSteps = (game: GameId, input: Input): GuideStep[] => STEPS[game](input)
