# TODO

Found during the 2026-10-14 README pass. The Title Case and em dash items were done 2026-10-16.

## Dead code and data

1. **Unloaded data files.** `src/data/geography.json`, `sports.json`, `themePacks.json`, and `geographyLandmarks.json` are tracked, but nothing in the manifest or loaders references them. Either delete them or add them to `puzzleCatalog.generated.ts` (and to the private companion repo that generates `src/data/`, so they don't come back or disappear on the next drop-in).
2. **Unused `src/modes/shared/letterforms.ts`** (264 lines). Only the Hershey version (`letterformsHershey.ts`) is imported. Delete it unless it's being kept on purpose.
3. **Share links can be opened but not created.** `buildPuzzleLink` in `src/utils/puzzleLink.ts` has no UI caller (only its test uses it). The app handles incoming `alphatastic://play` links, but there's no Share button. Either add one (Pass & Play's Hand Off screen is a natural spot) or drop the builder.

## Tests and docs

4. **Possible flaky test.** One full Jest run had 2 failures out of 392, and a re-run passed all 30 suites. Run the suite a few times under load to find which test is timing-sensitive.

## Expo SDK 58 follow-ups (2026-10-16)

Deferred to ship SDK 58 the same day:

- **Check it on a device.** Verify, typecheck and an iOS prebuild pass, but nothing ran on hardware: launch (SDK 58's scene life cycle), the drawers opening and closing by drag and by backdrop tap (`@rific/drawer` 0.7.2), scrolling the pack and puzzle lists (`@rific/scroll-view` 0.9.2) and swiping a toast away (`@rific/toaster` 0.8.1). Those three only had their gesture-handler 3 peer ranges raised, and their tests mock gesture-handler.
- **React Native 0.88 strict types.** `@infinitetoken/tsconfig` 0.6 resolves React Native 0.88's legacy types, and React Native drops them after 0.88. Checked 2026-10-16 with `customConditions: ["react-native"]` only: this app's own code fails in 5 places (`src/components/PackEditorDrawer.tsx:211`, `:226`, `:286`, `src/components/PnpWordPrompt.tsx:168`, `:188`, all TS2322), plus package source it type-checks (`@rific/scroll-view` 27, `@rific/auto-paper` 3, `@tastic/core` 1, `@rific/updater` 1; see those repos' TODO.md).
- **`alphaTasticFile.test.ts` stubs `document`.** It used to run under `@jest-environment jsdom`; React Native's jest setup now redefines `window`, which jsdom rejects, and jsdom can't load under the expo preset, so the file stubs the single `document.createElement('a')` call the download fallback makes. If more web-only tests need a DOM, find a way to run them in a real web environment (jest-expo's web preset, say) instead of growing the stub.


## Router pass follow-ups (2026-10-17)

Checked in the web preview only (Home, both loadouts, a solo round, Pass & Play through Ready, resume after a reload for both modes, leaving and Continue, the abandon confirm, a share link over a guessed round, Stats). Still to check on a device, ideally in the same new native build as the SDK 58 check above (expo-router and react-native-screens are native):

- **A cold launch resumes without flashing Home** on iOS and Android, and the game appears without a push (the `resume` param).
- **Android back** on every screen: the game (back to the loadout, even after a resume with nothing beneath), the loadout (closes an open drawer first, then Home), Stats, Home (leaves the app), and over the result card, the prompt, the hand-off card and Settings.
- **The status bar ink follows the in-app theme** (pick Light with the system in Dark, and the reverse). Only shows in a release build, not a dev client.
- **A `.alphatastic` file opened from Messages or Files** shows the import card over whatever screen is up and doesn't land on not-found (`+native-intent`).
- **A `alphatastic://play?...` link** opened cold, and opened while a game is up (it should pop back to that game screen, not stack a second one).
- **A launch link replayed after the update card's Restart (Android).** `IncomingFileImport` now clears expo-linking's cached launch URL (iOS replayed it through `getLinkingURL`), but on Android expo-router reads React Native's `Linking.getInitialURL()` (the activity's intent), which that doesn't reset. If a shared link or `.alphatastic` file that cold-launched the app comes back after a Restart, have `+native-intent`'s `redirectSystemPath` return `/` when `initial` is true and `Linking.getLinkingURL()` is already null.

## AlphaTastic rename, what's left (2026-11-25, updated 2026-12-15)

The rename is done in code, config, the repo, the folder, the Vercel project and the sites (CLAUDE.md, "The rename finished"). The store checklists are `store/README.md` (App Store) and `store/google-play.md` (Google Play), Jay's steps first. Left:

- **App Store Connect:** move the HangmanTastic record (bundle ID `com.infinitetoken.Hangman`) to `com.infinitetoken.AlphaTastic` and rename it AlphaTastic (the bundle ID only changes while no build has been uploaded to the record; otherwise let `eas submit` make a new record), then set `store.config.json`'s `apple.version` to the release's version and `eas metadata:push`. The age rating, App Privacy and review notes are set by hand, from `store/README.md`.
- **A new native build of both platforms** (Jay runs it): the name, scheme, bundle ID, Android package and file type are all native. `npx expo prebuild --clean` first for a local build. It also carries the new icon, Android's adaptive icon and the optional portrait screen (2026-11-29), and the games category (2026-12-09: check an Android tablet stays portrait), which move the fingerprint too: check the icon on a device, themed as well, and a pack's export, import and opening from Files on Android, with the storage permissions now blocked.
- **AlphaTastic listing:** `store.config.json`'s text, redrafted for the four games on 2026-12-01, needs Jay's read ("Hangman" kept in the subtitle for search; since 2026-12-15 its counts are floors and it says Pass & Play is for up to eight). Left: the screenshots and store art (the plan and captions are in `store/README.md` and `store/screenshots.json`; the seed generator isn't written yet).
- **Google Play:** the app isn't created yet (`store/google-play.md`).

## Guest stats, upstream in every game (planned 2026-12-13)

Jay, 2026-12-13: "abstract that upstream and do it in every game", of the Stats screen's Guest entry, which only CardTastic has. The plan is in `../React-Native-Game-Shell/.claude/CLAUDE.md`, "Guest stats in every game": the shell keeps a guest's stats for every game and `guestStats` goes. Here: `statsEngine`, `puzzleStatsSlice` and Hangman's stats write a guest's bucket the way they write a profile's (its Pass & Play guests are already keyed per seat, `guest-p2`), so Stats gets a Guest entry here too. Not in the 2026-12 release round. Jay's call when it's built: one Guest entry for every guest at a table, or one per seat.

## Code review (2026-12-24)

From the 2026-12-24 review of all eleven released apps. Everything here was found by reading the code, and none of it was reproduced on a device or a simulator. "Reported" marks an item from a reviewer pass that wasn't re-read line by line. `tsc`, ESLint and Jest pass locally (105 suites, 1742 tests).

### Bugs, worst first

- **Custom packs lose accents and hyphens (medium).** `buildCustomPuzzle` (`src/utils/customPacks.ts:73`) strips characters before it normalizes them, so "Café" is saved as "CAF" and "Spider-Man" as "SPIDERMAN". `src/components/PackEditorPage.tsx:138,145,152-156` validates with `normalizePhrase` the other way round, so a pack whose phrases are all accented passes the editor, saves `puzzles: []`, still calls `recordCustomPackCreated`, and never shows (`src/components/PacksScreen.tsx:133` filters on `count > 0`). Fix: one helper that normalizes first and strips second, used by both.
- **A custom pack can be saved twice (low).** `saveCustomPack` (`src/utils/customPacks.ts:146-149`) has no duplicate check.
- **`isCustomPackKey` can throw (low).** `src/utils/customPacks.ts:28,228` calls `key.startsWith` on a key that can be undefined.
- **Adding a puzzle from the game has no error path (low).** `src/components/GameScreen.tsx:504` runs `void addCustomPuzzle(...).then(refreshCustomPacks)` with no catch, so a failed save shows nothing.
- **The web export may revoke its link too early (low, plausible).** `src/utils/alphaTasticFile.ts:45-46` revokes the object URL right after `anchor.click()`.

### Copies of shared code

- **Alert helper.** `src/utils/alert.ts` is a copy of the helper other apps carry (reported).
- **AsyncStorage Jest stub.** `src/__mocks__/@react-native-async-storage/async-storage.ts` is a seven-line stub that shadows the in-memory mock `@infinitetoken/jest-config` already provides. CardTastic, Lumber and SlingScan carry the same stub. Delete it and use the package's.
- **BackHandler effects.** Seven screens each write their own `BackHandler` effect, and no package has a hook for it. One in `@rific/core` would do.
- **`commaString`.** `src/utils/commaString.ts` is identical to CardTastic's and HexFleet's, and wrong for decimals (`1234.5678` gives `1,234.5,678`). One fixed copy belongs in `@rific/core`.
- **Config plugins.** `plugins/withOptionalFeatures.js` is identical in five apps and `plugins/withGameCategory.js` matches HexFleet's. One config-plugin package would hold both.
- **Haptics and sound gating.** `src/hooks/useGameHaptics.ts` calls expo-haptics directly, and the reason its comment gives is out of date. The sound hooks use `useAudioPool` although `@rific/feedback-press` has `useGatedAudioPool`.
- **`isRecord`.** Defined in ten files here, and five more times across CardTastic, DuelTastic and PuckTastic. One belongs in `@rific/core`.
- **Jest mocks.** The reanimated, gesture-handler, expo-router and worklets mocks are written per app (seven to nine variants of each across the fleet). They belong in `@infinitetoken/jest-config`.
- **Readable color.** `src/utils/readableColor.ts` is one of four readable-color helpers in the fleet. `@rific/auto-paper` already exports `getContrastRatio` and `getLuminance`, so one helper belongs there.
- **`SettingsSection`.** Duplicated with CardTastic and Crumby (reported).

### Drift from the fleet

- **Deleted-profile policy.** Done 2026-12-27, not released: `PlayerRoster` forgets a profile only when `@tastic/shell` says it was deleted (`deletedProfileIds`), here or in another game. One only missing from the roster gives up its seat and its turn as the player, and keeps its stats and unlocks.
- **Deploy workflow.** `deploy.yml` comes in two variants across the seven apps that have one, runs the tests twice per deploy, and runs on Node 22 while Vercel builds on a newer Node (there is no `engines` field or `.nvmrc`). One reusable workflow would cover all seven.
- **`eas.json` CLI version.** `cli.version` is `>= 16.28.0` here and in SlingScan, and `>= 14.4.1` in Crumby and HowBig.
- **`.fingerprintignore`.** Present and does nothing, as far as the review could tell: `@expo/fingerprint` 0.22.0 already hashes autolinked native modules as `package` sources under its default `balanced` preset. See the decision below.
- **`.gitignore`.** One of eleven variants across the fleet. It is a fingerprint input, so align it only alongside a native build.
- **Lint rules.** The feedback-press rule is off here. See the decision below. (The ban on hud's main entry, here and in CardTastic, is deliberate and not drift: these two apps don't install what that entry pulls in.)
- **Nested ESLint plugin.** `eslint-plugin-simple-import-sort` 13 is installed beside the root's 14, because `@infinitetoken/eslint-config` pins `^13.0.0`. The fix is in the shared config.
- **Packages behind.** Done 2026-12-27: all on their latest, with @tastic/shell 0.45.1 (`.claude/CLAUDE.md`, "Shell 0.45.1"). Both fingerprints moved, so phones need a new build.
- **Web output and module type.** `web.output: single` and `"type": "module"` are outliers in the fleet (reported).

### Decided by Jay (2026-12-27)

- **A deleted profile takes its stats and unlocks with it, in every app.** One rule in `@tastic/shell`. For a profile deleted in another game, forget it only on an explicit record of the deletion, never because it is missing from the roster: a missing or empty shared roster reads as `[]`, and entries a version can't read are dropped one at a time. Done 2026-12-27, not released.
- **Feedback-press lint rule: on for every app, through `@infinitetoken/eslint-config`.** It is on in AtlasTastic and Lumber only today.
- **Remove `.fingerprintignore` at the next native build.** Compare `npx expo-updates fingerprint:generate` with and without it first. Decided for AlphaTastic, AtlasTastic, HexFleet and Lumber. Checked here on 2026-12-24: the fingerprint hashes masked-view by its `package.json`, not the manifest the ignore file names.

## With `@tastic/shell` 0.47.0: five tests close Settings the old way (2026-12-29)

Settings is a full page in every shell game from 0.47.0 (any game whose settings scroll in the dialog gets the page, Jay). It closes with Back, not Done, so in `src/__tests__/components/` change:

- `GameScreen.test.tsx` and `PnpFlow.test.tsx` (three), and `WordSearchScreen.test.tsx`'s timing test: `getByText('Done')` after opening Settings becomes `getAllByLabelText('Back').at(-1)!`, the page's Back over the board's. Add it to what each test unpacks.
- `WordSearchScreen.test.tsx`, "leaves from Back and opens Settings from the cog": the last `getByLabelText('Back')` becomes `getAllByLabelText('Back')[0]!`.
- `playRoute.test.tsx`'s Done is the rules sheet's, so it stays.

Tried against the unreleased packages on 2026-12-29. No app code changes.
