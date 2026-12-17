import { CRYPTOGRAM_GAME_ID, JUMBLE_GAME_ID, PUZZLE_GAME_IDS, type PuzzleGameId, WORD_SEARCH_GAME_ID } from '@/constants/games'

import type { CryptogramBoard, CryptogramGuesses } from './cryptogram'
import type { JumblePuzzle, JumbleRound, JumbleSlots, JumbleTile } from './jumble'
import { isGuestSeatKey, isPlayerKey, type PlayerKey } from './players'
import type { PuzzleDifficultyTier } from './puzzleCatalog'
import type { FoundWord, GridCell, PlacedWord, RevealedLetter, WordSearchBoard } from './wordSearch'

// The puzzle games' saved boards (Jay, 2026-12-03: a puzzle started and left, or the app closed on it,
// is picked back up, as Hangman's round is). Each player has one waiting puzzle per game, kept in the
// round slice (round.puzzleBoards) and saved with it as it's played. A Pass & Play turn is never saved.

// Where each game's puzzle stands. Jumble's slots and locked letters are the answer on the board's
// (`index`); Cryptogram's are every code letter's.
// Word Search's `revealed` are the letters Hint has circled, a word's and its place along it, in order.
// Jumble's and Cryptogram's `clueShown` is whether Hint has shown the clue (the answer on the board's, in
// Jumble), which is the first Hint on a puzzle with one (Jay, 2026-12-16).
export type WordSearchProgress = { board: WordSearchBoard; found: FoundWord[]; revealed: RevealedLetter[] }
export type JumbleProgress = { round: JumbleRound; index: number; slots: JumbleSlots; locked: number[]; clueShown: boolean }
export type CryptogramProgress = { board: CryptogramBoard; guesses: CryptogramGuesses; locked: string[]; clueShown: boolean }
export type PuzzleProgressByGame = { [WORD_SEARCH_GAME_ID]: WordSearchProgress; [JUMBLE_GAME_ID]: JumbleProgress; [CRYPTOGRAM_GAME_ID]: CryptogramProgress }

export type SavedPuzzleBoard<G extends PuzzleGameId = PuzzleGameId> = {
  // New for every puzzle drawn, so a save from a board that's going never lands on a newer puzzle.
  id: string
  // The settings it was drawn with (the turn timer left out): an untouched puzzle that no longer
  // matches the player's is drawn again.
  options: Record<string, string>
  // The solve's time so far, only while the board was in front of the player (PuzzleStopwatch).
  elapsedMs: number
  // Hint presses.
  hints: number
  progress: PuzzleProgressByGame[G]
}
export type AnySavedPuzzleBoard = { [G in PuzzleGameId]: SavedPuzzleBoard<G> }[PuzzleGameId]
export type PuzzleBoards = { [G in PuzzleGameId]?: Record<PlayerKey, SavedPuzzleBoard<G>> }

export const newPuzzleBoardId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

// What a puzzle's own shape depends on: every setting but the Pass & Play turn timer.
export const puzzleShapeOf = (options: object): Record<string, string> => Object.fromEntries(Object.entries(options).filter(([key, value]) => key !== 'timer' && typeof value === 'string'))

const packKeyOf = (board: AnySavedPuzzleBoard | SavedPuzzleBoard): string => {
  const { progress } = board as AnySavedPuzzleBoard
  return 'round' in progress ? progress.round.packKey : progress.board.packKey
}

// Whether the player has made a move on it: a word found, a letter placed or written, an answer already
// unscrambled, or the clue shown (a Hint, as Hangman's is a guess; Word Search's circled letters aren't). Leaving one of those for a new puzzle abandons it, which counts as a loss
// (Jay, 2026-12-03, as in Hangman); an untouched one costs nothing to leave.
export const isPuzzleStarted = (game: PuzzleGameId, board: SavedPuzzleBoard): boolean => {
  if (game === WORD_SEARCH_GAME_ID) return (board as SavedPuzzleBoard<typeof WORD_SEARCH_GAME_ID>).progress.found.length > 0
  if (game === JUMBLE_GAME_ID) {
    const { index, slots, clueShown } = (board as SavedPuzzleBoard<typeof JUMBLE_GAME_ID>).progress
    return index > 0 || clueShown || slots.some((slot) => slot !== null)
  }
  const { board: code, guesses, clueShown } = (board as SavedPuzzleBoard<typeof CRYPTOGRAM_GAME_ID>).progress
  return clueShown || Object.keys(guesses).some((cipher) => !code.given.includes(cipher))
}

const sameShape = (a: Record<string, string>, b: Record<string, string>): boolean => {
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key])
}

// The waiting puzzle a board picks back up: one already started, wherever it came from (it's the
// player's to finish or abandon), or an untouched one still in step with their settings and packs.
// Anything else is drawn again, as Hangman's untouched round goes when its packs change.
export const pickUpPuzzleBoard = <G extends PuzzleGameId>(game: G, board: SavedPuzzleBoard<G> | undefined, options: object, packKeys: readonly string[]): SavedPuzzleBoard<G> | null => {
  if (!board) return null
  if (isPuzzleStarted(game, board)) return board
  return sameShape(board.options, puzzleShapeOf(options)) && packKeys.includes(packKeyOf(board)) ? board : null
}

