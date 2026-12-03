import { FadingScrollView } from '@rific/auto-paper'
import { Button, IconButton } from '@rific/feedback-press'
import { ConfirmDialog } from '@tastic/hud/chrome'
import type { Profile } from '@tastic/profile'
import { router, useIsFocused } from 'expo-router'
import { JSX, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, StyleSheet, View } from 'react-native'
import { Text, useTheme } from 'react-native-paper'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useDispatch, useSelector, useStore } from 'react-redux'

import { JUMBLE_GAME_ID, type PuzzleGameId, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { actionType } from '@/constants/typography'
import { useActivePlayer } from '@/hooks/useActivePlayer'
import { useCatalogActions, useCatalogVersions } from '@/hooks/useCatalog'
import { usePackSelection } from '@/hooks/usePackSelection'
import { usePlayerData } from '@/hooks/usePlayerData'
import { useProfilesActions } from '@/hooks/useProfiles'
import { usePuzzleDefaults } from '@/hooks/usePuzzleDefaults'
import { usePuzzleOptions } from '@/hooks/usePuzzleOptions'
import { usePuzzleUnlocks } from '@/hooks/usePuzzleUnlocks'
import { puzzleStatsActions } from '@/redux/puzzleStatsSlice'
import { roundActions } from '@/redux/roundSlice'
import type { RootState } from '@/redux/store'
import { describeCryptogram } from '@/utils/cryptogram'
import { describeJumble } from '@/utils/jumble'
import { puzzleGameHref } from '@/utils/navigation'
import { getSeatPlayer, getSeatPlayerKey } from '@/utils/packTurns'
import { GUEST_PLAYER_KEY } from '@/utils/players'
import { getSeatIdentity, getStanding, guestName, MAX_PNP_PLAYERS, type PnpStanding } from '@/utils/pnpSession'
import { isPuzzleStarted, pickUpPuzzleBoard } from '@/utils/puzzleBoards'
import { type CryptogramOptions, type JumbleOptions, PUZZLE_GAME_SETUP, turnDurationMs, type WordSearchOptions } from '@/utils/puzzleOptions'
import { getPuzzleSession, hasPuzzleTurns, pickPuzzleTurn, seatHasPuzzleTurns } from '@/utils/puzzleSession'
import { getPnpRemovalLoss } from '@/utils/roundState'
import { describeWordSearch } from '@/utils/wordSearch'

import { isPlayerPickerOpen, PacksCard, PlayerRow, removalMessage, useSelectedPacks } from './LoadoutScreen'
import { CORNER_BAND_HEIGHT, LoadoutPressAway, LoadoutShell, useLoadoutPopoverHost } from './LoadoutShell'
import { PacksScreen, type PacksScreenHandle } from './PacksScreen'
import { PuzzleSettingPicker } from './PillPicker'
import { PuzzleGameArt } from './PuzzleArt'
import { formatClock } from './PuzzleScreenParts'
import { isSeatPickerOpen, SeatsRow } from './SeatsRow'

const GUTTER = 16
const GAP = 20
// A small picture of the game: the settings are what this page is for.
const ART_WIDTH = 240
const ART_HEIGHT = 88
const SETTING_PICKER_PREFIX = 'loadout-setting-'

const describe = (game: PuzzleGameId, options: unknown): string => {
  if (game === WORD_SEARCH_GAME_ID) return describeWordSearch(options as WordSearchOptions)
  if (game === JUMBLE_GAME_ID) return describeJumble(options as JumbleOptions)
  return describeCryptogram(options as CryptogramOptions)
}

const isSettingOpen = (openId: string | null) => openId?.startsWith(SETTING_PICKER_PREFIX) ?? false

// The seats' badges show points here, never Hangman's standings.
const NO_STANDINGS: Record<string, PnpStanding> = {}

// A confirm waiting on its answer: a seat leaving, a seat switching players, New session, or a started
// puzzle abandoned for a new one.
type PendingConfirm = { kind: 'remove'; id: string; message: string } | { kind: 'switch'; id: string; profile: Profile | null; title: string; message: string } | { kind: 'clear' | 'abandon'; message: string }

// A group lifted over the page's tap catcher while a popover it holds is open, so the popover takes its
// own taps (zIndex only orders one parent's children).
const Group = ({ lifted, children }: { lifted: boolean; children: ReactNode }): JSX.Element => <View style={[styles.group, lifted && styles.lifted]}>{children}</View>

const PuzzleLoadoutPage = ({ game, onOpenPacks, coveredPacks, onReady }: { game: PuzzleGameId; onOpenPacks: () => void; coveredPacks: ReturnType<typeof useSelectedPacks>; onReady: () => void }): JSX.Element => {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const host = useLoadoutPopoverHost()
  const focused = useIsFocused()
  const dispatch = useDispatch()
  const store = useStore<RootState>()
  const { selectPlayer } = useProfilesActions()
  const { colorGuestSeats, forgetGuestSeat } = usePlayerData()
  const session = useSelector((state: RootState) => state.round.pnp.session)
  const profiles = useSelector((state: RootState) => state.profiles)
  const puzzleSession = useSelector((state: RootState) => getPuzzleSession(state.round.puzzleSessions, game))
  const { options, setOption } = usePuzzleOptions(game)
  const { key: playerKey } = useActivePlayer()
  const { selectedPackKeys } = usePackSelection()
  const waiting = useSelector((state: RootState) => state.round.puzzleBoards[game]?.[playerKey])
  const { selectedPacks, manifest, totalUnlocked, totalAvailable, overallProgress } = coveredPacks
  const values = options as unknown as Record<string, string>
  const padding = { paddingTop: insets.top + CORNER_BAND_HEIGHT + GAP / 2, paddingBottom: insets.bottom + GAP / 2 }
  const table = session.players.length > 1
  // Playing alone, the player's waiting puzzle: Ready picks it back up (one started, or one untouched and
  // still in step with their settings and packs), and one started can be abandoned for a new one, which
  // counts as a loss (Jay, 2026-12-03, as in Hangman).
  const resumes = !table && pickUpPuzzleBoard(game, waiting, options, selectedPackKeys) !== null
  const started = !table && waiting !== undefined && isPuzzleStarted(game, waiting)
  const played = hasPuzzleTurns(puzzleSession)
  const points = useMemo(() => Object.fromEntries(Object.entries(puzzleSession.standings).map(([seatId, standing]) => [seatId, standing.points])), [puzzleSession])
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null)
  const title = PUZZLE_GAME_SETUP[game].title

  // The focused seat's player is the active one: their settings and packs are the page's.
  const activateFocusedSeat = useCallback(() => {
    const state = store.getState()
    const player = getSeatPlayer(state, state.round.pnp.session.focusedId)
    if (player) selectPlayer(player.profileId, player.seatId)
  }, [store, selectPlayer])

  const handleFocus = useCallback(
    (seatId: string) => {
      dispatch(roundActions.focusPnpSeat(seatId))
      activateFocusedSeat()
    },
    [dispatch, activateFocusedSeat]
  )
  const seatProfile = useCallback(
    (seatId: string, profile: Profile | null) => {
      dispatch(roundActions.setPnpSeatProfile({ id: seatId, profile: profile ? { id: profile.id, name: profile.name } : null }))
      activateFocusedSeat()
    },
    [dispatch, activateFocusedSeat]
  )
  // Who sits in a seat: straight away when the seat hasn't played this session (in Hangman or any
  // puzzle game), after a confirm when it has, since its standing stays with the seat, as on Hangman's
  // page.
  const handlePick = useCallback(
    (seatId: string, profile: Profile | null) => {
      const state = store.getState()
      const { session: current } = state.round.pnp
      const index = current.players.findIndex((player) => player.id === seatId)
      const seat = current.players[index]
      if (!seat || (seat.profileId ?? null) === (profile?.id ?? null)) return
      if (getStanding(current, seatId).played === 0 && !seatHasPuzzleTurns(state.round.puzzleSessions, seatId)) {
        seatProfile(seatId, profile)
        return
      }
      const nextName = profile?.name ?? guestName(index)
      setConfirm({ kind: 'switch', id: seatId, profile, title: `Switch to ${nextName}?`, message: `${nextName} takes over ${getSeatIdentity(current.players, seatId, state.profiles).name}'s standing this session.` })
    },
    [store, seatProfile]
  )
  // Straight away when nothing goes with the player; a confirm first when their standing (Hangman's, or
  // their points in a puzzle game) or a word waiting for them in Hangman would, as on Hangman's page.
  const removeSeat = useCallback(
    (seatId: string) => {
      dispatch(roundActions.removePnpPlayer(seatId))
      if (store.getState().round.pnp.session.players.some((player) => player.id === seatId)) return
      activateFocusedSeat()
      void forgetGuestSeat(seatId)
    },
    [dispatch, store, activateFocusedSeat, forgetGuestSeat]
  )
  const handleRemove = useCallback(
    (seatId: string) => {
      const state = store.getState()
      const hangmanLoss = getPnpRemovalLoss(state.round.pnp, seatId)
      const loss = { ...hangmanLoss, standing: hangmanLoss.standing || seatHasPuzzleTurns(state.round.puzzleSessions, seatId) }
      if (loss.standing || loss.word) setConfirm({ kind: 'remove', id: seatId, message: removalMessage(loss) })
      else removeSeat(seatId)
    },
    [store, removeSeat]
  )
  const handleReorder = useCallback((seatIds: string[]) => dispatch(roundActions.reorderPnpPlayers(seatIds)), [dispatch])
  // This game's New session: everyone's points in it start over. Hangman's session is its own page's.
  const openNewSession = useCallback(() => setConfirm({ kind: 'clear', message: `Everyone's points in ${title} start over.` }), [title])
  const openAbandon = useCallback(() => setConfirm({ kind: 'abandon', message: "You've already started this one. Starting a new puzzle will count it as a loss." }), [])
  // The loss goes to whoever's puzzle it was, then the board draws a new one.
  const abandon = useCallback(() => {
    const state = store.getState()
    if (!waiting || state.round.puzzleBoards[game]?.[playerKey]?.id !== waiting.id) return
    dispatch(roundActions.clearPuzzleBoard({ game, playerKey, id: waiting.id }))
    dispatch(puzzleStatsActions.recordAbandon({ game, profileId: state.activePlayer.profileId }))
    onReady()
  }, [store, waiting, game, playerKey, dispatch, onReady])
  const handleConfirm = useCallback(() => {
    if (confirm?.kind === 'remove') removeSeat(confirm.id)
    else if (confirm?.kind === 'switch') seatProfile(confirm.id, confirm.profile)
    else if (confirm?.kind === 'clear') dispatch(roundActions.clearPuzzleSession(game))
    else if (confirm?.kind === 'abandon') abandon()
    setConfirm(null)
  }, [confirm, removeSeat, seatProfile, dispatch, game, abandon])
  const handleCancel = useCallback(() => setConfirm(null), [])
  const liftPlayers = isSeatPickerOpen(host.openId)

  useEffect(() => {
    colorGuestSeats()
  }, [colorGuestSeats, session.players])

  // Whenever the page is shown (a turn left a player active) and whenever the focused seat changes.
  useEffect(() => {
    if (focused) activateFocusedSeat()
  }, [focused, session.focusedId, activateFocusedSeat])

  // Whose turn Ready starts, with two or more at the table.
  const turnSeatId = pickPuzzleTurn(session.players, puzzleSession)
  // Off with nothing to draw from: a lone player's packs (unless a puzzle is waiting), or the next
  // player's while the page is theirs. Anyone else's turn shows their page instead (handleReady), as
  // Hangman's does.
  const readyDisabled = selectedPacks.length === 0 && (table ? turnSeatId === session.focusedId : !resumes)
  // A turn whose player has no pack selected shows the page as theirs, where the packs card says why and
  // Ready is off, rather than starting one that could only fail (LoadoutScreen's playTurn).
  const handleReady = useCallback(() => {
    const state = store.getState()
    const packKeys = state.playerSettings[getSeatPlayerKey(state, turnSeatId) ?? GUEST_PLAYER_KEY]?.packKeys ?? null
    const canDraw = packKeys === null ? manifest.length > 0 : manifest.some((item) => packKeys.includes(item.key))
    if (!table || canDraw) {
      onReady()
      return
    }
    if (state.round.pnp.session.focusedId === turnSeatId) return
    handleFocus(turnSeatId)
    AccessibilityInfo.announceForAccessibility(`It's ${getSeatIdentity(state.round.pnp.session.players, turnSeatId, state.profiles).name}'s turn. Choose at least one pack to play.`)
  }, [store, table, turnSeatId, manifest, onReady, handleFocus])

  // A Pass & Play turn's length only matters with two or more at the table.
  const settings = PUZZLE_GAME_SETUP[game].settings.filter((setting) => table || !setting.pnpOnly)
  const summary = table ? `${describe(game, options)}, in turns of ${formatClock(turnDurationMs(values as { timer: string }))}` : describe(game, options)

  return (
    <FadingScrollView testID='loadout-page' style={styles.flex} fadeHeight={insets.top + CORNER_BAND_HEIGHT} contentContainerStyle={[styles.page, padding]} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
      <LoadoutPressAway style={styles.pressAway} />
      <Group lifted={liftPlayers || isPlayerPickerOpen(host.openId)}>
        {/* The seats, or a lone player's picker: never both, since the seats are the players. */}
        {table ? <SeatsRow players={session.players} focusedId={session.focusedId} standings={NO_STANDINGS} showStandings={played} points={points} onFocus={handleFocus} onPick={handlePick} onRemove={handleRemove} onReorder={handleReorder} removingId={confirm?.kind === 'remove' ? confirm.id : null} onNewSession={played ? openNewSession : undefined} /> : <PlayerRow />}
      </Group>
      <PuzzleGameArt game={game} width={ART_WIDTH} height={ART_HEIGHT} />
      <Group lifted={isSettingOpen(host.openId)}>
        <View testID='puzzle-settings' style={[styles.pickers, isSettingOpen(host.openId) && styles.lifted]}>
          {settings.map((setting) => (
            <PuzzleSettingPicker key={setting.key} id={`${SETTING_PICKER_PREFIX}${setting.key}`} host={host} setting={setting} value={values[setting.key]} onChange={setOption} />
          ))}
        </View>
        <View style={styles.summaryRow}>
          <Text testID='puzzle-summary' variant='bodySmall' style={[styles.summary, { color: theme.colors.onSurfaceVariant }]}>
            {summary}
          </Text>
        </View>
      </Group>
      <PacksCard packs={selectedPacks} total={manifest.length} progress={overallProgress} unlocked={totalUnlocked} available={totalAvailable} onPress={onOpenPacks} />
      <View style={styles.actions}>
        <Button mode='contained' icon='play' onPress={handleReady} disabled={readyDisabled} accessibilityHint={table ? `Starts ${getSeatIdentity(session.players, turnSeatId, profiles).name}'s turn` : resumes ? 'Continues your puzzle' : 'Starts a new puzzle'} style={styles.ready} contentStyle={styles.readyContent} labelStyle={actionType}>
          Ready
        </Button>
        {started ? (
          <Button testID='puzzle-new' mode='text' icon='flag-outline' onPress={openAbandon} disabled={selectedPacks.length === 0} accessibilityHint='Abandons your puzzle, counted as a loss'>
            New Puzzle
          </Button>
        ) : null}
      </View>
      <ConfirmDialog visible={confirm?.kind === 'remove'} icon='account-remove-outline' title={`Remove ${confirm?.kind === 'remove' ? getSeatIdentity(session.players, confirm.id, profiles).name : ''}?`} message={confirm?.message ?? ''} confirmLabel='Remove' cancelLabel='Cancel' onConfirm={handleConfirm} onCancel={handleCancel} destructive />
      <ConfirmDialog visible={confirm?.kind === 'switch'} icon='account-switch-outline' title={confirm?.kind === 'switch' ? confirm.title : ''} message={confirm?.message ?? ''} confirmLabel='Switch' cancelLabel='Cancel' onConfirm={handleConfirm} onCancel={handleCancel} />
      <ConfirmDialog visible={confirm?.kind === 'clear'} icon='restore' title='New Session?' message={confirm?.message ?? ''} confirmLabel='New Session' cancelLabel='Cancel' onConfirm={handleConfirm} onCancel={handleCancel} />
      <ConfirmDialog visible={confirm?.kind === 'abandon'} icon='flag-outline' title='Abandon This Puzzle?' message={confirm?.message ?? ''} confirmLabel='Abandon' cancelLabel='Cancel' onConfirm={handleConfirm} onCancel={handleCancel} destructive />
    </FadingScrollView>
  )
}

