import { initialRoundState, type PlayMode, type PnpPhase, type PnpRound, type RoundState, type SavedPuzzle, type SavedRound } from '@/redux/roundSlice'
import type { GameStartPayload } from '@/types/gameSession'

import { guestSeatKey, isGuestSeatKey, isPlayerKey, type PlayerKey } from './players'
import { getStanding, sanitizePnpSession } from './pnpSession'
import { sanitizePuzzleBoards } from './puzzleBoards'
import { findMode } from './puzzleLink'
import { sanitizePuzzleSessions } from './puzzleSession'

export const toSavedPuzzle = (payload: GameStartPayload): SavedPuzzle => {
  const { mode, ...rest } = payload
  return { ...rest, modeId: mode.id }
}

export const toGamePayload = (puzzle: SavedPuzzle): GameStartPayload => {
  const { modeId, ...rest } = puzzle
  return { ...rest, mode: findMode(modeId) }
}

export const countWrongGuesses = (phrase: string, guessedLetters: string[]): number => guessedLetters.filter((letter) => !phrase.includes(letter)).length

type RoundBoard = Pick<SavedRound, 'puzzle' | 'guessedLetters' | 'hinted' | 'clueAt'>

// A round's Hints: the clue, on a word with one, and the letters after it.
export const countHints = (round: Pick<SavedRound, 'hinted' | 'clueAt'>): number => round.hinted.length + (round.clueAt === null ? 0 : 1)

// A round's misses: its wrong letters and its Hints, each of which costs one (Jay, 2026-12-16).
export const countMisses = (round: RoundBoard): number => (round.puzzle ? countWrongGuesses(round.puzzle.phrase, round.guessedLetters) : 0) + countHints(round)

// Whether a saved round already ended: every letter found, or the art's mistake limit reached. A
// decided round was recorded the moment it ended (see GameScreen), so it never counts again.
export const isRoundDecided = (round: RoundBoard): boolean => {
  const { puzzle, guessedLetters } = round
  if (!puzzle) return false
  if (countMisses(round) >= findMode(puzzle.modeId).maxMistakes) return true
  return puzzle.phrase.split('').every((c) => c === ' ' || guessedLetters.includes(c))
}

// A round that would have to be abandoned (and counted as a loss) to start a different puzzle: it has
// a guess on it (a Hint counts, the clue's included) and hasn't ended. A fresh round or one already
// decided costs nothing to leave.
export const hasUnfinishedGuesses = (round: RoundBoard): boolean => round.puzzle !== null && (round.guessedLetters.length > 0 || round.clueAt !== null) && !isRoundDecided(round)

// A round worth going back to from the loadout: a word on the board that hasn't ended yet.
export const isRoundPlayable = (round: RoundBoard): boolean => round.puzzle !== null && !isRoundDecided(round)