// Checking a stored board before it's put on screen: anything that doesn't add up is dropped, and the
// player gets a fresh puzzle.

const LETTER = /^[A-Z]$/
const LETTERS = /^[A-Z]+$/
const MAX_GRID = 30

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0
const isString = (value: unknown): value is string => typeof value === 'string'
const isOptionalString = (value: unknown): value is string | undefined => value === undefined || isString(value)
const isTier = (value: unknown): value is PuzzleDifficultyTier => value === 'easy' || value === 'medium' || value === 'hard'
const isStringList = (value: unknown): value is string[] => Array.isArray(value) && value.every(isString)
const isUnique = (values: readonly unknown[]): boolean => new Set(values).size === values.length
const isCell = (value: unknown, size: number): value is GridCell => isRecord(value) && isCount(value.row) && isCount(value.col) && value.row < size && value.col < size
const cell = ({ row, col }: GridCell): GridCell => ({ row, col })

const sanitizeWordSearch = (value: Record<string, unknown>): WordSearchProgress | null => {
  const { board, found, revealed } = value
  if (!isRecord(board)) return null
  const { size, grid, words, packKey, packLabel } = board
  if (!isCount(size) || size === 0 || size > MAX_GRID || !isString(packKey) || !isString(packLabel)) return null
  if (!Array.isArray(grid) || grid.length !== size || !grid.every((row) => Array.isArray(row) && row.length === size && row.every((letter) => isString(letter) && LETTER.test(letter)))) return null
  if (!Array.isArray(words) || words.length === 0) return null
  const placed: PlacedWord[] = []
  for (const word of words) {
    if (!isRecord(word) || !isString(word.id) || !isString(word.answer) || !isString(word.letters) || !LETTERS.test(word.letters) || !isCell(word.start, size) || !isCell(word.end, size)) return null
    placed.push({ id: word.id, answer: word.answer, letters: word.letters, start: cell(word.start), end: cell(word.end) })
  }
  const ids = placed.map((word) => word.id)
  if (!isUnique(ids) || !Array.isArray(found)) return null
  const kept: FoundWord[] = []
  for (const item of found) {
    if (!isRecord(item) || !isString(item.id) || !ids.includes(item.id) || !isCell(item.start, size) || !isCell(item.end, size)) return null
    kept.push({ id: item.id, start: cell(item.start), end: cell(item.end) })
  }
  if (!isUnique(kept.map((item) => item.id)) || kept.length >= placed.length) return null
  if (!Array.isArray(revealed)) return null
  const circled: RevealedLetter[] = []
  for (const item of revealed) {
    const word = isRecord(item) && isString(item.id) ? placed.find(({ id }) => id === item.id) : undefined
    // A letter inside its word, never either end (pickLetterToReveal).
    if (!word || !isCount(item.at) || item.at < 1 || item.at > word.letters.length - 2) return null
    circled.push({ id: word.id, at: item.at })
  }
  if (!isUnique(circled.map(({ id }) => id))) return null
  return { board: { size, grid: grid.map((row: string[]) => [...row]), words: placed, packKey, packLabel }, found: kept, revealed: circled }
}

const sanitizeJumblePuzzle = (value: unknown): JumblePuzzle | null => {
  if (!isRecord(value) || !isString(value.id) || !isString(value.answer) || !isOptionalString(value.hint) || !isTier(value.difficultyTier) || !isStringList(value.words) || !isString(value.letters) || !LETTERS.test(value.letters) || !Array.isArray(value.tiles)) return null
  const tiles: JumbleTile[] = []
  for (const tile of value.tiles) {
    if (!isRecord(tile) || !isCount(tile.id) || !isString(tile.letter) || !LETTER.test(tile.letter)) return null
    tiles.push({ id: tile.id, letter: tile.letter })
  }
  if (tiles.length !== value.letters.length || !isUnique(tiles.map((tile) => tile.id))) return null
  return { id: value.id, answer: value.answer, ...(value.hint === undefined ? {} : { hint: value.hint }), difficultyTier: value.difficultyTier, words: [...value.words], letters: value.letters, tiles }
}

