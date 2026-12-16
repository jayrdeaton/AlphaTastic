import { CRYPTOGRAM_GAME_ID, type GameId, HANGMAN_GAME_ID, JUMBLE_GAME_ID, WORD_SEARCH_GAME_ID } from './games'

// Each game's rules sheet (RulesSheet), from its tile's rules button on Home. Every line has to be true in the game as it plays, so each one names what the code
// does:
// - Hangman: every art allows six wrong letters (each mode's maxMistakes), counted by the pips above
//   the keyboard, where the drawing may be added to, wear away (Candle) or not be there at all (Letters
//   Only); a right letter fills every blank it's in; Hint holds the pack, then the clue (PuzzleInfoRow); a computer's keyboard types
//   (Game's window listener). Pass & Play: pack turns (each player's own packs and difficulty) or
//   Write-In, and the badges count words solved of words played (SeatsRow).
// - Word Search: a drag snaps to one of eight lines and reads from either end (wordSearch.ts); the
//   Grid and Directions settings (puzzleOptions.ts); one pack per grid, named at the top; Reveal Letter
//   circles the first letter of a word not found yet, picked at random (pickWordToReveal).
// - Jumble: a tile goes into the first open space and a placed one goes back on a press (jumble.ts);
//   a full wrong answer says "Not quite"; Reveal Letter fixes a right letter in a place picked at
//   random (revealJumbleLetter).
// - Cryptogram: no letter stands for itself (createCipher); a letter is written once, and writing it
//   again moves it (assignGuess); Head Start's letters and Reveal Letter's are fixed.
// - The puzzle games show the pack and any clue at the top from the start (PuzzleBoardFrame); only
//   Hangman has a Hint to press, which opens on the pack and the clue together.
// - Pass & Play in the puzzle games: a race for points against the turn player's Timer, with Reveal
//   Letter off (PuzzlePnpRound, utils/puzzleSession.ts).
export type GameRules = { title: string; rules: string[]; passAndPlay: string[] }

// Tap on a touch screen, click at a computer (the shell's useAtComputer), where typing works too.
type Input = { atComputer: boolean }

const tap = ({ atComputer }: Input): string => (atComputer ? 'click' : 'tap')
const Tap = (input: Input): string => (input.atComputer ? 'Click' : 'Tap')

// The puzzle games' Pass & Play, the same race in all three, and Reveal Letter's line.
const puzzleRace = (point: string): string[] => ['Add players with the Players button on the setup page to take turns on one device. Whoever has had the fewest turns goes next.', "Each turn is a race against that player's Timer setting, on a fresh puzzle.", `${point} Finishing everything ends the turn early.`]
const NO_REVEAL = 'Reveal Letter is off during a turn.'

const RULES: Record<GameId, (input: Input) => GameRules> = {
  [HANGMAN_GAME_ID]: (input) => ({
    title: 'Hangman',
    rules: [`Guess the hidden word or phrase one letter at a time: ${tap(input)} a letter on the keyboard${input.atComputer ? ', or type it' : ''}.`, 'A right letter fills in every blank it belongs in. A wrong one fills a dot above the keyboard.', 'Fill in every letter to win. Six wrong letters lose the round.', "Hint shows the puzzle's pack, and its clue when it has one.", 'On the setup page, Difficulty picks how hard the puzzles are, and the art row picks the drawing.'],
    passAndPlay: ['Add players with the Players button on the setup page to take turns on one device.', 'Play from the packs, each player from their own packs and difficulty, or switch to Write-In and write words for each other to guess.', 'The badges count words solved out of words played.']
  }),
  [WORD_SEARCH_GAME_ID]: () => ({
    title: 'Word Search',
    rules: ['Every word in the list is hidden in the grid, in a straight line.', "Drag from a word's first letter to its last to mark it. Either end works.", 'Words run across and down. Directions adds diagonals, or every way, backward too.', 'Grid sets the size: a bigger grid hides more words.', "Reveal Letter circles the first letter of a word you haven't found yet.", 'Every grid comes from one of your packs, named at the top. Find every word to win.'],
    passAndPlay: [...puzzleRace('A point for every word found before time runs out.'), NO_REVEAL]
  }),
  [JUMBLE_GAME_ID]: (input) => ({
    title: 'Jumble',
    rules: ['Unscramble the letters to spell an answer.', `${Tap(input)} a letter to put it in the next open space, and ${tap(input)} a placed letter to take it back.${input.atComputer ? ' Typing works too.' : ''}`, "A full answer that isn't right says so. Take letters back and try again.", 'Unscramble every answer to win. Round sets how many there are, and Length how long.', "A round's answers all come from one of your packs, named at the top with any clue.", 'Reveal Letter puts one right letter in place, anywhere in the answer.'],
    passAndPlay: [...puzzleRace('A point for every answer unscrambled before time runs out.'), NO_REVEAL]
  }),
  [CRYPTOGRAM_GAME_ID]: (input) => ({
    title: 'Cryptogram',
    rules: ['The answer is in a code: every letter has been swapped for another, and no letter stands for itself.', `${Tap(input)} a code letter, then ${tap(input)} a letter on the keyboard${input.atComputer ? ' or type one' : ''} for what it stands for. It's filled in everywhere that code letter appears.`, 'Each letter can be written once. Writing it again moves it.', 'Length sets how long the answer can be, and Head Start how many letters are solved for you.', 'The answer comes from one of your packs, named at the top with any clue.', 'Reveal Letter solves one more code letter.', 'Write out the whole answer to win.'],
    passAndPlay: [...puzzleRace('A point for every word written out right when time runs out, not counting words the head start already solved.'), NO_REVEAL]
  })
}

export const gameRulesFor = (game: GameId, input: Input): GameRules => RULES[game](input)
