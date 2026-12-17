import { Pressable, type PressableProps, SegmentedButtons, Switch } from '@rific/feedback-press'
import { WELL_SHADOW } from '@tastic/hud/chrome'
import type { GameLoadout, LoadoutOptionsProps } from '@tastic/shell'
import { router } from 'expo-router'
import { JSX, memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native'
import { Avatar, Icon, ProgressBar, Text, useTheme } from 'react-native-paper'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useDispatch, useSelector, useStore } from 'react-redux'

import { SOURCE_FADE_MS } from '@/constants/loadoutMotion'
import { labelType } from '@/constants/typography'
import { useActivePlayer } from '@/hooks/useActivePlayer'
import { useActivateFocusedSeat, useTableFocus } from '@/hooks/useAlphaTable'
import { useAutoSaveCustom } from '@/hooks/useAutoSaveCustom'
import { useCatalogActions, useCatalogVersions } from '@/hooks/useCatalog'
import { usePackSelection } from '@/hooks/usePackSelection'
import { usePuzzleDefaults } from '@/hooks/usePuzzleDefaults'
import { usePuzzleUnlocks } from '@/hooks/usePuzzleUnlocks'
import { useSelectArt } from '@/hooks/useSelectArt'
import { useStartSolo } from '@/hooks/useStartSolo'
import type { DifficultyFilter } from '@/redux/playerSettingsSlice'
import { roundActions, selectSoloRound } from '@/redux/roundSlice'
import type { RootState } from '@/redux/store'
import type { GameMode } from '@/types/gameModes'
import type { GameStartPayload } from '@/types/gameSession'
import { alert } from '@/utils/alert'
import { commaString } from '@/utils/commaString'
import { isCustomPackKey } from '@/utils/customPacks'
import { gameHref } from '@/utils/navigation'
import { packGroupColors, packGroupIcon, packGroupLabel } from '@/utils/packGroupStyle'
import { packNamesBudget, summarizePackNames } from '@/utils/packSummary'
import { getPackTurnPlan, getSeatPlayerKey } from '@/utils/packTurns'
import { GUEST_PLAYER_KEY } from '@/utils/players'
import { getFocusedSeat, getSeatIdentity, getStanding, hasStandings, type WordSource } from '@/utils/pnpSession'
import { getPuzzleManifest, type PuzzleManifestItem } from '@/utils/puzzleCatalog'
import { resolvePuzzle } from '@/utils/puzzlePicker'
import { seatHasPuzzleTurns } from '@/utils/puzzleSession'
import { getPnpRemovalLoss, hasUnfinishedGuesses, isRoundPlayable } from '@/utils/roundState'
import { getManifestUnlockProgress } from '@/utils/unlocks'

import { ArtRow } from './ArtRow'
import { LoadoutPage, useLoadoutBack, useLoadoutCovered, useLoadoutMotion, useLoadoutPopoverHost } from './LoadoutContext'
import { PacksScreen, type PacksScreenHandle } from './PacksScreen'
import { DifficultyPicker } from './PillPicker'

// The Difficulty picker's popover id on the page's popover host, beside the seats' menus.
export const DIFFICULTY_PICKER_ID = 'loadout-difficulty'
const OPTION_IDS = [DIFFICULTY_PICKER_ID]
const isSettingOpen = (openId: string | null) => openId === DIFFICULTY_PICKER_ID

// The packs card's names line: two lines of it at most, across the card inside the page's gutters
// (the game's 480pt column on the web), its padding, the icon and the chevron.
const PACK_NAMES_LINES = 2
const PACK_NAMES_INSET = 2 * 16 + 2 * 16 + 40 + 12 + 24 + 12
const MAX_PAGE_WIDTH = 480
// The names are the card's title, in the pills' lettering (labelType: the sketch font's heavier pen, in
// capitals): its capitals average about 0.62 of the type's size with the spaces between words, counted
// a little wide, as packNamesBudget's own default is.
const TITLE_CHAR_WIDTH = 0.66 * (labelType.fontSize ?? 14)

// The packs card's bar shows from 1% (Jay, 2026-10-18), where its fill starts to show.
const MIN_SHOWN_PROGRESS = 0.01

