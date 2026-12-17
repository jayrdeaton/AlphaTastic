import type { Puzzle } from '@/types/puzzle'
import { spellsBlockedWord } from '@/utils/blockedWords'
import type { PuzzleDifficultyTier, PuzzleManifestItem } from '@/utils/puzzleCatalog'
import type { CryptogramOptions, PuzzleLength, PuzzleShape } from '@/utils/puzzleOptions'
import { buildHint } from '@/utils/puzzlePicker'

import { answerWords, drawFromPacks } from './packDraw'
import { pickFrom, type Rng, shuffled } from './random'

export type CryptogramRules = { maxLetters: number; givenLetters: number }
export type CryptogramBoard = {
  id: string
  answer: string
  hint?: string
  difficultyTier: PuzzleDifficultyTier
  packKey: string
  packLabel: string
  // The answer, and the same words as they're shown, letter for letter.
  words: string[]
  cipherWords: string[]
  // The real letter behind each code letter, and the code letters in reading order.
  plainByCipher: Record<string, string>
  cipherLetters: string[]
  // The code letters the puzzle starts with solved.
  given: string[]
}
// What the player has written for each code letter.
export type CryptogramGuesses = Record<string, string>

const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
const MIN_WORDS = 2
const MIN_LETTERS = 14
const MIN_DISTINCT_LETTERS = 8
const MAX_WORD_LETTERS = 12
const CIPHER_ATTEMPTS = 40
const MINIMUM_ANSWERS = 5

const MAX_LETTERS: Record<PuzzleLength, number> = { short: 28, medium: 36, long: 44 }

export const cryptogramRulesFor = (options: PuzzleShape<CryptogramOptions>): CryptogramRules => ({ maxLetters: MAX_LETTERS[options.length], givenLetters: Number(options.headStart) })

export const describeCryptogram = (options: PuzzleShape<CryptogramOptions>): string => {
  const { maxLetters, givenLetters } = cryptogramRulesFor(options)
  return `Answers up to ${maxLetters} letters, with ${givenLetters} ${givenLetters === 1 ? 'code letter' : 'code letters'} solved`
}

// A code where no letter stands for itself. Plain letter to code letter.
export const createCipher = (rng: Rng): Record<string, string> => {
  let order = shuffled(ALPHABET, rng)
  for (let attempt = 0; attempt < CIPHER_ATTEMPTS && order.some((letter, i) => letter === ALPHABET[i]); attempt++) order = shuffled(ALPHABET, rng)
  // Shifted by one as the last resort: still no letter standing for itself.
  if (order.some((letter, i) => letter === ALPHABET[i])) order = ALPHABET.map((_letter, i) => ALPHABET[(i + 1) % ALPHABET.length])
  return Object.fromEntries(ALPHABET.map((letter, i) => [letter, order[i]]))
}

const fitsRules = (words: string[], rules: CryptogramRules): boolean => {
  const letters = words.join('')
  return words.length >= MIN_WORDS && letters.length >= MIN_LETTERS && letters.length <= rules.maxLetters && words.every((word) => word.length <= MAX_WORD_LETTERS) && new Set(letters).size >= MIN_DISTINCT_LETTERS
}

const encode = (words: string[], cipher: Record<string, string>): string[] => words.map((word) => [...word].map((letter) => cipher[letter]).join(''))

export const buildCryptogram = (pack: Pick<PuzzleManifestItem, 'key' | 'label' | 'categories'>, puzzles: readonly Pick<Puzzle, 'id' | 'answer' | 'category' | 'metadata' | 'difficultyTier'>[], rules: CryptogramRules, rng: Rng): CryptogramBoard | null => {
  const candidates = shuffled(puzzles, rng).filter((puzzle) => fitsRules(answerWords(puzzle.answer), rules))
  if (candidates.length < MINIMUM_ANSWERS) return null
  const puzzle = pickFrom(candidates, rng)
  const words = answerWords(puzzle.answer)
  let cipher = createCipher(rng)
  for (let attempt = 0; attempt < CIPHER_ATTEMPTS && encode(words, cipher).some(spellsBlockedWord); attempt++) cipher = createCipher(rng)
  const cipherWords = encode(words, cipher)
  const cipherLetters = [...new Set(cipherWords.join(''))]
  const plainByCipher = Object.fromEntries(Object.entries(cipher).map(([plain, code]) => [code, plain]))
  return { id: puzzle.id, answer: puzzle.answer, hint: buildHint(puzzle, pack), difficultyTier: puzzle.difficultyTier, packKey: pack.key, packLabel: pack.label, words, cipherWords, plainByCipher, cipherLetters, given: shuffled(cipherLetters, rng).slice(0, rules.givenLetters) }
}

