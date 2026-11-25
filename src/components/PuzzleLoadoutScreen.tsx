import { FadingScrollView } from '@rific/auto-paper'
import { Button, IconButton } from '@rific/feedback-press'
import type { Profile } from '@tastic/profile'
import { router, useIsFocused } from 'expo-router'
import { JSX, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text, useTheme } from 'react-native-paper'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useDispatch, useSelector, useStore } from 'react-redux'

import { JUMBLE_GAME_ID, type PuzzleGameId, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { actionType } from '@/constants/typography'
import { useCatalogActions, useCatalogVersions } from '@/hooks/useCatalog'
import { usePackSelection } from '@/hooks/usePackSelection'
import { usePlayerData } from '@/hooks/usePlayerData'
import { useProfilesActions } from '@/hooks/useProfiles'
import { usePuzzleDefaults } from '@/hooks/usePuzzleDefaults'
import { usePuzzleOptions } from '@/hooks/usePuzzleOptions'
import { usePuzzleUnlocks } from '@/hooks/usePuzzleUnlocks'
import { roundActions } from '@/redux/roundSlice'
import type { RootState } from '@/redux/store'
import { describeCryptogram } from '@/utils/cryptogram'
import { describeJumble } from '@/utils/jumble'
import { puzzleGameHref } from '@/utils/navigation'
import { getSeatPlayer } from '@/utils/packTurns'
import { MAX_PNP_PLAYERS } from '@/utils/pnpSession'
import { type CryptogramOptions, type JumbleOptions, PUZZLE_GAME_SETUP, type WordSearchOptions } from '@/utils/puzzleOptions'
import { describeWordSearch } from '@/utils/wordSearch'

import { isPlayerPickerOpen, PacksCard, PlayerRow, useSelectedPacks } from './LoadoutScreen'
import { CORNER_BAND_HEIGHT, LoadoutPressAway, LoadoutShell, useLoadoutPopoverHost } from './LoadoutShell'
import { PacksScreen, type PacksScreenHandle } from './PacksScreen'
import { PuzzleSettingPicker } from './PillPicker'
import { PuzzleGameArt } from './PuzzleArt'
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

// A group lifted over the page's tap catcher while a popover it holds is open, so the popover takes its
// own taps (zIndex only orders one parent's children).
const Group = ({ lifted, children }: { lifted: boolean; children: ReactNode }): JSX.Element => <View style={[styles.group, lifted && styles.lifted]}>{children}</View>

const PuzzleLoadoutPage = ({ game, onOpenPacks, coveredPacks, onReady }: { game: PuzzleGameId; onOpenPacks: () => void; coveredPacks: ReturnType<typeof useSelectedPacks>; onReady: () => void }): JSX.Element => {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const host = useLoadoutPopoverHost()
  const dispatch = useDispatch()
  const store = useStore<RootState>()
  const { selectPlayer } = useProfilesActions()
  const { colorGuestSeats, forgetGuestSeat } = usePlayerData()
  const session = useSelector((state: RootState) => state.round.pnp.session)
  const { options, setOption } = usePuzzleOptions(game)
  const { selectedPacks, manifest, totalUnlocked, totalAvailable, overallProgress } = coveredPacks
  const values = options as unknown as Record<string, string>
  const padding = { paddingTop: insets.top + CORNER_BAND_HEIGHT + GAP / 2, paddingBottom: insets.bottom + GAP / 2 }

  const handleFocus = useCallback(
    (seatId: string) => {
      dispatch(roundActions.focusPnpSeat(seatId))
      const player = getSeatPlayer(store.getState(), seatId)
      if (player) selectPlayer(player.profileId, player.seatId)
    },
    [dispatch, selectPlayer, store]
  )
  const handlePick = useCallback(
    (seatId: string, profile: Profile | null) => {
      dispatch(roundActions.setPnpSeatProfile({ id: seatId, profile: profile ? { id: profile.id, name: profile.name } : null }))
      if (session.focusedId === seatId) selectPlayer(profile?.id ?? null)
    },
    [dispatch, selectPlayer, session.focusedId]
  )
  const handleRemove = useCallback(
    (seatId: string) => {
      dispatch(roundActions.removePnpPlayer(seatId))
      if (!store.getState().round.pnp.session.players.some((player) => player.id === seatId)) void forgetGuestSeat(seatId)
    },
    [dispatch, forgetGuestSeat, store]
  )
  const handleReorder = useCallback((seatIds: string[]) => dispatch(roundActions.reorderPnpPlayers(seatIds)), [dispatch])
  const liftPlayers = isSeatPickerOpen(host.openId)

  useEffect(() => {
    colorGuestSeats()
  }, [colorGuestSeats, session.players])

  useEffect(() => {
    const player = getSeatPlayer(store.getState(), session.focusedId)
    if (player) selectPlayer(player.profileId, player.seatId)
  }, [selectPlayer, session.focusedId, store])

  return (
    <FadingScrollView testID='loadout-page' style={styles.flex} fadeHeight={insets.top + CORNER_BAND_HEIGHT} contentContainerStyle={[styles.page, padding]} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
      <LoadoutPressAway style={styles.pressAway} />
      <Group lifted={liftPlayers || isPlayerPickerOpen(host.openId)}>
        {session.players.length > 1 ? <SeatsRow players={session.players} focusedId={session.focusedId} standings={session.standings} showStandings={Object.values(session.standings).some((standing) => standing.played > 0)} onFocus={handleFocus} onPick={handlePick} onRemove={handleRemove} onReorder={handleReorder} /> : null}
        <PlayerRow />
      </Group>
      <PuzzleGameArt game={game} width={ART_WIDTH} height={ART_HEIGHT} />
      <Group lifted={isSettingOpen(host.openId)}>
        <View testID='puzzle-settings' style={[styles.pickers, isSettingOpen(host.openId) && styles.lifted]}>
          {PUZZLE_GAME_SETUP[game].settings.map((setting) => (
            <PuzzleSettingPicker key={setting.key} id={`${SETTING_PICKER_PREFIX}${setting.key}`} host={host} setting={setting} value={values[setting.key]} onChange={setOption} />
          ))}
        </View>
        <View style={styles.summaryRow}>
          <Text testID='puzzle-summary' variant='bodySmall' style={[styles.summary, { color: theme.colors.onSurfaceVariant }]}>
            {describe(game, options)}
          </Text>
        </View>
      </Group>
      <PacksCard packs={selectedPacks} total={manifest.length} progress={overallProgress} unlocked={totalUnlocked} available={totalAvailable} onPress={onOpenPacks} />
      <Button mode='contained' icon='play' onPress={onReady} disabled={selectedPacks.length === 0} accessibilityHint='Starts a new puzzle' style={styles.ready} contentStyle={styles.readyContent} labelStyle={actionType}>
        Ready
      </Button>
    </FadingScrollView>
  )
}

// A puzzle game's own setup screen, from its card on Home: who's playing, a picture of the game, its
// settings (each player's own), the packs its puzzles come from and Ready. No title, as Hangman's page
// has none (Jay, 2026-11-19): the picture and the pills say which game it is.
export const PuzzleLoadoutScreen = ({ game }: { game: PuzzleGameId }): JSX.Element => {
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
  const handleReady = useCallback(() => {
    if (session.players.length > 1) {
      dispatch(roundActions.startPuzzlePnpSession())
      router.push(puzzleGameHref(game, 'pnp'))
    } else {
      router.push(puzzleGameHref(game))
    }
  }, [dispatch, game, session.players.length])

  return (
    <LoadoutShell closeOverlay={closeOverlay} closeAllOverlays={closePacks} centerAction={<IconButton icon='account-plus' iconColor={theme.colors.onSurface} size={24} onPress={handleAdd} disabled={session.players.length >= MAX_PNP_PLAYERS} hitSlop={4} accessibilityLabel='Add player' />} overlays={<PacksScreen ref={packsRef} visible={packsVisible} onDismiss={closePacks} selectedKeys={selectedPackKeys} onChangeSelectedKeys={setSelectedPackKeys} packsVersion={packsVersion} onPacksChanged={refreshCustomPacks} mode={mode} difficulty={difficulty} />}>
      <PuzzleLoadoutPage game={game} onOpenPacks={openPacks} coveredPacks={packs} onReady={handleReady} />
    </LoadoutShell>
  )
}

const styles = StyleSheet.create({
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