// One of the page's cards (the packs card, Keep Each Word): a raised, rounded surface in `color`, the
// whole of it one press. Drawn here rather than with Paper's Card, whose press area is only as tall as
// its content, so a card stretched to fill the word sources' cell (`fill`, see SourceSwap) would have
// had a band at each edge that took no taps.
type PageCardProps = Omit<PressableProps, 'children' | 'style'> & { color: string; fill: boolean; children: ReactNode }
const PageCard = ({ color, fill, children, ...props }: PageCardProps): JSX.Element => {
  const theme = useTheme()
  return (
    <Pressable {...props} style={[styles.card, styles.cardSurface, { backgroundColor: color, borderRadius: 3 * theme.roundness }, fill && styles.cardFill]}>
      <View style={[styles.cardContent, fill && styles.cardFill]}>{children}</View>
    </Pressable>
  )
}

type PacksCardProps = {
  // The selected packs, in Choose Packs' order (the player's own packs first).
  packs: PuzzleManifestItem[]
  total: number
  // How much of the selected packs the player has unlocked, 0 to 1, for the bar.
  progress: number
  // The same, in puzzles, for a screen reader.
  unlocked: number
  available: number
  onPress: () => void
  // Fills its parent's height (the word sources' cell).
  fill?: boolean
}

// Which packs the focused player's puzzles come from. One card in Hangman's card language (the pack
// rows' tinted card and icon badge), opening Choose Packs (58 packs are too many for a popover): "12 of
// 58 packs" over the selected packs' names in one line, cut short with how many more there are
// (summarizePackNames), so it never runs long, then a bar of how much of them is unlocked. Every pack
// is just "All 58 packs", since new packs join it too; none says why Ready is off. Its badge and tint
// are a list's, unless every pack selected is of one category (one pack, or Brands & Products and
// Companies, both Business): then they're that category's, the way its rows in Choose Packs look (a
// custom pack's category is Custom, as PackRow has it).
export const PacksCard = memo(({ packs, total, progress, unlocked, available, onPress, fill = false }: PacksCardProps): JSX.Element => {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const selected = packs.length
  const all = selected === total
  // The packs themselves are the headline, the count the detail (Jay, 2026-10-18): "Brands & Products
  // and Companies" over "2 of 58 packs".
  const names = useMemo(() => packs.map((item) => item.label), [packs])
  // With every pack, the whole set is the list.
  const some = !all && selected > 0
  const title = all ? `All ${commaString(total)} packs` : selected === 0 ? 'No packs' : summarizePackNames(names, packNamesBudget(Math.min(width, MAX_PAGE_WIDTH) - PACK_NAMES_INSET, PACK_NAMES_LINES, TITLE_CHAR_WIDTH))
  const detail = all ? 'Every pack, new ones included' : selected === 0 ? 'Choose at least one pack to play.' : `${commaString(selected)} of ${commaString(total)} packs`
  // A screen reader hears the count first, then which packs.
  const spoken = selected === 0 ? `${title}. ${detail}` : some ? `${detail}. ${title}. ${commaString(unlocked)} of ${commaString(available)} puzzles unlocked` : `${title}. ${detail}. ${commaString(unlocked)} of ${commaString(available)} puzzles unlocked`
  // The one category every selected pack is of (undefined is Custom's), when they share one.
  const oneCategory = !all && selected > 0 && new Set(packs.map((item) => packGroupLabel(item.group))).size === 1
  const group = oneCategory ? packs[0].group : undefined
  const look = useMemo(() => (oneCategory ? { icon: packGroupIcon(group), ...packGroupColors(group, theme) } : { icon: 'format-list-checks', color: theme.colors.tertiary, onColor: theme.colors.onTertiary, container: theme.colors.tertiaryContainer, onContainer: theme.colors.onTertiaryContainer }), [oneCategory, group, theme])
  // The whole card is the one button, the count first, then which packs.
  return (
    <PageCard testID='packs-card' color={look.container} onPress={onPress} fill={fill} accessibilityRole='button' accessibilityLabel={spoken} accessibilityHint='Opens Choose Packs'>
      <Avatar.Icon size={40} icon={look.icon} color={look.onColor} style={{ backgroundColor: look.color }} testID='packs-card-badge' />
      <View style={styles.cardText}>
        <Text variant='titleMedium' style={[labelType, { color: look.onContainer }]}>
          {title}
        </Text>
        <Text variant='bodyMedium' style={[styles.cardDetail, { color: look.onContainer }]}>
          {detail}
        </Text>
        {/* Only once its fill can be seen: an empty track reads like a broken slider, and a few puzzles
                of every pack's 19,643 would still draw one. */}
        {selected > 0 && progress >= MIN_SHOWN_PROGRESS ? (
          <View style={styles.progressWrapper}>
            <ProgressBar progress={progress} color={look.color} style={[styles.progressBar, { backgroundColor: theme.colors.surface }]} />
          </View>
        ) : null}
      </View>
      <Icon source='chevron-right' size={24} color={look.onContainer} />
    </PageCard>
  )
})
PacksCard.displayName = 'PacksCard'