export const drawCryptogram = (packKeys: readonly string[], options: PuzzleShape<CryptogramOptions>, rng: Rng = Math.random): CryptogramBoard | null => {
  const rules = cryptogramRulesFor(options)
  return drawFromPacks(packKeys, MINIMUM_ANSWERS, (pack, puzzles) => buildCryptogram(pack, puzzles, rules, rng), rng)
}

export const startingGuesses = (board: Pick<CryptogramBoard, 'given' | 'plainByCipher'>): CryptogramGuesses => Object.fromEntries(board.given.map((cipher) => [cipher, board.plainByCipher[cipher]]))

// A real letter stands for one code letter at a time, so writing it here takes it from anywhere else.
// Letters the puzzle gave or a hint fixed can't be changed or reused.
export const assignGuess = (board: Pick<CryptogramBoard, 'plainByCipher'>, guesses: CryptogramGuesses, locked: readonly string[], cipher: string, plain: string): CryptogramGuesses => {
  if (locked.includes(cipher) || locked.some((code) => board.plainByCipher[code] === plain)) return guesses
  const next = Object.fromEntries(Object.entries(guesses).filter(([, letter]) => letter !== plain))
  next[cipher] = plain
  return next
}

// What Erase takes back (Jay, 2026-12-17: it only erased the selected code letter, which writing has
// just moved on to the next blank, so after a letter was typed it did nothing): the selected code letter
// while it has a letter written, otherwise the last one written (`written`, latest last), otherwise, on a
// puzzle picked back up with nothing written since, the nearest one written before the selected one.
// Never a letter the puzzle gave or a hint fixed. Null with nothing to take back.
export const cipherToErase = (board: Pick<CryptogramBoard, 'cipherLetters'>, guesses: CryptogramGuesses, locked: readonly string[], selected: string | null, written: readonly string[]): string | null => {
  const erasable = (cipher: string) => cipher in guesses && !locked.includes(cipher)
  if (selected && erasable(selected)) return selected
  const last = written.findLast(erasable)
  if (last) return last
  const { cipherLetters } = board
  const at = selected ? cipherLetters.indexOf(selected) : cipherLetters.length
  return [...cipherLetters.slice(0, at).reverse(), ...cipherLetters.slice(at).reverse()].find(erasable) ?? null
}

export const eraseGuess = (guesses: CryptogramGuesses, locked: readonly string[], cipher: string): CryptogramGuesses => {
  if (locked.includes(cipher) || !(cipher in guesses)) return guesses
  return Object.fromEntries(Object.entries(guesses).filter(([code]) => code !== cipher))
}

export const isCryptogramFull = (board: Pick<CryptogramBoard, 'cipherLetters'>, guesses: CryptogramGuesses): boolean => board.cipherLetters.every((cipher) => guesses[cipher])

export const isCryptogramSolved = (board: Pick<CryptogramBoard, 'cipherLetters' | 'plainByCipher'>, guesses: CryptogramGuesses): boolean => board.cipherLetters.every((cipher) => guesses[cipher] === board.plainByCipher[cipher])

// The next code letter with nothing written, in reading order after `after`, wrapping round.
export const nextOpenCipher = (board: Pick<CryptogramBoard, 'cipherLetters'>, guesses: CryptogramGuesses, after: string | null): string | null => {
  const { cipherLetters } = board
  const start = after ? cipherLetters.indexOf(after) + 1 : 0
  return [...cipherLetters.slice(start), ...cipherLetters.slice(0, start)].find((cipher) => !guesses[cipher]) ?? null
}

// A hint: a code letter not yet right, picked at random, is solved and fixed, its letter taken from
// anywhere it was written wrong. Random as Jumble's and Word Search's are (Jay, 2026-12-17): it solved
// the code letter selected, and writing moves the selection on to the next blank, so it read as solving
// the next one in order. Null with nothing left to solve.
export const revealCipher = (board: Pick<CryptogramBoard, 'cipherLetters' | 'plainByCipher'>, guesses: CryptogramGuesses, locked: readonly string[], rng: Rng = Math.random): { guesses: CryptogramGuesses; locked: string[]; cipher: string } | null => {
  const open = board.cipherLetters.filter((cipher) => !locked.includes(cipher) && guesses[cipher] !== board.plainByCipher[cipher])
  if (open.length === 0) return null
  const cipher = pickFrom(open, rng)
  const plain = board.plainByCipher[cipher]
  const next = Object.fromEntries(Object.entries(guesses).filter(([, letter]) => letter !== plain))
  next[cipher] = plain
  return { guesses: next, locked: [...locked, cipher], cipher }
}
