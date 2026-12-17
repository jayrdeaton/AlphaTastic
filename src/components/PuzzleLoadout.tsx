import { ConfirmDialog } from '@tastic/hud/chrome'
import type { GameLoadout, LoadoutOptionsProps } from '@tastic/shell'
import { router, useIsFocused } from 'expo-router'
import { useCallback, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, StyleSheet, View } from 'react-native'
import { Text, useTheme } from 'react-native-paper'
import { useDispatch, useSelector, useStore } from 'react-redux'

import { JUMBLE_GAME_ID, type PuzzleGameId, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { useActivePlayer } from '@/hooks/useActivePlayer'
import { useActivateFocusedSeat, useTableFocus } from '@/hooks/useAlphaTable'
import { useCatalogActions, useCatalogVersions } from '@/hooks/useCatalog'
import { usePackSelection } from '@/hooks/usePackSelection'
import { usePuzzleDefaults } from '@/hooks/usePuzzleDefaults'
import { usePuzzleOptions } from '@/hooks/usePuzzleOptions'
import { usePuzzleUnlocks } from '@/hooks/usePuzzleUnlocks'
import { puzzleStatsActions } from '@/redux/puzzleStatsSlice'
import { roundActions } from '@/redux/roundSlice'
import type { RootState } from '@/redux/store'
import { describeCryptogram } from '@/utils/cryptogram'
import { describeJumble } from '@/utils/jumble'
import { puzzleGameHref } from '@/utils/navigation'
import { getSeatPlayerKey } from '@/utils/packTurns'
import { GUEST_PLAYER_KEY } from '@/utils/players'
import { getSeatIdentity, getStanding } from '@/utils/pnpSession'
import { isPuzzleStarted, pickUpPuzzleBoard } from '@/utils/puzzleBoards'
import { type CryptogramOptions, type JumbleOptions, PUZZLE_GAME_SETUP, turnDurationMs, type WordSearchOptions } from '@/utils/puzzleOptions'
import { formatPoints, getPuzzleSession, hasPuzzleTurns, pickPuzzleTurn, seatHasPuzzleTurns } from '@/utils/puzzleSession'
import { describeWordSearch } from '@/utils/wordSearch'

import { NEW_HINT, PacksCard, readyHint, readyLabel, seatRemovalMessage, useSelectedPacks } from './HangmanLoadout'
import { LoadoutPage, useLoadoutBack } from './LoadoutContext'
import { PacksScreen, type PacksScreenHandle } from './PacksScreen'
import { PuzzleSettingPicker } from './PillPicker'
import { PuzzleGameArt } from './PuzzleArt'
import { formatClock } from './PuzzleScreenParts'

const GAP = 20
// The game's 480pt column, centered, on a wide screen.
const MAX_PAGE_WIDTH = 480
// A small picture of the game: the settings are what this page is for.
const ART_WIDTH = 240
const ART_HEIGHT = 88
const SETTING_PICKER_PREFIX = 'loadout-setting-'

const describe = (game: PuzzleGameId, options: unknown): string => {
  if (game === WORD_SEARCH_GAME_ID) return describeWordSearch(options as WordSearchOptions)
  if (game === JUMBLE_GAME_ID) return describeJumble(options as JumbleOptions)
  return describeCryptogram(options as CryptogramOptions)
}

// A puzzle game's part of its setup page, the shell's table (Jay, 2026-12-10, as Hangman's): who's playing
// (the seats, each player's own settings and packs, perPlayer), a picture of the game, its settings, the
// packs its puzzles come from, and Ready. One player plays alone, picking up their waiting puzzle; two or
// more race by turns, each turn's player the fair pick (utils/puzzleSession.ts), the seats' badges showing
// this game's points.
export const usePuzzleLoadout = (game: PuzzleGameId): GameLoadout => {
  const theme = useTheme()
  const focused = useIsFocused()
  const dispatch = useDispatch()
  const store = useStore<RootState>()
  useTableFocus()
  const activateFocusedSeat = useActivateFocusedSeat()
  const session = useSelector((state: RootState) => state.round.pnp.session)
  const puzzleSession = useSelector((state: RootState) => getPuzzleSession(state.round.puzzleSessions, game))
  const { options: values, setOption } = usePuzzleOptions(game)
  const { key: playerKey } = useActivePlayer()
  const { selectedPackKeys, setSelectedPackKeys } = usePackSelection()
  const { mode, difficulty } = usePuzzleDefaults()
  const { packsVersion } = useCatalogVersions()
  const { refreshCustomPacks } = useCatalogActions()
  const { unlockMap } = usePuzzleUnlocks({ enabled: focused })
  const { selectedPacks, manifest, totalUnlocked, totalAvailable, overallProgress } = useSelectedPacks(selectedPackKeys, unlockMap, packsVersion)
  const waiting = useSelector((state: RootState) => state.round.puzzleBoards[game]?.[playerKey])
  const table = session.players.length > 1
  const title = PUZZLE_GAME_SETUP[game].title
  // Playing alone, the player's waiting puzzle: Ready picks it back up (one started, or one untouched and
  // still in step with their settings and packs), and one started can be abandoned for a new one, which
  // counts as a loss (Jay, 2026-12-03, as in Hangman).
  const resumes = !table && pickUpPuzzleBoard(game, waiting, values, selectedPackKeys) !== null
  const started = !table && waiting !== undefined && isPuzzleStarted(game, waiting)
  const played = hasPuzzleTurns(puzzleSession)

  const [packsVisible, setPacksVisible] = useState(false)
  const [abandoning, setAbandoning] = useState(false)
  const packsRef = useRef<PacksScreenHandle>(null)
  const hasPacks = selectedPacks.length > 0
  const openPacks = useCallback(() => setPacksVisible(true), [])
  const closePacks = useCallback(() => setPacksVisible(false), [])
  // Choose Packs' own pages close first, and it stays open while no pack is selected.
  const closeOverlay = useCallback(() => {
    if (!packsVisible) return false
    if (!packsRef.current?.closeTopOverlay() && hasPacks) setPacksVisible(false)
    return true
  }, [packsVisible, hasPacks])
  useLoadoutBack(closeOverlay, closePacks)

  // Two or more take turns, the session's points carrying on (New session clears them); one plays alone.
  const play = useCallback(() => router.push(puzzleGameHref(game, store.getState().round.pnp.session.players.length > 1 ? 'pnp' : undefined)), [game, store])
  // Whose turn Ready starts, with two or more at the table.
  const turnSeatId = pickPuzzleTurn(session.players, puzzleSession)
  // Off with nothing to draw from: a lone player's packs (unless a puzzle is waiting), or the next player's
  // while the page is theirs. Anyone else's turn shows their page instead (onReady), as Hangman's does.
  const readyDisabled = selectedPacks.length === 0 && (table ? turnSeatId === session.focusedId : !resumes)
  // A turn whose player has no pack selected shows the page as theirs, where the packs card says why and
  // Ready is off, rather than starting one that could only fail.
  const onReady = useCallback(() => {
    const state = store.getState()
    const packKeys = state.playerSettings[getSeatPlayerKey(state, turnSeatId) ?? GUEST_PLAYER_KEY]?.packKeys ?? null
    const canDraw = packKeys === null ? manifest.length > 0 : manifest.some((item) => packKeys.includes(item.key))
    if (!table || canDraw) {
      play()
      return
    }
    if (state.round.pnp.session.focusedId === turnSeatId) return
    dispatch(roundActions.focusPnpSeat(turnSeatId))
    activateFocusedSeat()
    AccessibilityInfo.announceForAccessibility(`It's ${getSeatIdentity(state.round.pnp.session.players, turnSeatId, state.profiles).name}'s turn. Choose at least one pack to play.`)
  }, [store, table, turnSeatId, manifest, play, dispatch, activateFocusedSeat])

  // NEW, beside CONTINUE once a puzzle is started: asks first (abandoning).
  const secondAction = useMemo(() => (started ? { label: 'NEW', onPress: () => setAbandoning(true), accessibilityHint: NEW_HINT, disabled: !hasPacks } : undefined), [started, hasPacks])
  // The loss goes to whoever's puzzle it was, then the board draws a new one.
  const abandon = useCallback(() => {
    setAbandoning(false)
    const state = store.getState()
    if (!waiting || state.round.puzzleBoards[game]?.[playerKey]?.id !== waiting.id) return
    dispatch(roundActions.clearPuzzleBoard({ game, playerKey, id: waiting.id }))
    dispatch(puzzleStatsActions.recordAbandon({ game, profileId: state.activePlayer.profileId }))
    play()
  }, [store, waiting, game, playerKey, dispatch, play])

  // A Pass & Play turn's length only matters with two or more at the table.
  const settings = PUZZLE_GAME_SETUP[game].settings.filter((setting) => table || !setting.pnpOnly)
  const optionIds = useMemo(() => PUZZLE_GAME_SETUP[game].settings.map((setting) => `${SETTING_PICKER_PREFIX}${setting.key}`), [game])
  const valuesByKey = values as unknown as Record<string, string>
  const summary = table ? `${describe(game, values)}, in turns of ${formatClock(turnDurationMs(valuesByKey as { timer: string }))}` : describe(game, values)

  const options = useCallback(
    ({ host, covered }: LoadoutOptionsProps) => (
      <LoadoutPage host={host} covered={covered}>
        <View testID='loadout-options' style={styles.column}>
          <PuzzleGameArt game={game} width={ART_WIDTH} height={ART_HEIGHT} />
          {/* Over the summary and the packs card while one of its menus is open, since the menu drops down
            over them (zIndex only orders one parent's children), as Hangman's settings row is. */}
          <View testID='puzzle-settings' style={[styles.pickers, host.openId !== null && optionIds.includes(host.openId) && styles.pickersOpen]}>
            {settings.map((setting) => (
              <PuzzleSettingPicker key={setting.key} id={`${SETTING_PICKER_PREFIX}${setting.key}`} host={host} setting={setting} value={valuesByKey[setting.key]} onChange={setOption} />
            ))}
          </View>
          <View style={styles.summaryRow}>
            <Text testID='puzzle-summary' variant='bodySmall' style={[styles.summary, { color: theme.colors.onSurfaceVariant }]}>
              {summary}
            </Text>
          </View>
          <PacksCard packs={selectedPacks} total={manifest.length} progress={overallProgress} unlocked={totalUnlocked} available={totalAvailable} onPress={openPacks} />
        </View>
      </LoadoutPage>
    ),
    [game, settings, optionIds, valuesByKey, setOption, theme.colors.onSurfaceVariant, summary, selectedPacks, manifest.length, overallProgress, totalUnlocked, totalAvailable, openPacks]
  )

  // Each seat's points in this game, once anyone has played a turn.
  const badge = useCallback(
    (id: string) => {
      if (!played) return null
      const points = puzzleSession.standings[id]?.points ?? 0
      return { text: `${points}`, spoken: formatPoints(points) }
    },
    [played, puzzleSession]
  )
  // This game's New session: everyone's points in it start over. Hangman's session is its own page's.
  const newSession = useMemo(() => (played ? { message: `Everyone's points in ${title} start over.`, onConfirm: () => dispatch(roundActions.clearPuzzleSession(game)) } : null), [played, title, dispatch, game])
  const removal = useCallback((id: string) => seatRemovalMessage(store.getState(), id), [store])
  // Who sits in a seat: straight away when the seat hasn't played this session (in Hangman or any puzzle
  // game), after a confirm when it has, since its standing stays with the seat.
  const switchMessage = useCallback(
    (id: string, nextName: string) => {
      const state = store.getState()
      const { session: current } = state.round.pnp
      if (getStanding(current, id).played === 0 && !seatHasPuzzleTurns(state.round.puzzleSessions, id)) return null
      return `${nextName} takes over ${getSeatIdentity(current.players, id, state.profiles).name}'s standing this session.`
    },
    [store]
  )
  const tableLoadout = useMemo(() => ({ perPlayer: true, badge, newSession, removalMessage: removal, switchMessage }), [badge, newSession, removal, switchMessage])

  return {
    roundSettings: NO_SETTINGS,
    options,
    optionIds,
    randomize: NOTHING,
    reset: NOTHING,
    seatControl: NO_CONTROL,
    table: tableLoadout,
    onReady,
    readyDisabled,
    readyLabel: readyLabel(table, started),
    readyHint: readyHint(table, started),
    secondAction,
    overlays: (
      <>
        <PacksScreen ref={packsRef} visible={packsVisible} onDismiss={closePacks} selectedKeys={selectedPackKeys} onChangeSelectedKeys={setSelectedPackKeys} packsVersion={packsVersion} onPacksChanged={refreshCustomPacks} mode={mode} difficulty={difficulty} />
        <ConfirmDialog visible={abandoning} icon='flag-outline' title='Abandon This Puzzle?' message="You've already started this one. Starting a new puzzle will count it as a loss." confirmLabel='Abandon' cancelLabel='Cancel' onConfirm={abandon} onCancel={() => setAbandoning(false)} destructive />
      </>
    )
  }
}

// The puzzle games' rounds have no settings the shell commits (Ready is the game's own, onReady), no
// randomize or reset (Jay, 2026-11-19), and no controls of a seat's own.
const NO_SETTINGS = {}
const NOTHING = (): void => {}
const NO_CONTROL = (): undefined => undefined

const styles = StyleSheet.create({
  column: { alignItems: 'center', alignSelf: 'center', gap: GAP, maxWidth: MAX_PAGE_WIDTH, width: '100%' },
  pickers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  pickersOpen: { zIndex: 2 },
  summary: { flex: 1, textAlign: 'center' },
  summaryRow: { alignItems: 'center', alignSelf: 'stretch', flexDirection: 'row', gap: 8, marginTop: -GAP + 4 }
})
