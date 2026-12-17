import { assignGuess, type CryptogramBoard, drawCryptogram, startingGuesses } from '@/utils/cryptogram'
import { drawJumbleRound, emptyJumbleSlots, type JumbleRound, placeJumbleTile } from '@/utils/jumble'
import { GUEST_PLAYER_KEY } from '@/utils/players'
import { isPuzzleStarted, pickUpPuzzleBoard, puzzleShapeOf, sanitizePuzzleBoards, type SavedPuzzleBoard } from '@/utils/puzzleBoards'
import { getPuzzleManifest } from '@/utils/puzzleCatalog'
import { drawWordSearch, type RevealedLetter, type WordSearchBoard } from '@/utils/wordSearch'

const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const PACK = getPuzzleManifest().sort((a, b) => b.count - a.count)[0].key
const OTHER_PACK = 'some-other-pack'
const GRID = { grid: 'small', directions: 'straight' } as const
const ROUND = { answers: '3', length: 'short' } as const
const CODE = { length: 'medium', headStart: '1' } as const

const grid = drawWordSearch([PACK], GRID, seeded(1)) as WordSearchBoard
const round = drawJumbleRound([PACK], ROUND, seeded(2)) as JumbleRound
const code = drawCryptogram([PACK], CODE, seeded(3)) as CryptogramBoard

const saved = <P>(options: object, progress: P) => ({ id: 'a1', options: puzzleShapeOf(options), elapsedMs: 42_000, hints: 1, progress })
const wordSearch = (found = 0, revealed: RevealedLetter[] = []): SavedPuzzleBoard<'wordsearch'> => saved(GRID, { board: grid, found: grid.words.slice(0, found).map(({ id, start, end }) => ({ id, start, end })), revealed })
const jumble = (index = 0, placed = 0, clueShown = false): SavedPuzzleBoard<'jumble'> => {
  const puzzle = round.puzzles[index]
  const slots = puzzle.tiles.slice(0, placed).reduce((next, tile) => placeJumbleTile(next, tile.id), emptyJumbleSlots(puzzle))
  return saved(ROUND, { round, index, slots, locked: [], clueShown })
}
const cryptogram = (written = false, clueShown = false): SavedPuzzleBoard<'cryptogram'> => {
  const open = code.cipherLetters.find((cipher) => !code.given.includes(cipher)) as string
  const guesses = written ? assignGuess(code, startingGuesses(code), code.given, open, 'Q') : startingGuesses(code)
  return saved(CODE, { board: code, guesses, locked: [...code.given], clueShown })
}

// The board's answers given clues, for a Hint to show.
const withClue = (board: SavedPuzzleBoard<'jumble'>): SavedPuzzleBoard<'jumble'> => ({ ...board, progress: { ...board.progress, round: { ...board.progress.round, puzzles: board.progress.round.puzzles.map((puzzle) => ({ ...puzzle, hint: 'A clue' })) } } })
const withCodeClue = (board: SavedPuzzleBoard<'cryptogram'>): SavedPuzzleBoard<'cryptogram'> => ({ ...board, progress: { ...board.progress, board: { ...board.progress.board, hint: 'A clue' } } })
const withoutClue = (board: SavedPuzzleBoard<'jumble'>): SavedPuzzleBoard<'jumble'> => ({ ...board, progress: { ...board.progress, round: { ...board.progress.round, puzzles: board.progress.round.puzzles.map(({ hint: _hint, ...puzzle }) => puzzle) } } })

describe('puzzleShapeOf', () => {
  it("leaves the Pass & Play turn timer out of a puzzle's settings", () => {
    expect(puzzleShapeOf({ grid: 'small', directions: 'straight', timer: '45' })).toEqual({ grid: 'small', directions: 'straight' })
  })
})

describe('isPuzzleStarted', () => {
  it('is false for a puzzle untouched, its head start included', () => {
    expect(isPuzzleStarted('wordsearch', wordSearch())).toBe(false)
    expect(isPuzzleStarted('jumble', jumble())).toBe(false)
    expect(isPuzzleStarted('cryptogram', cryptogram())).toBe(false)
  })

  it('is true once a word is found, a letter placed or written, or an answer unscrambled', () => {
    expect(isPuzzleStarted('wordsearch', wordSearch(1))).toBe(true)
    expect(isPuzzleStarted('jumble', jumble(0, 1))).toBe(true)
    expect(isPuzzleStarted('jumble', jumble(1))).toBe(true)
    expect(isPuzzleStarted('cryptogram', cryptogram(true))).toBe(true)
  })

  // The first Hint, as Hangman's is a guess.
  it('is true once Hint has shown the clue', () => {
    expect(isPuzzleStarted('jumble', withClue(jumble(0, 0, true)))).toBe(true)
    expect(isPuzzleStarted('cryptogram', withCodeClue(cryptogram(false, true)))).toBe(true)
  })
})

