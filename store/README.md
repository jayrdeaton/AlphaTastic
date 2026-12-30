# App Store

Everything the iOS listing needs. Google Play's checklist is `store/google-play.md`. The text lives in `store.config.json` (repo root), which `eas metadata:push` sends to App Store Connect. The rest is set by hand in App Store Connect once and carries over to later versions.

Drafted 2026-12-15, before AlphaTastic's first submission. Nothing here has been pushed, uploaded or submitted yet.

## Jay's steps, in order

First version:

1. **Settle the app record.** The record made on 2026-10-14 is HangmanTastic, bundle ID `com.infinitetoken.Hangman`. AlphaTastic's bundle ID is `com.infinitetoken.AlphaTastic` (since 2026-11-25), so to App Store Connect it's a different app. Open HangmanTastic's TestFlight tab:
   - **No build was ever uploaded:** App Information, change the bundle ID to `com.infinitetoken.AlphaTastic` (EAS registers it at the first build, so build first if it isn't in the list yet) and the name to AlphaTastic. Apple only allows the bundle ID change while the record has no build.
   - **A build was uploaded:** leave HangmanTastic alone (or remove it, since it was never released) and let the first `eas submit` create a new record named AlphaTastic (`eas.json`'s `submit.production.ios.appName`).
   - Either way, if HangmanTastic was ever sent to App Review, say so in the review notes (below).
2. **Set what's set by hand once** (below): the age rating, App Privacy, App Review contact and notes, content rights, pricing and availability, App Compliance, and TestFlight's Test Information if anyone outside the team tests first.
3. **Upload the screenshots and the header and search art** (not made yet: Screenshots, below).
4. **Ship the version** (the steps under "Every version").
5. **Release:** manual for the first version (press Release once approved), unless you'd rather it go out automatically like DuelTastic's.

Every version:

1. `npm run verify`
2. Build: `npm run build -- --profile production --platform ios` (both platforms: `--platform all`)
3. `npm run submit -- --platform ios --profile production` (uploads the build to TestFlight)
4. Set `store.config.json`'s `apple.version` to `app.json`'s `expo.version`, then `eas metadata:push`
5. Upload the screenshots, and the header and search art, if they changed
6. In App Store Connect: pick the build, fill in anything new below, and Add for Review

**Trying a build on a phone first:** once a build is in TestFlight, add yourself to an internal testing group (TestFlight, Internal Testing, +). Internal testers need no Beta App Review, so the build installs from the TestFlight app as soon as it's processed.

## Pushed by EAS Metadata (`store.config.json`)

Title, subtitle, promotional text, description, keywords, marketing/support/privacy URLs, copyright and categories (Games > Word, Puzzle). Not the age rating: eas-cli can't send Apple's Social Media answer yet (still missing in eas-cli 28.4.1's schema, checked 2026-12-15), so a push with `advisory` updates everything else and then fails. It came out of `store.config.json` on 2026-12-15 and is set by hand (below).

```bash
eas metadata:lint
```

```bash
eas metadata:push
```

`push` needs the app record to exist in App Store Connect and edits its editable version, numbering it from `store.config.json`'s `apple.version`. Keep that equal to `app.json`'s `expo.version`: the release bump moves `app.json` only, so set `apple.version` with it. Without a matching number, push skips the version step (copyright, promotional text, description, keywords, support and marketing URLs) while the rest goes through.

Limits: title 30, subtitle 30, promotional text 170 (editable any time without review), description 4000, keywords 100 in total with the commas (93 used). Keywords don't repeat words already in the title or subtitle ("hangman", "word", "games" and "ads" are indexed from the subtitle; "AlphaTastic" is one word, so it doesn't match a search for "word" or "alpha" on its own, which is why the subtitle says Hangman).

Counts in the listing are floors, never exact (19k+ puzzles, 50+ packs, over 30 achievements), so packs and achievements added in an over-the-air update don't need a store update. The description said "34 achievements" and "Eight art styles" until 2026-12-15.

`releaseNotes` (What's New) is left out for the first version, which has none. Add it to `info.en-US` for every later version.

**What's New** (1.3.0):

```
• Up to eight players in every game: the Players button sets how many
• Each player's own menu: who sits there, their color, or Remove
• Drag players into a new order, or swipe one away
• Word Search, Jumble and Cryptogram keep your puzzle when you leave, even if you close the app
• Puzzle stats count abandoned puzzles and your solve rate
• Pass & Play points in the puzzle games are kept when you close the app
• New guests start on colors that are easier to tell apart
• Cleaner result cards and menus
```

These are the changes since 1.2.0, for the GitHub release and TestFlight's What to Test. The App Store's first version has no What's New, so they don't go in `store.config.json`. If the release lands on another number, rename the heading to match.

## Screenshots (uploaded by hand, not made yet)

`store/screenshots/iphone-medium/` (1206x2622, for the required "6.1" or 6.3" displays" slot) and `store/screenshots/ipad/` (13", 2064x2752, required because `ios.supportsTablet` is on). There is no 6.9" slot. Google Play's phone set is `store/screenshots/android/` (1440x2560). The order in the folder is the upload order; the first three are what search results show. The PNGs and raw captures are build output, ignored by `store/.gitignore` (not the root one, which Expo's fingerprint hashes).

**The plan** (captions and Play's alt text in `store/screenshots.json`, in AlphaSketch Bold, the app's own font, so its license covers every store): eight shots, dark appearance (the chalkboard), the same on every device but 06's subline on the iPad.

1. **01-hangman** "Hangman, Hand-Drawn": a Hangman round about half solved, Classic art, a guess or two wrong so the drawing is under way.
2. **02-home** "Four Word Games in One": Home with the four games.
3. **03-word-search** "Find Every Word": a Medium grid with a few answers found.
4. **04-jumble** "Unscramble the Answers": a round with one answer solved.
5. **05-cryptogram** "Crack the Code": a code with several letters cracked.
6. **06-players** "Up to Eight Players": Hangman's setup page with four seats (profiles Maya, Leo and Priya and a guest), the art row and the packs card in view.
7. **07-packs** "Pick Your Packs": Choose Packs, with progress on several packs and one trophy.
8. **08-stats** "Track Every Win": Stats for one profile, Hangman.

**How to make them** (the app-store-prep skill: `references/apple.md` and `references/google-play.md`):

1. **Seed** with the app's own code, never by hand: a Jest file in `store/seed/` (as DuelTastic's `store/seed/generate.test.ts`) that plays a few weeks of real rounds through the stats engine, `puzzleStatsSlice` and the achievement catalog for Maya, Leo and Priya, about two thirds wins, unlocks puzzles in several packs (one complete), and writes `store/seed/seed.json`: sound off, every game's How to Play seen, dark appearance, and a waiting board per shot (a Hangman round half solved, a Word Search grid, a Jumble round, a Cryptogram code) through the round slice's `puzzleBoards`, so each board opens straight onto the moment. Keys start `hangman:` (the storage prefix kept from before the rename).
2. **Build** a Release build for the simulators (the skill's `sim-build.sh`) and, for Android, a local release APK made `debuggable` so the seed can be written (`references/google-play.md`). Needs about 3 GB free for iOS, more for Android.
3. **Seed and capture** on the shared `AppStore iPhone 6.9` and `AppStore iPad 13` simulators and the `Pixel_9` emulator, one at a time: still captures (`xcrun simctl io <udid> screenshot`, `adb exec-out screencap`), the status bar pinned to 9:41. Then remove the seeded profiles from the simulators' App Group plist, or the next Tastic app shot there shows them.
4. **Check the iPad's layout** while there: the iPad is locked to portrait and draws the phone's game column, so look at Home and each board at 13" before capturing.
5. **Compose:** `~/.claude/skills/app-store-prep/scripts/compose.mjs store/screenshots.json`, then review the set as one contact sheet.

## Header and search results art (uploaded by hand, iOS 27+, not made yet)

`store/screenshots/header.png` (3840 x 1646) and `store/screenshots/search.png` (3840 x 2560), with Google Play's feature graphic beside them, all from a `store/creative/build.mjs` that renders the app's own components (as DuelTastic's does):

- **Header:** no words (the name sits under it): the chalkboard with a Hangman word writing itself in the board's own sketch letters and Classic art drawn in, kept inside what every device shows (about x 330-3510, y 190-1290).
- **Search results:** "Four Word Games" in AlphaSketch at about 250px across the top, a short subline ("Hangman, Word Search, Jumble and Cryptogram"), and the four games' screenshots fanned in phones running off the bottom, on the chalkboard. Built from the iPhone captures, so take the screenshots first.
- **Play's feature graphic** (1024 x 500): the header cropped to Play's shape.

Upload the header and search art in the version's Product Page Information > Header and Search Results, then check both with Preview. The header has no words, so it can go on every localization; the search image's words are English, so it goes on English only.

## Set by hand in App Store Connect

**Age rating: 13+** (App Information, Age Rating; Jay, 2026-11-15: the app isn't aimed at kids, so the listing answers honestly rather than cutting the media packs to 4+). The puzzle answers include real movie, TV, song and game titles:

| Question | Answer |
| --- | --- |
| Alcohol, Tobacco or Drug Use or References | Infrequent/Mild |
| Horror/Fear Themes | Infrequent/Mild |
| Mature/Suggestive Themes | Infrequent/Mild |
| Profanity or Crude Humor | Infrequent/Mild |
| Realistic Violence | Infrequent/Mild |
| Cartoon or Fantasy Violence, Prolonged Graphic or Sadistic Realistic Violence, Guns or Other Weapons | None |
| Sexual Content or Nudity, Graphic Sexual Content and Nudity | None |
| Medical or Treatment Information, Contests, Simulated Gambling | None |
| Gambling, Loot Boxes, Advertising, Messaging and Chat, User-Generated Content, Social Media, Unrestricted Web Access, Parental Controls, Age Assurance, Health or Wellness Topics | No |
| Made for Kids | No |

Infrequent drug or alcohol references and realistic violence are 13+ on Apple's scale, so check that App Store Connect works out 13+. Google Play's IARC answers match these (`store/google-play.md`). Put `advisory` back into `store.config.json` once eas-cli's schema has `socialMedia`.

**App Privacy:** "Yes, we collect data from this app", two types, both from the over-the-air update check (expo-updates to Expo's EAS Update), following Expo's store privacy guide (https://docs.expo.dev/eas-update/store-privacy-declarations/). Nothing the player makes (profiles, settings, stats, unlocked puzzles, custom packs) leaves the device, and nothing in `src/` calls the network (checked 2026-12-15):

| Data type | Purposes | Linked to the user | Tracking |
| --- | --- | --- | --- |
| Identifiers, Device ID | App Functionality, Analytics | No | No |
| Diagnostics, Crash Data | App Functionality | No | No |

The Device ID is the random client ID expo-updates makes at install and sends with every update check; the crash data is the IDs of updates that failed to launch and the launch error, sent back with the next check. This must match the privacy policy at https://games.infinitetoken.com/privacy and Google Play's Data safety answers in `store/google-play.md`. Revisit it if analytics, crash reporting, ads or accounts are ever added.

**App Review Information:** sign-in not required. Contact: name, email and phone (the phone stays out of `store.config.json`, which is public). The same notes go in TestFlight's Test Information (Beta App Review Information) for the first build tested outside the team. Notes:

> No account or sign-in is needed, and there are no in-app purchases or ads.
>
> AlphaTastic is four word games in one app: Hangman, Word Search, Jumble and Cryptogram. Pick one from the Home screen. Each game opens on a setup page: the game's own options, then who's playing (the Players button sets how many, from one to eight people passing the device around), then Ready.
>
> The first time each game starts, its How to Play cards open over the board. Tap through them or Skip. Settings (the cog) shows them again.
>
> Puzzles come from the packs chosen on the setup page (Choose Packs). The Movies, TV Shows, Songs and Video Games packs are real titles, some with mild references to alcohol, drugs, crime or horror, which is why the age rating is 13+. Each player can leave those packs out.
>
> Players can make their own packs (Choose Packs, My Packs, Create) and share one as a .alphatastic file through the system share sheet; opening such a file offers to import it. The app has no server, feed or chat, so nothing a player writes is published by the app.
>
> A puzzle left partway is saved: leaving the board, or closing the app and opening it again, returns to the same puzzle.
>
> The iPhone and iPad stay in portrait.
>
> Player profiles are shared through an App Group with other Tastic games by the same developer, if any are installed. No profile, progress or other game data leaves the device.

If HangmanTastic was ever sent to App Review, add after the first paragraph what happened to it and that AlphaTastic is the four-game pack that replaces it (DuelTastic's and CardTastic's notes have the wording).

**TestFlight, external testing** (only if anyone outside the team tests before review; internal testers need none of this):

- **Beta App Description:** AlphaTastic is four word games in one app: Hangman, Word Search, Jumble and Cryptogram, with 19k+ puzzles across 50+ packs. Play alone or pass the phone around with up to eight players. No ads, no accounts, and it plays offline.
- **Feedback Email:** support@infinitetoken.com
- **Marketing URL:** https://games.infinitetoken.com/alphatastic **Privacy Policy URL:** https://games.infinitetoken.com/privacy
- **Beta App Review Information:** the contact and notes above.
- **What to Test:** play each of the four games alone and with several players (add, remove and reorder players from the Players button and each player's menu), leave a puzzle partway and come back to it, make a pack and share it, and open a shared `.alphatastic` file. Report anything odd with a screenshot and Share Beta Feedback.

**Content Rights:** the app contains third-party content, and the rights are covered:

- **Puzzle answers** are titles and names (movies, shows, songs, games, places, teams, people), facts gathered from Wikipedia's public lists, Wikidata (CC0) and the game catalog of a store Infinite Token owns, with hints from the same facts (an artist, a year, a category). The Movies and TV Shows packs left IMDb's datasets on 2026-11-15, since their terms bar republishing.
- **The AlphaSketch font** is the app's own, made from the Hershey Fonts' Roman Simplex data (free to use; the acknowledgements its distribution asks for are in the font's own license field and `assets/fonts/AlphaSketch-NOTICE.md`).
- **Material Design Icons** (Apache 2.0, through `@expo/vector-icons`).
- **The sound effects** in `assets/sounds/` are Jay's own: all six are byte-identical to the set he made for the Tastic games, `~/Developer/Sounds/soft/` (checked 2026-12-15).

**Pricing and Availability:** Free, every territory but China mainland (an ICP filing and a game approval number, which need a Chinese entity) and Vietnam (a game license through a local company). Apple Silicon Mac unticked for now: not yet run on a Mac. Mac goes on once Jay has run the app on his own Mac (decided 2026-12-30: app by app, starting with How Big?): same build, same version number, only the tick changes. Apple Vision Pro stays unticked: never run on it.

**App Compliance** (General > App Compliance): China mainland's Security Assessment and AI Generated or Synthetic Content, both No: the app isn't offered in China mainland and has neither feature.

**Export compliance:** already answered by `ITSAppUsesNonExemptEncryption: false` in `app.json` (the app's only encryption is HTTPS), so App Store Connect doesn't ask.

**Accessibility (optional):** leave blank until each feature has been checked on a device. Apple asks per feature (VoiceOver, Larger Text, Dark Interface, Reduced Motion and so on), and a claim that doesn't hold up is worse than none.

**Version release:** manual for the first version (step 5 above).