const sanitizeJumble = (value: Record<string, unknown>): JumbleProgress | null => {
  const { round, index, slots, locked, clueShown } = value
  if (!isRecord(round) || !isString(round.packKey) || !isString(round.packLabel) || !Array.isArray(round.puzzles) || round.puzzles.length === 0) return null
  const puzzles = round.puzzles.map(sanitizeJumblePuzzle)
  if (puzzles.some((puzzle) => puzzle === null) || !isCount(index) || index >= puzzles.length) return null
  const puzzle = puzzles[index] as JumblePuzzle
  const tileIds = puzzle.tiles.map((tile) => tile.id)
  if (!Array.isArray(slots) || slots.length !== puzzle.letters.length || !slots.every((slot) => slot === null || (isCount(slot) && tileIds.includes(slot)))) return null
  const placed = slots.filter((slot) => slot !== null)
  if (!isUnique(placed) || !Array.isArray(locked) || !isUnique(locked) || !locked.every((at) => isCount(at) && at < slots.length && slots[at] !== null)) return null
  // Only an answer with a clue has one to show (a board saved before the clue was a Hint has no
  // clueShown, and is dropped).
  if (typeof clueShown !== 'boolean' || (clueShown && !puzzle.hint)) return null
  return { round: { packKey: round.packKey, packLabel: round.packLabel, puzzles: puzzles as JumblePuzzle[] }, index, slots: [...slots], locked: [...(locked as number[])], clueShown }
}

const sanitizeCryptogram = (value: Record<string, unknown>): CryptogramProgress | null => {
  const { board, guesses, locked, clueShown } = value
  if (!isRecord(board) || typeof clueShown !== 'boolean') return null
  const { id, answer, hint, difficultyTier, packKey, packLabel, words, cipherWords, plainByCipher, cipherLetters, given } = board
  if (!isString(id) || !isString(answer) || !isOptionalString(hint) || !isTier(difficultyTier) || !isString(packKey) || !isString(packLabel) || !isStringList(words) || !isStringList(cipherWords) || !isStringList(cipherLetters) || !isStringList(given) || !isRecord(plainByCipher)) return null
  if (words.length === 0 || cipherWords.length !== words.length || !cipherWords.every((word, i) => LETTERS.test(word) && word.length === words[i].length)) return null
  if (!Object.entries(plainByCipher).every(([cipher, plain]) => LETTER.test(cipher) && isString(plain) && LETTER.test(plain))) return null
  if (cipherLetters.length === 0 || !isUnique(cipherLetters) || !cipherLetters.every((cipher) => cipher in plainByCipher)) return null
  if (!cipherWords.every((word) => [...word].every((cipher) => cipherLetters.includes(cipher))) || !given.every((cipher) => cipherLetters.includes(cipher))) return null
  if (!isRecord(guesses) || !Object.entries(guesses).every(([cipher, plain]) => cipherLetters.includes(cipher) && isString(plain) && LETTER.test(plain))) return null
  if (!isStringList(locked) || !isUnique(locked) || !locked.every((cipher) => cipherLetters.includes(cipher))) return null
  if (clueShown && !hint) return null
  return {
    board: { id, answer, ...(hint === undefined ? {} : { hint }), difficultyTier, packKey, packLabel, words: [...words], cipherWords: [...cipherWords], plainByCipher: { ...(plainByCipher as Record<string, string>) }, cipherLetters: [...cipherLetters], given: [...given] },
    guesses: { ...(guesses as CryptogramGuesses) },
    locked: [...locked],
    clueShown
  }
}

const SANITIZERS: { [G in PuzzleGameId]: (value: Record<string, unknown>) => PuzzleProgressByGame[G] | null } = {
  [WORD_SEARCH_GAME_ID]: sanitizeWordSearch,
  [JUMBLE_GAME_ID]: sanitizeJumble,
  [CRYPTOGRAM_GAME_ID]: sanitizeCryptogram
}

const sanitizeBoard = <G extends PuzzleGameId>(game: G, value: unknown): SavedPuzzleBoard<G> | null => {
  if (!isRecord(value) || !isString(value.id) || value.id.length === 0 || !isRecord(value.options) || !isCount(value.elapsedMs) || !isCount(value.hints) || !isRecord(value.progress)) return null
  const progress = SANITIZERS[game](value.progress)
  if (!progress) return null
  return { id: value.id, options: puzzleShapeOf(value.options), elapsedMs: value.elapsedMs, hints: value.hints, progress }
}

// Every game's boards that check out, under a key a player could have, a guest seat's only while its
// seat is at the table (`seated`), as Hangman's solo rounds are kept (roundState.ts).
export const sanitizePuzzleBoards = (value: unknown, seated: Set<PlayerKey>): PuzzleBoards => {
  const boards: PuzzleBoards = {}
  if (!isRecord(value)) return boards
  for (const game of PUZZLE_GAME_IDS) {
    const stored = value[game]
    if (!isRecord(stored)) continue
    const kept: Record<PlayerKey, SavedPuzzleBoard> = {}
    for (const [playerKey, board] of Object.entries(stored)) {
      const saved = isPlayerKey(playerKey) && (!isGuestSeatKey(playerKey) || seated.has(playerKey)) ? sanitizeBoard(game, board) : null
      if (saved) kept[playerKey] = saved
    }
    if (Object.keys(kept).length > 0) (boards as Record<PuzzleGameId, Record<PlayerKey, SavedPuzzleBoard>>)[game] = kept
  }
  return boards
}