describe('pickUpPuzzleBoard', () => {
  it('picks up nothing when nothing is waiting', () => {
    expect(pickUpPuzzleBoard('wordsearch', undefined, GRID, [PACK])).toBeNull()
  })

  it('picks up an untouched puzzle only while it matches the settings and packs', () => {
    const board = wordSearch()
    expect(pickUpPuzzleBoard('wordsearch', board, { ...GRID, timer: '60' }, [PACK])).toBe(board)
    expect(pickUpPuzzleBoard('wordsearch', board, { ...GRID, grid: 'large' }, [PACK])).toBeNull()
    expect(pickUpPuzzleBoard('wordsearch', board, GRID, [OTHER_PACK])).toBeNull()
  })

  // It's the player's to finish or abandon, whatever they've picked since.
  it('picks up a started puzzle whatever the settings and packs', () => {
    const board = jumble(1)
    expect(pickUpPuzzleBoard('jumble', board, { ...ROUND, answers: '10' }, [])).toBe(board)
  })
})

describe('sanitizePuzzleBoards', () => {
  const seated = new Set([GUEST_PLAYER_KEY, 'guest-p2'])
  const stored = {
    wordsearch: {
      [GUEST_PLAYER_KEY]: wordSearch(2, [
        { id: grid.words[0].id, at: 1 },
        { id: grid.words[3].id, at: 2 }
      ])
    },
    jumble: { 'profile-a': jumble(1, 2), 'profile-b': withClue(jumble(0, 0, true)) },
    cryptogram: { 'guest-p2': withCodeClue(cryptogram(true, true)) }
  }

  it('passes valid boards through, through JSON as redux-persist stores them', () => {
    expect(sanitizePuzzleBoards(JSON.parse(JSON.stringify(stored)), seated)).toEqual(stored)
  })

  it("drops a guest seat's board once the seat has left, and a key no player could have", () => {
    const boards = sanitizePuzzleBoards({ ...stored, wordsearch: { 'bad:key': wordSearch(), [GUEST_PLAYER_KEY]: wordSearch() } }, new Set([GUEST_PLAYER_KEY]))
    expect(boards.cryptogram).toBeUndefined()
    expect(Object.keys(boards.wordsearch ?? {})).toEqual([GUEST_PLAYER_KEY])
  })

  it("drops a board that doesn't add up, keeping the rest", () => {
    const broken = [
      { ...wordSearch(), id: '' },
      { ...wordSearch(), elapsedMs: -1 },
      { ...wordSearch(), progress: { ...wordSearch().progress, board: { ...grid, grid: grid.grid.slice(1) } } },
      { ...wordSearch(), progress: { ...wordSearch().progress, found: [{ id: 'nope', start: { row: 0, col: 0 }, end: { row: 0, col: 1 } }] } },
      // Hint's circles: letters inside words on the grid, a word once.
      wordSearch(0, [{ id: 'nope', at: 1 }]),
      wordSearch(0, [
        { id: grid.words[0].id, at: 1 },
        { id: grid.words[0].id, at: 2 }
      ]),
      // A letter at either end of its word, which Hint never circles.
      wordSearch(0, [{ id: grid.words[0].id, at: 0 }]),
      wordSearch(0, [{ id: grid.words[0].id, at: grid.words[0].letters.length - 1 }]),
      // The first letter's word ids, as saved before Hint circled a letter inside the word.
      { ...wordSearch(), progress: { ...wordSearch().progress, revealed: [grid.words[0].id] as unknown as RevealedLetter[] } },
      { ...wordSearch(), progress: { board: grid, found: [] } },
      // Every word found is a solved puzzle, which is never saved.
      wordSearch(grid.words.length)
    ]
    for (const board of broken) expect(sanitizePuzzleBoards({ wordsearch: { [GUEST_PLAYER_KEY]: board }, jumble: stored.jumble }, seated)).toEqual({ jumble: stored.jumble })

    const badJumble = [
      { ...jumble(), progress: { ...jumble().progress, index: round.puzzles.length } },
      { ...jumble(), progress: { ...jumble().progress, slots: [999] } },
      { ...jumble(0, 1), progress: { ...jumble(0, 1).progress, locked: [round.puzzles[0].letters.length - 1] } },
      // Saved before the clue was a Hint, or showing a clue its answer doesn't have.
      { ...jumble(), progress: { ...jumble().progress, clueShown: undefined } },
      withoutClue(jumble(0, 0, true))
    ]
    for (const board of badJumble) expect(sanitizePuzzleBoards({ jumble: { [GUEST_PLAYER_KEY]: board } }, seated)).toEqual({})

    const badCode = [
      { ...cryptogram(), progress: { ...cryptogram().progress, guesses: { '?': 'A' } } },
      { ...cryptogram(), progress: { ...cryptogram().progress, board: { ...code, cipherWords: code.cipherWords.slice(1) } } },
      { ...cryptogram(), progress: { ...cryptogram().progress, clueShown: undefined } },
      { ...cryptogram(false, true), progress: { ...cryptogram(false, true).progress, board: { ...code, hint: undefined } } }
    ]
    for (const board of badCode) expect(sanitizePuzzleBoards({ cryptogram: { [GUEST_PLAYER_KEY]: board } }, seated)).toEqual({})
  })

  it('starts empty from anything that is not a store of boards', () => {
    expect(sanitizePuzzleBoards(undefined, seated)).toEqual({})
    expect(sanitizePuzzleBoards({ chess: { [GUEST_PLAYER_KEY]: wordSearch() } }, seated)).toEqual({})
  })
})