// Whether each written word is kept (useAutoSaveCustom: the Pass & Play pack), for a table writing its
// own words: a card like the packs card, in the secondary colors, the whole card switching it as well
// as its switch.
const KeepWordsCard = memo(({ value, onChange, fill = false }: { value: boolean; onChange: (value: boolean) => void; fill?: boolean }): JSX.Element => {
  const theme = useTheme()
  const toggle = useCallback(() => onChange(!value), [onChange, value])
  return (
    <PageCard testID='keep-words-card' color={theme.colors.secondaryContainer} onPress={toggle} fill={fill}>
      <Avatar.Icon size={40} icon='content-save-outline' color={theme.colors.onSecondary} style={{ backgroundColor: theme.colors.secondary }} />
      <View style={styles.cardText}>
        <Text variant='titleMedium' style={[labelType, { color: theme.colors.onSecondaryContainer }]}>
          Keep Each Word
        </Text>
        <Text variant='bodyMedium' style={[styles.cardDetail, { color: theme.colors.onSecondaryContainer }]}>
          Saves every word to your Pass & Play pack
        </Text>
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel='Keep each word' />
    </PageCard>
  )
})
KeepWordsCard.displayName = 'KeepWordsCard'

type SettingsRowProps = {
  difficulty: DifficultyFilter
  onChangeDifficulty: (value: DifficultyFilter) => void
  // Off while the table writes its own words, which have no difficulty to pick.
  showDifficulty: boolean
}

// The player's settings under their art: Difficulty, centered. While the table writes its own words,
// which have no difficulty, a line saying how that plays holds its place, so switching Packs and
// Write-In moves nothing (Jay, 2026-11-19: the row was the pill's 44pt one way and the reset button's
// 40 the other, and the reset went). Over what comes after it while Difficulty's popover is open, since
// it drops down over the packs card and Ready (zIndex only orders one parent's children).
const SettingsRow = memo(({ difficulty, onChangeDifficulty, showDifficulty }: SettingsRowProps): JSX.Element => {
  const host = useLoadoutPopoverHost()
  const theme = useTheme()
  return (
    <View testID='loadout-settings-row' style={[styles.settingsRow, isSettingOpen(host.openId) && styles.settingsRowOpen]}>
      {showDifficulty ? (
        <DifficultyPicker id={DIFFICULTY_PICKER_ID} host={host} value={difficulty} onChange={onChangeDifficulty} />
      ) : (
        <Text variant='bodyMedium' numberOfLines={2} style={[styles.writeNote, { color: theme.colors.onSurfaceVariant }]}>
          Players take turns writing words for each other.
        </Text>
      )}
    </View>
  )
})
SettingsRow.displayName = 'SettingsRow'

// The player's art, as a row of tiles (ArtRow), held still while the page is out of sight.
const PageArtRow = ({ selected, onSelect }: { selected: GameMode; onSelect: (mode: GameMode) => void }): JSX.Element => {
  const covered = useLoadoutCovered()
  return (
    <View style={styles.artRow}>
      <ArtRow selected={selected} onSelect={onSelect} paused={covered} />
    </View>
  )
}

type ChoiceOption = { value: string; label: string; icon: string }

// Two side by side, one picked (Paper's SegmentedButtons), in the primary colors Choose Packs' filter
// uses, raised off the board like the pills, its labels lettered like theirs (labelType). An open
// popover closes first.
const SegmentedChoice = memo(({ value, options, onChange, testID }: { value: string; options: readonly ChoiceOption[]; onChange: (value: string) => void; testID?: string }): JSX.Element => {
  const theme = useTheme()
  const { close } = useLoadoutPopoverHost()
  const buttons = useMemo(() => options.map((option) => ({ ...option, checkedColor: theme.colors.onPrimary, uncheckedColor: theme.colors.onPrimaryContainer, labelStyle: labelType, style: { backgroundColor: option.value === value ? theme.colors.primary : theme.colors.primaryContainer } })), [options, value, theme.colors.primary, theme.colors.onPrimary, theme.colors.primaryContainer, theme.colors.onPrimaryContainer])
  const handleChange = useCallback(
    (next: string | string[]) => {
      close()
      if (typeof next === 'string') onChange(next)
    },
    [close, onChange]
  )
  return <SegmentedButtons testID={testID} value={value} onValueChange={handleChange} buttons={buttons} style={styles.segmented} />
})
SegmentedChoice.displayName = 'SegmentedChoice'

