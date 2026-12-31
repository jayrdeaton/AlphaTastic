# CLAUDE.md

This file provides guidance to Claude Code when working in this repository.

# AlphaTastic

Four word games in one app, for iPhone, iPad, Android and the web (`games.infinitetoken.com/alphatastic/`), for one to eight players on one device. A `@tastic/shell` pack. In Home's order:

| Game | What it is | Id |
| --- | --- | --- |
| Hangman | Guess the word before six misses, in the player's choice of art | `hangman` |
| Word Search | Find a pack's answers hidden in a grid | `wordsearch` |
| Jumble | Put an answer's letters back in order | `jumble` |
| Cryptogram | Crack an answer written in a letter code | `cryptogram` |

**It was the Hangman app until 2026-11-25.** The EAS slug (`Hangman`) and the storage prefix (`hangman:`) still are, on purpose: EAS can't rename a project, and players never see the prefix. Names in code that mean the game (`HangmanStats`, `HANGMAN_GAME_ID`) are right as they are.

**Expo has changed.** This app is on SDK 58. Read https://docs.expo.dev/versions/v58.0.0/ before writing code that uses it.

**Other files:** `TODO.md` (open bugs from the 2026-12-24 review, device checks, what's left for the stores), `store/README.md` and `store/google-play.md` (the store checklists), `ONLINE.md` (a draft plan for sending puzzles to friends, nothing built). `.planning/`, `PLAN.md` and `REMINDERS.md` are from before the pack: don't follow them.

## How these notes work

This file holds the rules as they stand now. Why each rule exists, what Jay said, what was tried and what was never checked is in `.claude/notes/`, one file per topic, and is **not** loaded by itself.

- **Before you change an area, read its notes file.** Each section below names it. Most rules here look arbitrary until you know which bug they fixed.
- **To add something new:** put the rule here in a line or two, and the story (what Jay said, the cause, the numbers, what was checked) in the notes file. If a rule changes, rewrite it here and leave the old story in the notes. Don't add dated sections to this file: that is how it reached 253 KB.
- **In the notes, later entries win.** Many early ones describe screens that are gone (`LoadoutScreen`, `LoadoutShell`, `SeatsRow`, `PlayerPicker`, `App.tsx`, `/game`), and the paths before 2026-11-18 are from before the shell.
- **Citations:** code comments, `TODO.md` and other repos cite this file by section title (CLAUDE.md, The rename finished). The titles are in the index at the end.

## Commands

```bash
npm start              # Expo dev server
npm run client         # Expo dev server (dev client build)
npm run lint           # expo lint .
npm run fix            # expo lint . --fix
npm test               # Jest
npm run typecheck      # tsc
npm run verify         # lint + test + typecheck
npm run doctor         # expo install --fix && expo-doctor
npm run build:web      # verify, then the web export under /alphatastic
npm run font           # rebuild the title font from the board's letters
npm run icons          # redraw every icon and splash image (Swift)
npm run fingerprint:compare
```

Run `npm run verify` before finishing any task. **`build` and `update` are plain EAS commands and check nothing first.** Jay runs every build. An over-the-air update bumps `otaVersion` in `src/constants/release.ts`.

Web servers are in `.claude/launch.json`: `alphatastic-web` (8100) and `alphatastic-web-8101`.

## Project and tooling

Notes: `notes/project-and-tooling.md`, `notes/dependencies.md` (what each round of updates changed here).

- **The shell is a package** (`../React-Native-Game-Shell`: read its CLAUDE.md). Home, the setup pages, Stats, Profiles, Edit Profile, Settings, the root layout and the splash are its. A change to one goes there, is released, and arrives with a version bump. To try one first: `yalc publish` there, `yalc link` here, and unlink before committing. Never `yalc push`.
- **Layout:** `src/app/` thin routes; `src/games/` the pack (`pack.ts`) and each game's definition (`hangman.tsx`, `puzzleGames.tsx`); `src/components/` screens and parts; `src/modes/` Hangman's art; `src/redux/` the slices; `src/utils/` pure rules, each with its test; `src/data/` the puzzles.
- **No Skia.** Everything is drawn with `react-native-svg` and Reanimated. Import hud only from its light subpaths (`@tastic/hud/chrome`, `@tastic/hud/guide`), never the main entry, which pulls in Skia: ESLint blocks it. From `@tastic/sprites` only `/fireworks`.
- **`src/data/` is generated.** Never edit it by hand (see The puzzle packs).
- **`metro.config.cjs` is not boilerplate.** It keys Metro's cache on this app's config, or the web build can be served another app's name and settings. It's `.cjs` because the package is `"type": "module"`.
- **Shared configs:** `@infinitetoken/eslint-config`, `jest-config` and `tsconfig`. Keep local files to what's truly this app's.
- **Held back:** TypeScript 7 (typescript-eslint), ESLint 10 (eslint-plugin-react) and async-storage 3, plus what SDK 58 pins. Recheck at each update.
- **Write the lockfile with npm 10** after an install (`npx -y npm@10 install --package-lock-only`): CI runs it. npm never adds a missing peer here (`legacy-peer-deps`), so when the shell gains one, add it.
- **CocoaPods needs `LANG=en_US.UTF-8`.**

## Testing

Notes: `notes/testing.md`, and the mock rules in `notes/project-and-tooling.md`.

- Tests are in `src/__tests__/`, by folder. Render screens inside `src/testUtils/Providers.tsx`, and a setup page with `loadoutFor(game)` from `src/testUtils/loadout.tsx` (`pickPeople` and `removeSeat` work its table).
- **A mock of a whole package** in `src/__mocks__/` is picked up by itself. **A mock of a subpath isn't:** register it with `jest.mock('the/exact/subpath')` in `jest.setup.cjs`, or the real module loads silently.
- React Native Testing Library's `render`, `fireEvent` and the rest are async: await every one.
- **No `act` warnings.** Jest hides passing suites' console output when an agent runs it; `env -u AI_AGENT -u CLAUDECODE npx jest` shows what CI shows.
- For a failure that comes and goes, run the file on CI's Node: `npx -y node@22 node_modules/.bin/jest <file>`.
- Reset the store's slices in `beforeEach`: it's one store for the whole file. An active profile must be on the roster, or it's dropped.
- The Reanimated mock animates nothing. Read a delay by watching its `withDelay`. Pin randomness by passing an `rng` of `() => 0`.
- **Nothing that stays mounted may run a timer while hidden,** in a test or in the app.
- Settings is a full page: close it with Back (`getAllByLabelText('Back').at(-1)`), not Done.

## The pack on the shell

Notes: `notes/shell-and-chrome.md`.

- `src/games/pack.ts` is the `PackDefinition`. AlphaTastic brings its own table (`useTable`), stats player, toaster, backdrop and hero, and sets `homePlayerPicker: false` and `edgeGuard: false`. **It sets no `homeRules`:** Home's tiles are the name and blurb alone (Jay: "Yes, keep them off"). Don't put the rules buttons back.
- **The store's part of the pack is `storeSource` in `src/redux/store.ts`,** apart from `pack.ts`, because the screens read the store and it would be an import cycle.
- **`PackProviders` sits above the toast provider,** so nothing in it can call `useToast`. Anything that toasts from the root goes in `PackToaster`, as `IncomingFileImport` does.
- **`seatTheme` answers with what's on screen** (`src/utils/liveTheme.ts`): the colors belong to the active player, not to a seat.
- **Every screen that opens Settings or a dialog has its own `Portal.Host`,** inside the pack's providers. Without it, dialogs float over whichever screen is in front, and Settings can't read the pack's providers.
- **Settings** adds HARMONY, KEYBOARD and BACKUP (`SettingsSections`). Backup holds the active player's unlocked puzzles only. Art is picked only on Hangman's setup page.
- **The status bar:** never mount a `StatusBar` component (`statusBar.test.tsx`). The stack's `statusBarStyle`, from `useScreenOptions`, follows the in-app theme.
- **The board behind everything** is `BoardBackground`: a whiteboard in light, a chalkboard in dark. `RootBackground` paints the window to match and has to come after the stack. Don't call core's `useThemedRootBackground`.
- **Confirms are hud's `ConfirmDialog`,** never a hand-built card. The danger red (`destructive`) is for what can't be undone: Abandon, Delete, Remove. New session isn't red.
- **Wrap gameplay dialogs in `ReadableAccent`,** which deepens a player color too pale to read on the card, and keep `CARD_BLUR_TINT` and the black dark-mode scrim: the board's art read through the default ones.
- **Unlocks are toasts, never lines on a card:** one at a time, at the top, under the screen's header. A new full-screen header reports its height with `useToastHeader`, only while it's showing.
- **The result card** (`RoundEndDialog`): Next is always reachable, however long the answer or the standings. Back beside it leaves with the session kept.
- **Keep Awake is the shell's:** its `PlayRoute` keeps the screen on over every game's board, so a play screen never calls `useKeepAwake` itself. `playRoute.test.tsx` checks all four, alone and at a table.

## Lettering

Notes: `notes/title-font.md`. The styles are in `src/constants/typography.ts`.

- **The font is AlphaSketch,** the board's own Hershey letters made into a font by `npm run font`, which also writes the widths in `titleFontAdvances.generated.ts`. Keep the license notice beside it (`assets/fonts/AlphaSketch-NOTICE.md`).
- **Titles, not labels** (Jay): `titleType` for a title, `smallTitleType` for a small one (an art's name, a toast), `labelType` for the picker captions and section headings that already have it, `actionType` for Done and Ready, `keyType` for the keyboards' keys. Text meant to be read easily (body text, the difficulty and clue, How to Play's card titles) stays in the system font. Don't letter anything new that isn't a title.
- A title that might not fit takes `fitTitleSize`, since `adjustsFontSizeToFit` does nothing on the web.

## Routes, resume and the round

Notes: `notes/routes-and-setup-page.md`.

- **Routes:** `/`, `/loadout/[game]`, `/play/[game]`, `/play?phrase=...` (share links), `/stats`, `/profiles`, `/profile/[id]`. Build hrefs with `src/utils/navigation.ts`, and go back with its `safeBack`.
- **Hangman's board has a `mode` and a `door`:** `mode` is whose rules (`solo`, a player's own puzzle, or `pnp`, a written word), `door` where Back goes. A turn from the packs at the table is `mode=solo&door=pnp`.
- **The round slice** (`src/redux/roundSlice.ts`) is saved under its own key (`round`), so a guess never rewrites the stats. It holds each player's waiting Hangman round, the table's session, and the puzzle games' boards and points. `sanitizeRoundState` checks it on every load: a new field needs a check there, and what doesn't add up is dropped. **No migrations:** nothing older is read.
- **Leaving a puzzle keeps it.** Only starting another over it abandons it, which counts as a loss, so **anything that could replace a started Hangman puzzle goes through `useStartSolo`'s `requestStart`** ("Abandon This Puzzle?", then the loss is recorded). The board draws one itself only when none is waiting. An untouched puzzle costs nothing to leave, and is drawn again if the player's packs or settings no longer match it.
- **Resume:** a board marks itself open on focus and clears it however it's left (`useActiveGame`). A cold launch goes back to it (`resumeHref` in `pack.ts`). A round already counted is never counted twice.
- **Between a round being decided and its card, the screen won't leave.**
- **Android back:** React Native runs the newest listener first. Register a screen's listener once per focus with stable dependencies, so a dialog opened later answers before it.
- **The web keeps screens mounted after they're left.** A board is locked, draws nothing and switches no player unless its screen is focused.

### The setup page

- **It's the shell's table for all four games** (`TableLoadoutScreen`), with this app's own seats: `useAlphaTable` over the round slice's `pnp.session`. Each game hands it a `useLoadout` (`HangmanLoadout.tsx`, `PuzzleLoadout.tsx`). **There's no separate one-player page:** a table of one is it.
- **The order, top to bottom:** the game's options, the Players button, the seats, all in one scroll, then the start button, fixed. On a small phone no seat shows until you scroll: Jay chose that.
- **A press on a seat shows that player's options; a press on the shown one opens its menu.** Jay tried one press doing both and went back. Remove is the menu's last row.
- **The start button:** alone, NEW PUZZLE, or CONTINUE with NEW beside it once a puzzle is started. At a table of two or more, READY?. The words are `readyLabel` and `readyHint`, shared by every game.
- **Switching seats re-renders nearly everything,** since the whole app takes that player's colors. `FullScreenLayer` freezes Choose Packs while it's closed for that reason.
- **Choose Packs** (`PacksScreen`) can't be closed with no pack selected. At a table of two or more it only browses: every puzzle comes by turns. "Every pack" is stored as null, so packs made later are included.
- **Menus and zIndex:** zIndex only orders one parent's children, and on the web every view stacks its own. A row whose menu drops over the next row is lifted while the menu is open.

## Players

Notes: `notes/players.md`.

- **Nearly everything belongs to a player:** stats, achievements, unlocked puzzles, waiting puzzles, colors, art, difficulty, packs and puzzle settings. Only the keyboard layout, sound, haptics, appearance and Keep Awake are the device's.
- **A player's key** (`src/utils/players.ts`): a profile's id; `guest` for the device's guest, who is also seat 1's guest wherever that seat sits; `guest-<seat id>` for any other guest seat. Always make keys with `playerKeyFor` and `guestSeatKey`, from the seat's stable id, never its "Player N", which renumbers.
- **`selectPlayer` (`useProfilesActions`) is the one way to switch who's playing.** It gives a guest seat its own colors first. On the setup page the shown seat is the active player; in a round it's whoever's turn it is.
- **Pass the owner in.** A round, a loss or an unlock is recorded for the player it belongs to, never for whoever is active when it lands.
- **Guests' stats are the device's:** they show under Everyone. Only a profile has its own.
- **Forget a profile only on the shell's word that it was deleted** (`deletedProfileIds`, in `PlayerRoster`). One that's just missing from the roster gives up its seat and keeps everything else: a failed or empty read looks the same.
- **`usePlayerData` is the one place that knows everything kept per player.** Anything new kept per player is added to its reset and forget, and to `pruneLeftGuestSeats` if a guest seat can have it.
- **Guest seat colors** (`src/utils/guestSeats.ts`): the swatch farthest from every color at the table, by the shell's `colorDistance`. Hue alone gave two greens.
- **A color pick is for AlphaTastic only,** and lapses when the profile's own color changes. Harmony stays.
- **Swatches are flat.** The palette pie shows only where a color is being chosen (`HarmonySwatches`).

## Pass & Play

Notes: `notes/pass-and-play.md`.

- **One table for the whole app,** one to eight seats, in `round.pnp.session` (`src/utils/pnpSession.ts`).
- **A seat's standing is the seat's:** switching who sits there keeps it, after a confirm. Stats already recorded stay with whoever played. Only New session clears standings.
- **Hangman from the packs** (`src/utils/packTurns.ts`): each turn is played on that player's own solo board, with their packs, difficulty, art and colors. The next turn goes to whoever has played the fewest, never the same seat twice running.
- **Hangman's Write-In** needs two seats: whoever just guessed writes the next word. The board is the writer's while they write and the guesser's from the hand-off on.
- **The puzzle games' race** (`PuzzlePnpRound`, `src/utils/puzzleSession.ts`): a fresh puzzle each turn against the player's own Timer, a point for each word, answer or code word. Points are per game, apart from Hangman's standings. No Hint in a turn, and any clue shows from the start. A turn is never saved, and one left early isn't counted.
- **A turn's clock** (`src/utils/playClock.ts`) stops while anything covers the board or the app is away. Its warning is the danger red, not the player's color.
- **The next player's colors must be on screen before their board is drawn.**
- Pack turns' solo stats are the player's own; written words are what the Pass & Play stats count.

## Achievements and stats

Notes: `notes/achievements-and-stats.md`.

- **Never change or reuse an achievement's id** (`achievementCatalog.test.ts`). The words can change.
- `src/utils/statsEngine.ts` is pure, and `GameStatsProvider` calls `useAchievements` once for the whole app: never key or gate it.
- Work out who is shown an unlock with `mapUnlocksBySeat` and `broadcastDeviceUnlocks`, never by merging lists.
- **A round with a Hint is neither flawless nor a No Hints Needed win.**
- **The puzzle games' stats** are `src/redux/puzzleStatsSlice.ts`: solves, abandons, times, hints, turns and points. They have no achievements yet. The board counts hints in a ref as well as in state, so the last press is in the solve it belongs to.

## The boards

Notes: `notes/boards.md`, `notes/hints.md`.

- **Every board has the same header** (`PuzzleInfoRow`): Back, the pack's name as the title, then the difficulty after a dot in its color, and any clue once it's shown. Hint's lightbulb and the cog are at the right. The room for a clue is held from the start, so showing it moves nothing.
- **Hint is the lightbulb by the cog, in every game** (`BoardHint.tsx`). **On a puzzle with a clue the first Hint shows it;** after that it reveals a letter, picked at random. Only 9 of the 58 packs have clues.
  - Hangman: each costs a miss (Jay's kids pressed it straight away when it was free), and it's off with one miss left, so it never loses the round.
  - Word Search circles a letter inside a word, never an end, and **doesn't say which word** (Jay: "way too much help").
  - Jumble fixes a letter in place. Cryptogram solves a code letter, not the selected one.
- **Six misses in every art.** The pips above the keyboard count them in every art, since the drawing may add, wear away or not be there (Letters Only).
- **Every board opens with one sweep from the bottom up** (`src/modes/shared/sceneReveal.ts`, `WipeIn`): keys or tiles, then the word or grid, the header last. A piece that draws past its box (a shadow) needs `bleed`, since the wipe clips.
- **A key's fill is solid,** never a hatch, and stores what it stands for, not a color, so it follows a theme change mid-round.
- **Hiding an art** is `hidden: true` in its own file under `src/modes/`. Never remove one from `ALL_MODES`: links and saved rounds name it by id.
- **Reanimated on the web:** use only its preset entering and exiting animations (a custom `Keyframe` leaves the view stranded), and never pass `easing: undefined` to `withTiming`.

## The puzzle games

Notes: `notes/puzzle-games.md`.

- **The rules are pure** (`src/utils/wordSearch.ts`, `jumble.ts`, `cryptogram.ts`) and take an `rng`. Hangman's Difficulty doesn't reach them: each has its own settings (`src/utils/puzzleOptions.ts`), per player and game. All four share the player's pack selection.
- **Generated letters are checked against `src/utils/blockedWords.ts`:** Word Search's filler, Jumble's scrambles, Cryptogram's code.
- **Saved puzzles** (`src/utils/puzzleBoards.ts`, `usePuzzleSlot`): one per player per game, saved as it's played. A new saved field needs a check in the sanitizer. A started one is abandoned as a loss, as in Hangman.
- **Drag gestures are built once.** Word Search's and Jumble's keep their state in an object, never rebuilt mid-drag. **Take the start point from `onBegin`:** at `onStart` the finger has already moved.
- **Jumble:** a letter goes into the highlighted blank, then the highlight moves to the next open one. A tap on an empty blank highlights it. Letters can be dragged into any blank, swapping, but never a fixed one.
- **Cryptogram:** Erase takes back the selected letter, or else the last one typed. Given letters (Head Start's and Hint's) are shaded and can't be changed.
- **Everything waits while the How to Play cards or a dialog cover the board** (`usePuzzleBoardCovered`, `useGuideCovering`), typed keys and clocks included.

## How to Play and the rules

Notes: `notes/how-to-play.md`.

- **Three cards per game** (`src/constants/guideSteps.tsx`), over its board the first time it's started, and again from Settings. Title Case titles, bodies of 75 characters or less, no questions.
- **Every sentence must be true alone and at a table, whatever the settings.** Check each against the code. "Tap" only on a touch screen.
- **The full rules** (`src/constants/gameRules.ts`) open from the Rules row in Settings. `gameRules.test.ts` pins the facts. When a game's rules or controls change, change its rules sheet and its cards in the same change.
- Bump `GUIDE_VERSION` (`src/redux/guideSlice.ts`) only for a real change: everyone sees the cards again.

## The puzzle packs

Notes: `notes/puzzle-packs.md`.

- **58 packs, 19,043 puzzles, from the private AlphaTastic-Scrapers repo** (`../AlphaTastic-Scrapers`). Fix a puzzle, a pack or a category there and publish it here (`alphatastic publish`), or the next publish undoes it. Its blocklist and its overrides hold every cut and rename Jay approved.
- **`normalizePhrase` here and `normalize()` in the scraper must agree:** change both. Digits are stripped, so a number in an answer is spelled out ("Philadelphia Seventy Sixers").
- **13+ content.** Explicit titles, slurs and strong profanity stay out. Drug, crime, horror and mild-profanity titles stay in, as do M-rated games (only their titles show).
- **No league names in a pack's title or the listing** (NFL, NBA and the rest): "Football Teams". Answers may be team names.
- **No IMDb data and no Wheel of Fortune answers:** movies and shows come from Wikidata, and Phrases is written by hand.
- A puzzle's id is made from its answer and category, so changing either makes a new puzzle, and two packs can share an id. Never key anything by puzzle id without its pack.

## Stores and native

Notes: `notes/stores-and-native.md`. Jay's steps are in `store/README.md` and `store/google-play.md`.

- **Portrait only, set in `app.json` itself.** `requireFullScreen` and the iPad orientation list keep iPads upright. On Android two plugins do it: `withOptionalFeatures.js` (so Play doesn't refuse devices without a portrait screen) and `withGameCategory.js` (so Android 16 keeps the lock on tablets). Both are copied byte for byte from the other apps.
- **Icons and splash images** come from `npm run icons`, never by hand. Copies live in Site-Kit and Games-Web: update them too.
- **Listing counts are floors, never exact** ("19k+ puzzles across 50+ packs"), and the same words are on the three sites.
- **`store.config.json`'s `apple.version` must match `expo.version` before every `eas metadata:push`.** The release bump doesn't move it.
- **The age rating is set by hand,** with the answers in `store/README.md`: keep `advisory` out of `store.config.json`.
- **A dependency with native code moves the fingerprint,** so phones need a new build and no over-the-air update reaches the old one. Check with `npm run fingerprint:compare` before promising an update.
- **`.alphatastic` files** (custom packs and backups) are native only. On the web Backup is a download and a file picker.

## The web

Notes: `notes/web.md`.

- **Served under `/alphatastic/` on the same origin as every other game,** which is how they share the player roster. The hub (Games-Web) forwards to this project. If the path ever changes, this app deploys first.
- **The base path is only ever `WEB_BASE_URL` in `build:web`,** never in `app.json`: it would reach native bundles and updates too. When building more than one game, export one at a time with `--clear`.
- **Every storage key starts with `STORAGE_PREFIX`** (`hangman:`), a new one too: other games share the storage. Never change the prefix.
- **`public/index.html` is every page's template** (title, description, link preview), because the export is one page (`single`). `webPage.test.ts` pins it.
- **`app.config.ts` is the same file** in CardTastic, DuelTastic, HexFleet and PuckTastic: keep it so. `vercel.json` started out shared, and other games have added to theirs since (see Open).
- The one privacy policy is the hub's.

## Open

- **Guest stats:** planned for every game in the shell (`TODO.md`, "Guest stats, upstream in every game").
- **`vercel.json` lacks what AtlasTastic, HexFleet and PuckTastic have added:** a year's caching for the export's scripts and assets. AtlasTastic, DuelTastic and PuckTastic also redirect the project's own `/`, which is a 404 here.
- **Seen, not fixed** (minor): removing a seat with a turn waiting in a puzzle game says "The word waiting on the board goes too.", Hangman's words.
- **Most of this has only been checked on the web.** Not on a device: Jumble's drag, dragging and swiping seats, the opening sweep, Android back. `TODO.md` has the list.

## Asking for a rating

`@rific/review-prompt` asks for a store rating after three good moments, three days after the first launch, once a version and 120 days apart. Not released yet, and not seen in a build of this app.

- **What counts here:** a puzzle solved, once its card is up: Hangman's (`Game.tsx`, Pass & Play too) and the puzzle games' (`PuzzleSolvedCelebration`). A timed Pass & Play turn in the puzzle games doesn't count.
- **`useGoodMoment` (`src/utils/reviewPrompt.ts`) waits a beat first,** and leaving or playing again before then drops it, so the prompt can't come up over the next game.
- **Never from a button, and never a question first** ("Do you like this game?"): Google Play doesn't allow the question, and the system may show nothing.
- **The root layout imports `src/utils/reviewPrompt.ts`,** since creating the prompt is what notes the day the app was first opened. On the web it does nothing.
- **`expo-store-review` is native,** so this needs a new build: an over-the-air update made after it doesn't reach the builds before it.

## Index of the notes

Every section title this file had before 2026-12-29, by the file in `.claude/notes/` that has it now.

- **`achievements-and-stats.md`:** Achievements and stats via `@tastic/achievements`; The puzzle games' stats
- **`boards.md`:** The board's pips; The keyboard's keys; The opening sweep on every board
- **`dependencies.md`:** Expo SDK 58; The 2026-11-25 `@tastic` releases; The 2026-11-29 updates; Shell 0.26 and the rest; Shell 0.29 and hud 0.44; Shell 0.30 and the 2026-12-09 updates; Shell 0.45.1; Shell 0.46.0
- **`hints.md`:** The Hint pill; Reveal Letter is the puzzle games' hint; Hint by the cog, the pack at the top; The clue is the first Hint
- **`how-to-play.md`:** How to Play; Rules in Settings
- **`pass-and-play.md`:** Pass & Play sessions; Pass & Play in the puzzle games
- **`players.md`:** Players
- **`project-and-tooling.md`:** Overview as it stood; Commands; Tooling; Architecture; CI; Metro cache key
- **`puzzle-games.md`:** Word Search prototype; Jumble and Cryptogram prototypes; Saved puzzles in the puzzle games; Placing letters anywhere, Erase and the given letters
- **`puzzle-packs.md`:** No league names in the app or listing; The 2026-11-13 puzzle audit
- **`routes-and-setup-page.md`:** Routes and resume; The shell's table; Seat menus like every other game's; CONTINUE and NEW
- **`shell-and-chrome.md`:** Fleet chrome via `@tastic/hud/chrome`; Status bar; AlphaTastic on `@tastic/shell`; Keep Awake
- **`stores-and-native.md`:** OS portrait lock; Icons and splash; Store listing copy; Age rating: 13+; Portrait screen optional on Google Play; Games category on Android; The rename finished; Store prep and the pre-submission review
- **`testing.md`:** Testing
- **`title-font.md`:** Title font
- **`web.md`:** Web on games.infinitetoken.com; Search and link previews
