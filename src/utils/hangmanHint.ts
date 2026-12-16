import { pickFrom, type Rng } from './random'

// Hangman's Hint (Jay, 2026-12-16: his kids pressed the old one, which only showed the pack, straight
// away): a letter of the word not guessed yet, picked at random, which fills in every blank it's in and
// costs a miss. Null once every letter is in.
export const pickHintLetter = (phrase: string, guessedLetters: readonly string[], rng: Rng = Math.random): string | null => {
  const open = [...new Set(phrase.replace(/[^A-Z]/g, ''))].filter((letter) => !guessedLetters.includes(letter))
  return open.length > 0 ? pickFrom(open, rng) : null
}