// A puzzle game's own setup screen, from its card on Home: who's playing, a picture of the game, its
// settings (each player's own), the packs its puzzles come from and Ready. No title, as Hangman's page
// has none (Jay, 2026-11-19): the picture and the pills say which game it is.
export const PuzzleLoadoutScreen = ({ game, onShowHowToPlay }: { game: PuzzleGameId; onShowHowToPlay?: () => void }): JSX.Element => {
  const focused = useIsFocused()
  const dispatch = useDispatch()
  const theme = useTheme()
  const session = useSelector((state: RootState) => state.round.pnp.session)
  const { selectedPackKeys, setSelectedPackKeys } = usePackSelection()
  const { mode, difficulty } = usePuzzleDefaults()
  const { packsVersion } = useCatalogVersions()
  const { refreshCustomPacks } = useCatalogActions()
  const { unlockMap } = usePuzzleUnlocks({ enabled: focused })
  const packs = useSelectedPacks(selectedPackKeys, unlockMap, packsVersion)
  const [packsVisible, setPacksVisible] = useState(false)
  const packsRef = useRef<PacksScreenHandle>(null)
  const hasPacks = packs.selectedPacks.length > 0
  const openPacks = useCallback(() => setPacksVisible(true), [])
  const closePacks = useCallback(() => setPacksVisible(false), [])
  // Choose Packs' own pages close first, and it stays open while no pack is selected.
  const closeOverlay = useCallback(() => {
    if (!packsVisible) return false
    if (!packsRef.current?.closeTopOverlay() && hasPacks) setPacksVisible(false)
    return true
  }, [packsVisible, hasPacks])
  const handleAdd = useCallback(() => dispatch(roundActions.addPnpPlayer()), [dispatch])
  // Two or more take turns, the session's points carrying on (New session clears them); one plays alone.
  const handleReady = useCallback(() => router.push(puzzleGameHref(game, session.players.length > 1 ? 'pnp' : undefined)), [game, session.players.length])

  return (
    <LoadoutShell onShowHowToPlay={onShowHowToPlay} closeOverlay={closeOverlay} closeAllOverlays={closePacks} centerAction={<IconButton icon='account-plus' iconColor={theme.colors.onSurface} size={24} onPress={handleAdd} disabled={session.players.length >= MAX_PNP_PLAYERS} hitSlop={4} accessibilityLabel='Add player' />} overlays={<PacksScreen ref={packsRef} visible={packsVisible} onDismiss={closePacks} selectedKeys={selectedPackKeys} onChangeSelectedKeys={setSelectedPackKeys} packsVersion={packsVersion} onPacksChanged={refreshCustomPacks} mode={mode} difficulty={difficulty} />}>
      <PuzzleLoadoutPage game={game} onOpenPacks={openPacks} coveredPacks={packs} onReady={handleReady} />
    </LoadoutShell>
  )
}

const styles = StyleSheet.create({
  actions: { alignItems: 'center', alignSelf: 'stretch', gap: 4 },
  flex: { flex: 1 },
  group: { alignItems: 'center', alignSelf: 'stretch' },
  lifted: { zIndex: 2 },
  page: { alignItems: 'center', flexGrow: 1, gap: GAP, justifyContent: 'center', paddingHorizontal: GUTTER },
  pickers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  pressAway: { zIndex: 1 },
  ready: { alignSelf: 'stretch' },
  readyContent: { height: 48 },
  summary: { flex: 1, textAlign: 'center' },
  summaryRow: { alignItems: 'center', alignSelf: 'stretch', flexDirection: 'row', gap: 8, marginTop: 4 }
})