// Where the table's words come from (Jay, 2026-10-18): the packs, each player's own, taking turns,
// or the players write them for each other, which takes two. Both labels fit a 360pt phone.
const SOURCE_OPTIONS: ChoiceOption[] = [
  { value: 'packs', label: 'Packs', icon: 'cards-outline' },
  { value: 'write', label: 'Write-In', icon: 'pencil-outline' }
]

// The card each word source shows under the choice and the settings row (Jay, 2026-10-18): both always
// mounted, laid over each other in one cell, the chosen one over the other, cross-fading on a switch.
// The one not chosen is invisible, untouchable and out of a screen reader's way (on the web also out of
// the keyboard's, once it has faded: CSS's visibility, which a transition holds back until the fade is
// over).
//
// The cell is as tall as the taller card, and both cards fill it (their `fill`), so a switch moves
// nothing on the page (Jay, 2026-11-19: it used to keep only the chosen card's height, and the centered
// page shifted by half the difference). A table of one only ever plays from the packs, so it has no
// Write-In card to make room for.
type SourceSwapProps = {
  source: WordSource
  choice: ReactNode
  packs: ReactNode
  write: ReactNode | null
}
const SourceSwap = ({ source, choice, packs, write }: SourceSwapProps): JSX.Element => {
  const motion = useLoadoutMotion()
  const onPacks = source === 'packs'
  const shown = useSharedValue(onPacks ? 1 : 0)
  const fadedBefore = useRef(false)
  useEffect(() => {
    const target = onPacks ? 1 : 0
    shown.value = motion && fadedBefore.current ? withTiming(target, { duration: SOURCE_FADE_MS }) : target
    fadedBefore.current = motion
  }, [shown, onPacks, motion])
  const packsStyle = useAnimatedStyle(() => ({ opacity: shown.value }))
  const writeStyle = useAnimatedStyle(() => ({ opacity: 1 - shown.value }))
  const hideAfterMs = motion ? SOURCE_FADE_MS : 0
  return (
    <>
      {choice}
      <View pointerEvents='box-none' style={styles.swap}>
        <Animated.View testID='loadout-packs-options' pointerEvents={onPacks ? 'auto' : 'none'} aria-hidden={!onPacks} style={[styles.swapLayer, packsStyle, swapLayerState(onPacks, hideAfterMs)]}>
          {packs}
        </Animated.View>
        {write ? (
          <Animated.View testID='loadout-write-options' pointerEvents={onPacks ? 'none' : 'auto'} aria-hidden={onPacks} style={[styles.swapLayer, styles.swapLayerOver, writeStyle, swapLayerState(!onPacks, hideAfterMs)]}>
            {write}
          </Animated.View>
        ) : null}
      </View>
    </>
  )
}

// The chosen layer over the other (its taps come first), and on the web the other out of sight once
// its fade is over.
const swapLayerState = (chosen: boolean, hideAfterMs: number): ViewStyle => {
  if (Platform.OS !== 'web') return chosen ? styles.swapLayerChosen : {}
  const visibility = chosen ? { visibility: 'visible' } : { visibility: 'hidden', transitionDelay: `${hideAfterMs}ms`, transitionProperty: 'visibility' }
  return { ...(chosen ? styles.swapLayerChosen : {}), ...(visibility as unknown as ViewStyle) }
}

// What the remove confirm says a player leaving would take with them (see getPnpRemovalLoss): their
// standing in Hangman or their points in a puzzle game, and a word waiting for them. The puzzle games'
// setup page says it too.
export const removalMessage = ({ standing, word }: { standing: boolean; word: boolean }): string => [standing ? 'Their standing this session goes with them.' : '', word ? 'The word waiting on the board goes too.' : ''].filter(Boolean).join(' ')

// What New session's confirm says it clears.
const newSessionMessage = (standings: boolean, word: boolean): string => [standings ? "Everyone's standing starts over." : '', word ? 'The word waiting on the board goes too.' : ''].filter(Boolean).join(' ')

// The room between the blocks.
const BLOCK_GAP = 20