// What a Pass & Play player leaving the table would take with them (see roundSlice's
// removePnpPlayer), for the loadout to confirm first: their standing this session, and the word on the
// board when it can't go on without them (theirs being written with something typed, or a word written
// by them or for them that's handed off or in play and not yet decided).
export const getPnpRemovalLoss = (pnp: PnpRound, playerId: string): { standing: boolean; word: boolean } => {
  const { session } = pnp
  const standing = getStanding(session, playerId).played > 0
  const isWriter = session.writerId === playerId
  const word = session.recordedRoundId !== pnp.id && ((pnp.phase === 'authoring' && isWriter && Boolean(pnp.draft)) || ((pnp.phase === 'handoff' || pnp.phase === 'playing') && (isWriter || session.guesserId === playerId) && isRoundPlayable(pnp)))
  return { standing, word }
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const isOptionalString = (value: unknown): boolean => value === undefined || typeof value === 'string'
const isLetterList = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string' && /^[A-Z]$/.test(item))
const PHASES: (PnpPhase | null)[] = ['authoring', 'handoff', 'playing', null]

const isSavedPuzzle = (value: unknown): value is SavedPuzzle => isRecord(value) && typeof value.phrase === 'string' && /^[A-Z ]*[A-Z][A-Z ]*$/.test(value.phrase) && typeof value.modeId === 'string' && (value.sourceMode === 'random' || value.sourceMode === 'custom') && isOptionalString(value.hint) && isOptionalString(value.packKey) && isOptionalString(value.packLabel) && isOptionalString(value.puzzleId) && (value.difficultyTier === undefined || value.difficultyTier === 'easy' || value.difficultyTier === 'medium' || value.difficultyTier === 'hard') && (value.packScope === undefined || value.packScope === 'single' || value.packScope === 'selection')

const sanitizeRound = (value: unknown): SavedRound | null => {
  if (!isRecord(value) || typeof value.id !== 'number' || !Number.isFinite(value.id)) return null
  if (value.puzzle !== null && !isSavedPuzzle(value.puzzle)) return null
  // Hint's letters are guessed letters of the word (a round saved before Hint cost a miss has none, and
  // is dropped).
  if (!isLetterList(value.guessedLetters) || !isLetterList(value.hinted)) return null
  const { guessedLetters, hinted, clueAt } = value
  const puzzle = value.puzzle as SavedPuzzle | null
  if (!hinted.every((letter) => guessedLetters.includes(letter) && puzzle?.phrase.includes(letter))) return null
  // The clue's Hint, only on a word with a clue, at a place among its letters (a round saved before the
  // clue was a Hint has none, and is dropped).
  if (clueAt !== null && !(typeof clueAt === 'number' && Number.isInteger(clueAt) && clueAt >= 0 && clueAt <= guessedLetters.length && Boolean(puzzle?.hint))) return null
  return { id: value.id, puzzle, guessedLetters, hinted, clueAt: clueAt as number | null }
}

// Each player's solo round that passes, under a key a player could have, a guest seat's only while its
// seat is at the table (`seated`: a seat's round goes with the seat, see usePlayerData's
// forgetGuestSeat). Anything else is dropped, a solo round saved before rounds were kept per player (a
// single round, not a map of them) included: there's no carrying it over (the app hadn't shipped).
const sanitizeSoloRounds = (value: unknown, seated: Set<PlayerKey>): RoundState['solo'] => {
  const solo: RoundState['solo'] = {}
  if (!isRecord(value)) return solo
  for (const [playerKey, round] of Object.entries(value)) {
    const saved = isPlayerKey(playerKey) && (!isGuestSeatKey(playerKey) || seated.has(playerKey)) ? sanitizeRound(round) : null
    if (saved) solo[playerKey] = saved
  }
  return solo
}

const isPlayMode = (value: unknown): value is PlayMode => value === 'solo' || value === 'pnp'

// Checks the persisted round blob (its own redux-persist key, see store.ts) before it's trusted. A
// slot that fails falls back to an empty round instead of putting a broken board on screen at launch.
// The Pass & Play session is checked on its own (sanitizePnpSession): a broken round slot keeps the
// table and its standings, and a broken or missing session (one saved before sessions existed
// included, with no carrying anything over: the app hadn't shipped) starts a fresh one.
export const sanitizeRoundState = (value: unknown): RoundState => {
  if (!isRecord(value)) return initialRoundState
  const pnpRound = sanitizeRound(value.pnp)
  const phase = isRecord(value.pnp) && PHASES.includes(value.pnp.phase as PnpPhase | null) ? (value.pnp.phase as PnpPhase | null) : null
  const draft = isRecord(value.pnp) && isRecord(value.pnp.draft) && typeof value.pnp.draft.answer === 'string' && /^[A-Za-z ]*$/.test(value.pnp.draft.answer) && typeof value.pnp.draft.hint === 'string' ? { answer: value.pnp.draft.answer, hint: value.pnp.draft.hint } : undefined
  // Only a count of the round kept with it means anything, so a slot that falls back takes none.
  const session = sanitizePnpSession(isRecord(value.pnp) ? value.pnp.session : undefined, pnpRound ? pnpRound.id : null)
  const seated = new Set(session.players.map((player) => guestSeatKey(player.id)))
  const solo = sanitizeSoloRounds(value.solo, seated)
  const pnp = pnpRound ? { ...pnpRound, phase, ...(draft && phase === 'authoring' ? { draft } : {}), session } : { ...initialRoundState.pnp, session }
  const activeMode = isPlayMode(value.activeMode) ? value.activeMode : null
  // A game's door is its own unless another was saved with it.
  const activeDoor = activeMode ? (isPlayMode(value.activeDoor) ? value.activeDoor : activeMode) : null
  const puzzleSessions = sanitizePuzzleSessions(
    value.puzzleSessions,
    session.players.map((player) => player.id)
  )
  return { solo, pnp, activeMode, activeDoor, puzzleSessions, puzzleBoards: sanitizePuzzleBoards(value.puzzleBoards, seated) }
}
