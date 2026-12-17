import { profilesActions } from '@tastic/profile'
import { fireEvent, render, within } from '@testing-library/react-native'
import { router } from 'expo-router'
import { StyleSheet, View } from 'react-native'

import { CRYPTOGRAM_GAME_ID, JUMBLE_GAME_ID, type PuzzleGameId, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { activePlayerActions } from '@/redux/activePlayerSlice'
import { playerSettingsActions } from '@/redux/playerSettingsSlice'
import { puzzleStatsActions } from '@/redux/puzzleStatsSlice'
import { roundActions } from '@/redux/roundSlice'
import { store } from '@/redux/store'
import { loadoutFor, pickPeople, playersButton, removeSeat } from '@/testUtils/loadout'
import { Providers } from '@/testUtils/Providers'
import { puzzleGameHref } from '@/utils/navigation'
import { GUEST_PLAYER_KEY, guestSeatKey } from '@/utils/players'
import { puzzleShapeOf } from '@/utils/puzzleBoards'
import { getPuzzleManifest } from '@/utils/puzzleCatalog'
import { PUZZLE_GAME_SETUP } from '@/utils/puzzleOptions'
import { drawWordSearch, type WordSearchBoard } from '@/utils/wordSearch'

const renderPuzzleGame = (game: PuzzleGameId = WORD_SEARCH_GAME_ID) => render(<Providers>{loadoutFor(game)}</Providers>)

describe('the setup pages', () => {
  let measureInWindow: jest.SpyInstance
  beforeEach(() => {
    jest.clearAllMocks()
    store.dispatch(activePlayerActions.setActivePlayer(null))
    store.dispatch(profilesActions.setAll([]))
    store.dispatch(playerSettingsActions.reset())
    store.dispatch(roundActions.reset())
    measureInWindow = jest.spyOn(View.prototype as unknown as { measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void }, 'measureInWindow').mockImplementation((callback) => callback(120, 8, 140, 28))
  })
  afterEach(() => measureInWindow.mockRestore())

  describe('the puzzle games', () => {
    // The game's name in the header beside Back (the shell's table, Jay 2026-12-10); each pill captioned
    // with its setting.
    it.each([
      [WORD_SEARCH_GAME_ID, 'Word Search', 'GRID, MEDIUM', 'DIRECTIONS, DIAGONAL', '10 words on a 12 by 12 grid, including diagonals'],
      [JUMBLE_GAME_ID, 'Jumble', 'ROUND, 5 ANSWERS', 'LENGTH, MEDIUM', '5 answers, up to 2 words and 12 letters'],
      [CRYPTOGRAM_GAME_ID, 'Cryptogram', 'LENGTH, MEDIUM', 'HEAD START, 3 LETTERS', 'Answers up to 36 letters, with 3 code letters solved']
    ] as const)('gives %s its name, its own picture, captioned settings and Ready', async (game, title, first, second, summary) => {
      const screen = await renderPuzzleGame(game)

      expect(screen.getByRole('header', { name: title })).toBeTruthy()
      expect(screen.getByTestId(`${game}-art`, { includeHiddenElements: true })).toBeTruthy()
      expect(screen.getByLabelText(first)).toBeTruthy()
      expect(screen.getByLabelText(second)).toBeTruthy()
      expect(screen.getByTestId('puzzle-summary')).toHaveTextContent(summary)
      expect(screen.queryByText('1 Player')).toBeNull()
      expect(playersButton(screen)).toBeTruthy()

      await fireEvent.press(screen.getByLabelText('NEW PUZZLE'))
      expect(router.push).toHaveBeenCalledWith(puzzleGameHref(game))
    })

    // A setting's menu drops down over the summary and the packs card, which come after it: caught on the
    // web (2026-12-16), where the menu drew under the packs card and a tap on Large opened Choose Packs.
    it('lifts its settings over the rest of the page while a menu is open', async () => {
      const screen = await renderPuzzleGame(WORD_SEARCH_GAME_ID)
      const rowZIndex = () => StyleSheet.flatten(screen.getByTestId('puzzle-settings').props.style).zIndex

      expect(rowZIndex()).toBeUndefined()
      await fireEvent.press(screen.getByLabelText('GRID, MEDIUM'))
      expect(rowZIndex()).toBe(2)
      await fireEvent.press(screen.getByLabelText('GRID, MEDIUM'))
      expect(rowZIndex()).toBeUndefined()
    })

    // Pass & Play (Jay, 2026-11-29): a race against the clock for points, each game its own session at
    // Hangman's table (utils/puzzleSession.ts).
    describe('with two or more at the table', () => {
      it('shows the turn timer only then', async () => {
        const screen = await renderPuzzleGame()
        expect(screen.queryByLabelText('TIMER, 45 SECONDS')).toBeNull()

        await pickPeople(screen, 2)

        expect(store.getState().round.pnp.session.players).toHaveLength(2)
        expect(screen.getByLabelText('TIMER, 45 SECONDS')).toBeTruthy()
        expect(screen.getByTestId('puzzle-summary')).toHaveTextContent('10 words on a 12 by 12 grid, including diagonals, in turns of 0:45')
      })

      // The seats are the players: one player's own picker would change who plays without changing a seat.
      it('names each player once, as a seat', async () => {
        const screen = await renderPuzzleGame()
        expect(screen.getAllByLabelText('PLAYER 1')).toHaveLength(1)

        await pickPeople(screen, 2)

        expect(screen.getAllByLabelText('PLAYER 1')).toHaveLength(1)
        expect(screen.getAllByLabelText('PLAYER 2')).toHaveLength(1)
      })

      it("takes turns from Ready without touching Hangman's session", async () => {
        const screen = await renderPuzzleGame(JUMBLE_GAME_ID)
        await pickPeople(screen, 2)
        const hangman = store.getState().round.pnp

        await fireEvent.press(screen.getByLabelText('READY?'))

        expect(router.push).toHaveBeenCalledWith(puzzleGameHref(JUMBLE_GAME_ID, 'pnp'))
        expect(store.getState().round.pnp).toBe(hangman)
      })

      // Hangman's rule for a pack turn (LoadoutScreen's playTurn).
      it("shows the next player's page instead of starting a turn they have no packs for", async () => {
        store.dispatch(roundActions.addPnpPlayer())
        store.dispatch(playerSettingsActions.setPackKeys({ playerKey: GUEST_PLAYER_KEY, packKeys: [] }))
        store.dispatch(roundActions.focusPnpSeat('p2'))
        const screen = await renderPuzzleGame(JUMBLE_GAME_ID)

        await fireEvent.press(screen.getByLabelText('READY?'))

        expect(router.push).not.toHaveBeenCalled()
        expect(store.getState().round.pnp.session.focusedId).toBe('p1')
        // Theirs now, with nothing to play: Ready is off until they choose a pack.
        await fireEvent.press(screen.getByLabelText('READY?'))
        expect(router.push).not.toHaveBeenCalled()
      })

      it("starts the next player's turn while the page shows someone with no packs", async () => {
        store.dispatch(roundActions.addPnpPlayer())
        store.dispatch(roundActions.recordPuzzleTurn({ game: JUMBLE_GAME_ID, seatId: 'p1', points: 1 }))
        store.dispatch(playerSettingsActions.setPackKeys({ playerKey: GUEST_PLAYER_KEY, packKeys: [] }))
        expect(store.getState().playerSettings[guestSeatKey('p2')]?.packKeys ?? null).toBeNull()
        const screen = await renderPuzzleGame(JUMBLE_GAME_ID)

        await fireEvent.press(screen.getByLabelText('READY?'))

        expect(router.push).toHaveBeenCalledWith(puzzleGameHref(JUMBLE_GAME_ID, 'pnp'))
      })

      it("shows each seat's points in this game, and New session clears only them", async () => {
        store.dispatch(roundActions.addPnpPlayer())
        store.dispatch(roundActions.recordPuzzleTurn({ game: WORD_SEARCH_GAME_ID, seatId: 'p1', points: 6 }))
        store.dispatch(roundActions.recordPuzzleTurn({ game: JUMBLE_GAME_ID, seatId: 'p1', points: 2 }))
        const screen = await renderPuzzleGame()

        expect(screen.getByLabelText('Player 1: 6 points')).toHaveTextContent('6')
        expect(screen.getByLabelText('Player 2: 0 points')).toHaveTextContent('0')

        await fireEvent.press(screen.getByLabelText('New session'))
        expect(screen.getByText("Everyone's points in Word Search start over.")).toBeTruthy()
        await fireEvent.press(screen.getByText('New Session'))

        expect(store.getState().round.puzzleSessions[WORD_SEARCH_GAME_ID]).toBeUndefined()
        expect(store.getState().round.puzzleSessions[JUMBLE_GAME_ID]?.standings.p1).toEqual({ played: 1, points: 2 })
        expect(screen.queryByLabelText('Player 1: 6 points')).toBeNull()
      })

      it('asks before a seat with points leaves, and their points go with them', async () => {
        store.dispatch(roundActions.addPnpPlayer())
        store.dispatch(roundActions.recordPuzzleTurn({ game: CRYPTOGRAM_GAME_ID, seatId: 'p1', points: 3 }))
        const screen = await renderPuzzleGame()

        await removeSeat(screen, 'Player 1')
        expect(screen.getByText('Their standing this session goes with them.')).toBeTruthy()
        expect(store.getState().round.pnp.session.players).toHaveLength(2)
        await fireEvent.press(screen.getByText('Remove'))

        expect(store.getState().round.pnp.session.players.map((player) => player.id)).toEqual(['p2'])
        expect(store.getState().round.puzzleSessions[CRYPTOGRAM_GAME_ID]?.standings).toEqual({})
      })
    })

    it("opens the game's How to Play cards from Settings' row", async () => {
      const screen = await renderPuzzleGame(JUMBLE_GAME_ID)

      await fireEvent.press(screen.getByLabelText('Settings'))
      await fireEvent.press(screen.getByText('How to Play'))

      expect(await screen.findByText('Spell the Answer')).toBeTruthy()
    })

    it("saves a change as this player's, for this game alone", async () => {
      const screen = await renderPuzzleGame(JUMBLE_GAME_ID)

      await fireEvent.press(screen.getByLabelText('ROUND, 5 ANSWERS'))
      await fireEvent.press(screen.getByText('10 answers'))

      expect(store.getState().playerSettings[GUEST_PLAYER_KEY].puzzles).toEqual({ [JUMBLE_GAME_ID]: { answers: '10' } })
      expect(store.getState().playerSettings[GUEST_PLAYER_KEY].difficulty).toBe('any')
      expect(screen.getByTestId('puzzle-summary')).toHaveTextContent('10 answers, up to 2 words and 12 letters')

      expect(screen.queryByLabelText('Reset settings')).toBeNull()
    })

    it('has nothing to play with no pack selected', async () => {
      store.dispatch(playerSettingsActions.setPackKeys({ playerKey: GUEST_PLAYER_KEY, packKeys: [] }))
      const screen = await renderPuzzleGame()

      await fireEvent.press(screen.getByLabelText('NEW PUZZLE'))
      expect(router.push).not.toHaveBeenCalled()
    })

    // A puzzle left part way is saved (Jay, 2026-12-03): Ready picks it back up, and starting a new one
    // over it abandons it, which counts as a loss, as in Hangman.
    describe("the player's waiting puzzle", () => {
      const pack = getPuzzleManifest().sort((a, b) => b.count - a.count)[0].key
      const grid = drawWordSearch([pack], PUZZLE_GAME_SETUP[WORD_SEARCH_GAME_ID].defaults as never) as WordSearchBoard
      const leave = (found: number, playerKey = GUEST_PLAYER_KEY) =>
        store.dispatch(
          roundActions.startPuzzleBoard({
            game: WORD_SEARCH_GAME_ID,
            playerKey,
            board: { id: 'left', options: puzzleShapeOf(PUZZLE_GAME_SETUP[WORD_SEARCH_GAME_ID].defaults), elapsedMs: 30_000, hints: 0, progress: { board: grid, found: grid.words.slice(0, found).map(({ id, start, end }) => ({ id, start, end })), revealed: [] } }
          })
        )
      const waiting = () => store.getState().round.puzzleBoards[WORD_SEARCH_GAME_ID]?.[GUEST_PLAYER_KEY]

      beforeEach(() => store.dispatch(puzzleStatsActions.reset()))

      // Jay, 2026-12-16: "When nothings started I think it should just be NEW PUZZLE, on it's own, not READY?"
      it('says NEW PUZZLE, on its own, with nothing started', async () => {
        const fresh = await renderPuzzleGame()
        expect(fresh.getByLabelText('NEW PUZZLE')).toBeTruthy()
        expect(fresh.queryByLabelText('READY?')).toBeNull()
        expect(fresh.queryByLabelText('CONTINUE')).toBeNull()
        expect(fresh.queryByTestId('second-action-holder')).toBeNull()
        await fresh.unmount()

        // An untouched one is just what Ready picks back up: new to the player.
        leave(0)
        const untouched = await renderPuzzleGame()
        expect(untouched.getByLabelText('NEW PUZZLE')).toBeTruthy()
        expect(untouched.queryByTestId('second-action-holder')).toBeNull()
      })

      // Jay, 2026-12-16, of READY? over a New Puzzle link: "they should be in line, and it should be continue or new".
      it('continues a started puzzle from CONTINUE, NEW beside it, even with no pack selected', async () => {
        leave(1)
        store.dispatch(playerSettingsActions.setPackKeys({ playerKey: GUEST_PLAYER_KEY, packKeys: [] }))
        const screen = await renderPuzzleGame()

        const row = within(screen.getByTestId('ready-row'))
        expect(row.getByLabelText('CONTINUE')).toBeTruthy()
        expect(row.getByLabelText('NEW')).toBeTruthy()
        expect(screen.queryByLabelText('READY?')).toBeNull()
        // NEW has nothing to draw from.
        expect(screen.getByTestId('second-action-holder').props).toMatchObject({ pointerEvents: 'none', accessibilityState: { disabled: true } })

        await fireEvent.press(screen.getByLabelText('CONTINUE'))
        expect(router.push).toHaveBeenCalledWith(puzzleGameHref(WORD_SEARCH_GAME_ID))
        expect(waiting()?.id).toBe('left')
      })

      it('abandons a started puzzle for a new one only once confirmed, counting it as a loss', async () => {
        leave(2)
        const screen = await renderPuzzleGame()

        await fireEvent.press(screen.getByLabelText('NEW'))
        expect(screen.getByText('Abandon This Puzzle?')).toBeTruthy()
        await fireEvent.press(screen.getByText('Cancel'))
        expect(waiting()?.id).toBe('left')
        expect(router.push).not.toHaveBeenCalled()

        await fireEvent.press(screen.getByLabelText('NEW'))
        await fireEvent.press(screen.getByText('Abandon'))
        expect(waiting()).toBeUndefined()
        expect(store.getState().puzzleStats.device[WORD_SEARCH_GAME_ID]).toMatchObject({ abandoned: 1, solved: 0 })
        expect(router.push).toHaveBeenCalledWith(puzzleGameHref(WORD_SEARCH_GAME_ID))
        expect(screen.queryByLabelText('NEW')).toBeNull()
        expect(screen.getByLabelText('NEW PUZZLE')).toBeTruthy()
      })

      it("charges the loss to whoever's puzzle it is", async () => {
        store.dispatch(profilesActions.setAll([{ id: 'profile-a', name: 'Alice', color: '#2196f3', tag: 'A', createdAt: 1, updatedAt: 1 }]))
        leave(1, 'profile-a')
        // The page plays as its seat's player.
        store.dispatch(roundActions.setPnpSeatProfile({ id: 'p1', profile: { id: 'profile-a', name: 'Alice' } }))
        store.dispatch(activePlayerActions.setActivePlayer('profile-a'))
        const screen = await renderPuzzleGame()

        await fireEvent.press(screen.getByLabelText('NEW'))
        await fireEvent.press(screen.getByText('Abandon'))
        expect(store.getState().puzzleStats.profiles['profile-a']?.[WORD_SEARCH_GAME_ID]?.abandoned).toBe(1)
        expect(store.getState().puzzleStats.device[WORD_SEARCH_GAME_ID]?.abandoned).toBe(1)
      })

      it('leaves it alone with two or more at the table, who take turns', async () => {
        leave(1)
        const screen = await renderPuzzleGame()
        await pickPeople(screen, 2)

        // READY?, alone: there it starts the next player's turn.
        expect(screen.queryByLabelText('NEW')).toBeNull()
        expect(screen.queryByLabelText('CONTINUE')).toBeNull()
        await fireEvent.press(screen.getByLabelText('READY?'))
        expect(waiting()?.id).toBe('left')
      })
    })
  })
})