// The packs a setup page counts: every one with puzzles, the player's selected ones in Choose Packs'
// order (the player's own packs, then the built-in ones), and how much of those is unlocked.
// packsVersion is a change counter bumped whenever a custom pack is created, edited, deleted or
// imported, since getPuzzleManifest() otherwise looks pure to React.
export const useSelectedPacks = (selectedPackKeys: string[], unlockMap: ReturnType<typeof usePuzzleUnlocks>['unlockMap'], packsVersion: number) => {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- packsVersion is an intentional external invalidation trigger, not a value the memo body reads
  const manifest = useMemo(() => getPuzzleManifest().filter((item) => item.count > 0), [packsVersion])
  const selectedPacks = useMemo(() => {
    const selectedSet = new Set(selectedPackKeys)
    const selected = manifest.filter((item) => selectedSet.has(item.key))
    return [...selected.filter((item) => isCustomPackKey(item.key)), ...selected.filter((item) => !isCustomPackKey(item.key))]
  }, [manifest, selectedPackKeys])
  const progress = useMemo(() => getManifestUnlockProgress(selectedPacks, unlockMap), [selectedPacks, unlockMap])
  return { manifest, selectedPacks, ...progress }
}

// Hangman's part of its setup page, the shell's table (Jay, 2026-12-10: one setup page shared with
// AtlasTastic, TableLoadoutScreen; before, 2026-11-19, this app's own page, where 1 Player and Pass & Play had
// been two). The table is roundSlice's pnp.session (pack.useTable, hooks/useAlphaTable.tsx), one to eight
// seats, and how many sit at it decides how it plays: one player plays their own puzzles from their packs
// (picking a puzzle from a pack included); two or more take turns from the packs, or write words for each
// other (Packs | Write-In, shown once there are two).
//
// The page is one player's at a time (perPlayer): the focused seat's (ringed once there are two), the
// active player whenever the page is shown and whenever another seat is focused, so the art, difficulty and
// packs card are theirs, as are the colors, their unlocked puzzles and their waiting round.
//
// Ready plays: one player on the packs picks up their own waiting round or draws them one from their packs,
// difficulty and art (so it never has a round to abandon); two or more go back to the pack turn under way or
// start the next one, the fair pick, whose player plays their own round the same way (see
// utils/packTurns.ts); writing goes back to the session under way (a round played, a word handed off or half
// typed) or starts one, the first seat writing.
export const useHangmanLoadout = (): GameLoadout => {
  const dispatch = useDispatch()
  const store = useStore<RootState>()
  const session = useSelector((state: RootState) => state.round.pnp.session)
  const { players, standings, source } = session
  // A table of one plays their own puzzles, as 1 Player did.
  const single = players.length === 1
  const focusedSeat = getFocusedSeat(session)
  const sessionStarted = hasStandings(session)
  useTableFocus()
  const activateFocusedSeat = useActivateFocusedSeat()

  // The focused player's own: their art, difficulty and packs, their unlocked puzzles and their waiting
  // solo round (they're the active player, see useTableFocus).
  const { key: playerKey } = useActivePlayer()
  const { selectedPackKeys, setSelectedPackKeys } = usePackSelection()
  const { mode, difficulty, setDifficulty } = usePuzzleDefaults()
  const selectArt = useSelectArt()
  const { packsVersion } = useCatalogVersions()
  const { refreshCustomPacks } = useCatalogActions()
  const { requestStart, abandonDialog } = useStartSolo()
  const { autoSave, setAutoSave } = useAutoSaveCustom()
  const resumable = useSelector((state: RootState) => isRoundPlayable(selectSoloRound(state.round, playerKey)))
  // A round with a guess (or a Hint) on it: Ready reads CONTINUE, with NEW beside it (see readyLabels).
  const started = useSelector((state: RootState) => hasUnfinishedGuesses(selectSoloRound(state.round, playerKey)))
  // A word waiting to come back to at the table: half typed, handed off, or mid-guess.
  const wordWaiting = useSelector((state: RootState) => {
    const { pnp } = state.round
    if (pnp.phase === 'authoring') return Boolean(pnp.draft?.answer.trim())
    return (pnp.phase === 'handoff' || pnp.phase === 'playing') && isRoundPlayable(pnp)
  })
  // Something for Ready to go back to when the players write, and for New session to clear.
  const sessionUnderWay = sessionStarted || wordWaiting
  // Read again whenever a win, an import or a reset moves the count, so the packs card's bar is current
  // and a new draw prefers a puzzle the player hasn't solved yet.
  const { unlockMap } = usePuzzleUnlocks()
  // Two or more on the packs: the pack turn Ready plays, the one under way or the next (the fair pick).
  const turnSeatId = useSelector((state: RootState) => getPackTurnPlan(state).seatId)

  const { manifest, selectedPacks, totalUnlocked, totalAvailable, overallProgress } = useSelectedPacks(selectedPackKeys, unlockMap, packsVersion)
  // Choose Packs' Clear can leave nothing to draw from (the packs card says so): a lone player's, or the
  // turn's player's while the page is theirs (anyone else's turn shows their page instead, see playTurn).
  const readyDisabled = source === 'packs' && (single || turnSeatId === focusedSeat.id) && selectedPacks.length === 0 && !resumable

  const [packsScreenVisible, setPacksScreenVisible] = useState(false)

  // A lone player's own solo round (two or more play theirs by turns, see playTurn).
  const goToSoloGame = useCallback(() => router.push(gameHref('solo')), [])
  const startPuzzle = useCallback((payload: GameStartPayload) => requestStart(payload, { onStarted: goToSoloGame }), [requestStart, goToSoloGame])

  // A new draw from the focused player's whole selection. Over a round with a guess on it (NEW), requestStart
  // asks "Abandon This Puzzle?" first and counts that round as a loss.
  const drawNew = useCallback(() => {
    const result = resolvePuzzle({ sourceMode: 'random', difficulty, mode, customPhrase: '', customHint: '' }, selectedPackKeys, unlockMap)
    if (!result.ok) {
      void alert('No Puzzles Available', result.error)
      return
    }
    startPuzzle(result.payload)
  }, [difficulty, mode, selectedPackKeys, unlockMap, startPuzzle])

  // The focused player's waiting round when there's one to go back to, otherwise a new draw. A round with a
  // guess on it is always playable until it's decided, so Ready never replaces one: it never asks to abandon
  // anything (NEW does).
  const playOwnRound = useCallback(() => {
    if (resumable) goToSoloGame()
    else drawNew()
  }, [resumable, goToSoloGame, drawNew])

  // The table on the packs: the pack turn under way, or the next one (the fair pick), on the solo game from
  // this door (gameHref('solo', 'pnp')), which makes the turn's player the active one and puts their own
  // round on the board: their waiting one, or a fresh draw from their packs, difficulty and art, so nothing
  // is abandoned (see GameScreen's PackTurnRound). A turn whose player has nothing to draw from (no pack
  // selected, nothing waiting) and isn't the page's shows the page as theirs instead, where the packs card
  // says why and Ready is off.
  const playTurn = useCallback(() => {
    const state = store.getState()
    const { seatId, continues } = getPackTurnPlan(state)
    const turnKey = getSeatPlayerKey(state, seatId) ?? GUEST_PLAYER_KEY
    const packKeys = state.playerSettings[turnKey]?.packKeys ?? null
    const canDraw = packKeys === null ? manifest.length > 0 : manifest.some((item) => packKeys.includes(item.key))
    if (!canDraw && !isRoundPlayable(selectSoloRound(state.round, turnKey))) {
      if (state.round.pnp.session.focusedId === seatId) return
      dispatch(roundActions.focusPnpSeat(seatId))
      activateFocusedSeat()
      AccessibilityInfo.announceForAccessibility(`It's ${getSeatIdentity(state.round.pnp.session.players, seatId, state.profiles).name}'s turn. Choose at least one pack to play.`)
      return
    }
    if (!continues) dispatch(roundActions.startPackTurn())
    router.push(gameHref('solo', 'pnp'))
  }, [store, manifest, dispatch, activateFocusedSeat])

  // Ready, for whatever the page is set to play.
  const onReady = useCallback(() => {
    // The players write: back to the session under way, or a new one, the first seat writing for the fair
    // pick.
    if (source === 'write') {
      if (!sessionUnderWay) dispatch(roundActions.startPnpSession())
      router.push(gameHref('pnp'))
      return
    }
    if (single) playOwnRound()
    else playTurn()
  }, [source, sessionUnderWay, dispatch, single, playTurn, playOwnRound])

  // Stable identities: Choose Packs is memoized and stays mounted.
  const openPacksScreen = useCallback(() => setPacksScreenVisible(true), [])
  const closePacksScreen = useCallback(() => setPacksScreenVisible(false), [])
  // A puzzle started from Choose Packs' pack browser (a pick, or Play This Pack) closes Choose Packs too:
  // the abandon confirm, when the waiting round has a guess on it, opens over the page itself, and the page
  // should be clear when the player comes back from the round.
  const startFromPacksScreen = useCallback(
    (payload: GameStartPayload) => {
      setPacksScreenVisible(false)
      startPuzzle(payload)
    },
    [startPuzzle]
  )

  // Choose Packs' own pack browser and editor sit above it, so they close first, and Choose Packs itself
  // stays open while no pack is selected (as its close glyph and Done do). The confirms answer back
  // themselves (each registers as it opens, so it runs first).
  const packsScreenRef = useRef<PacksScreenHandle>(null)
  const hasPacks = selectedPacks.length > 0
  const closeOverlay = useCallback(() => {
    if (!packsScreenVisible) return false
    if (!packsScreenRef.current?.closeTopOverlay() && hasPacks) setPacksScreenVisible(false)
    return true
  }, [packsScreenVisible, hasPacks])
  useLoadoutBack(closeOverlay, closePacksScreen)

  const handleSource = useCallback((next: string) => dispatch(roundActions.setPnpSource(next === 'write' ? 'write' : 'packs')), [dispatch])

  const options = useCallback(
    ({ host, covered }: LoadoutOptionsProps) => (
      <LoadoutPage host={host} covered={covered}>
        <View testID='loadout-options' style={styles.column}>
          <PageArtRow selected={mode} onSelect={selectArt} />
          <SourceSwap
            source={source}
            choice={
              <>
                {single ? null : (
                  <View style={styles.sourceChoice}>
                    <SegmentedChoice testID='word-source' value={source} options={SOURCE_OPTIONS} onChange={handleSource} />
                  </View>
                )}
                <SettingsRow difficulty={difficulty} onChangeDifficulty={setDifficulty} showDifficulty={source === 'packs'} />
              </>
            }
            packs={<PacksCard packs={selectedPacks} total={manifest.length} progress={overallProgress} unlocked={totalUnlocked} available={totalAvailable} onPress={openPacksScreen} fill />}
            write={single ? null : <KeepWordsCard value={autoSave} onChange={setAutoSave} fill />}
          />
        </View>
      </LoadoutPage>
    ),
    [mode, selectArt, source, single, handleSource, difficulty, setDifficulty, selectedPacks, manifest.length, overallProgress, totalUnlocked, totalAvailable, openPacksScreen, autoSave, setAutoSave]
  )

  // A seat's standing this session ("2/3"), once a round has been decided.
  const badge = useCallback(
    (id: string) => {
      if (!sessionStarted) return null
      const { wins, played } = getStanding({ standings }, id)
      return { text: `${wins}/${played}`, spoken: `${wins} of ${played} solved` }
    },
    [sessionStarted, standings]
  )
  // New session: the same table with every standing cleared and any word waiting dropped, after a confirm
  // saying which. Pass & Play keeps no record of how a session ends, only of rounds actually finished.
  const newSession = useMemo(() => (sessionUnderWay ? { message: newSessionMessage(sessionStarted, wordWaiting), onConfirm: () => dispatch(roundActions.startPnpSession()) } : null), [sessionUnderWay, sessionStarted, wordWaiting, dispatch])
  // A seat leaving asks first when their standing (Hangman's, or their points in a puzzle game) or a word
  // waiting for them would go with them.
  const removal = useCallback((id: string) => seatRemovalMessage(store.getState(), id), [store])
  // Switching who sits in a seat asks first once the seat has played this session, since its standing
  // stays with the seat and goes on under whoever sits there now.
  const switchMessage = useCallback(
    (id: string, nextName: string) => {
      const state = store.getState()
      const { session: current } = state.round.pnp
      const { played, wins } = getStanding(current, id)
      if (played === 0) return null
      return `${nextName} takes over ${getSeatIdentity(current.players, id, state.profiles).name}'s standing this session: ${wins} of ${played} solved.`
    },
    [store]
  )
  const table = useMemo(() => ({ perPlayer: true, badge, newSession, removalMessage: removal, switchMessage }), [badge, newSession, removal, switchMessage])

  return {
    roundSettings: NO_SETTINGS,
    options,
    optionIds: OPTION_IDS,
    randomize: NOTHING,
    reset: NOTHING,
    seatControl: NO_CONTROL,
    table,
    onReady,
    readyDisabled,
    readyLabel: readyLabel(!single, started),
    readyHint: readyHint(!single, started),
    secondAction: single && started ? { label: 'NEW', onPress: drawNew, accessibilityHint: NEW_HINT, disabled: selectedPacks.length === 0 } : undefined,
    overlays: (
      <>
        {/* With two or more the packs are only browsed: every puzzle comes by turns, from each player's own
            selection. */}
        <PacksScreen ref={packsScreenRef} visible={packsScreenVisible} onDismiss={closePacksScreen} selectedKeys={selectedPackKeys} onChangeSelectedKeys={setSelectedPackKeys} packsVersion={packsVersion} onPacksChanged={refreshCustomPacks} mode={mode} difficulty={difficulty} onConfirm={single ? startFromPacksScreen : undefined} />
        {abandonDialog}
      </>
    )
  }
}

// What Ready says, on every game's page (Jay, 2026-12-16, of READY? over a New Puzzle link: "they should be in line,
// and it should be continue or new or something like that", then "When nothings started I think it should just be
// NEW PUZZLE, on it's own, not READY?"). Playing alone: NEW PUZZLE with nothing started (a puzzle waiting untouched is
// new to the player too), or CONTINUE once one is, with NEW beside it (NEW_HINT). At a table of two or more, READY?
// (no label of its own): there it starts the next player's turn, or the players' words.
export const readyLabel = (table: boolean, started: boolean): string | undefined => (table ? undefined : started ? 'CONTINUE' : 'NEW PUZZLE')
export const readyHint = (table: boolean, started: boolean): string | undefined => (table ? undefined : started ? 'Continues your puzzle' : 'Starts a new puzzle')
// NEW, beside CONTINUE: a new puzzle over the one started, after "Abandon This Puzzle?".
export const NEW_HINT = 'Abandons your puzzle, counted as a loss'

// What a seat leaving would take with it, for its confirm, or null when nothing goes and it leaves at once:
// its standing in Hangman or its points in a puzzle game, and a word waiting for it. Every game's page asks
// the same.
export const seatRemovalMessage = (state: RootState, id: string): string | null => {
  const hangmanLoss = getPnpRemovalLoss(state.round.pnp, id)
  const loss = { ...hangmanLoss, standing: hangmanLoss.standing || seatHasPuzzleTurns(state.round.puzzleSessions, id) }
  return loss.standing || loss.word ? removalMessage(loss) : null
}

// Hangman's round has no settings the shell commits (Ready is the game's own, onReady), no randomize or
// reset (Jay, 2026-11-19), and no controls of a seat's own.
const NO_SETTINGS = {}
const NOTHING = (): void => {}
const NO_CONTROL = (): undefined => undefined

const styles = StyleSheet.create({
  artRow: { alignSelf: 'stretch' },
  card: { alignSelf: 'stretch', marginTop: BLOCK_GAP },
  // Paper's Card.Content's padding, which the cards had before they were drawn here (see PageCard).
  cardContent: { alignItems: 'center', flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 16 },
  cardDetail: { marginTop: 2, opacity: 0.85 },
  // A card filling the word sources' cell, its content centered in it (see SourceSwap).
  cardFill: { flexGrow: 1 },
  // Raised off the board like the pills above it (the fleet's wells' shadow).
  cardSurface: { boxShadow: WELL_SHADOW },
  cardText: { flex: 1 },
  // The game's 480pt column, centered, on a wide screen.
  column: { alignItems: 'center', alignSelf: 'center', maxWidth: MAX_PAGE_WIDTH, width: '100%' },
  // PackRow's bar.
  progressBar: { borderRadius: 6, height: 6 },
  progressWrapper: { height: 6, marginTop: 8, overflow: 'hidden' },
  segmented: { alignSelf: 'stretch', borderRadius: 20, boxShadow: WELL_SHADOW },
  // As tall as the Difficulty pill whichever way the words come, so a switch moves nothing.
  settingsRow: { alignItems: 'center', alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'center', marginTop: BLOCK_GAP, minHeight: 44 },
  // Over the word sources' cards (the chosen one's layer is lifted inside their cell, see SourceSwap).
  settingsRowOpen: { zIndex: 2 },
  sourceChoice: { alignSelf: 'stretch', marginTop: BLOCK_GAP },
  // The word sources' cards overlaid: a row of two whole-width layers, the second pulled back over the
  // first, so the row is as tall as the taller and each card fills it.
  swap: { alignSelf: 'stretch', flexDirection: 'row' },
  swapLayer: { alignItems: 'center', width: '100%' },
  swapLayerChosen: { zIndex: 1 },
  swapLayerOver: { marginLeft: '-100%' },
  writeNote: { flexShrink: 1, textAlign: 'center' }
})
