# Review log — Vault

_Written by the reviewer after every run. Newest run at the top._

Last reviewed commit: fdb1f51 (main, after PRs #52-#55 merged; unchanged through run 26)
Last reviewed branch: main (no open builder PRs)

## Signals

### Rejected
_(none yet)_

### Missed
_(none yet)_

### Overruled
_(none yet)_

### Noise
- 2026-11-30 (run 8): no reply yet to anything since run 1: proposal #1, NEEDS_DHRUV Q1, PRs #29, #30, #31, #39, #41, #42 and seven issues. Not proof he's ignoring them (he may just be busy), but my small-fix PRs now form a long chain. Asked him in NEEDS_DHRUV Q2 how he wants them.

- 2026-12-04 (run 26): main hasn't changed since run 13 (3 days, 13 runs in a row), and nothing I've raised has had a reply: 3 questions, 2 proposals, 26 issues, 25+ PRs, now a chain of 14 log-only PRs that each has to go in order. Every run still does a full deep pass and a full digest. Pattern seen 3+ times -> proposal #3.

### Drift
- 2026-11-28: Google Drive sync ("Get my vault from Google Drive", sync status line) and the Important-entries unlock bar/dialog exist in code but no journey covers them. Drive can't be walked until it's switched on (no client ID in the build). Journey 06 step 3 covers Important only lightly. Watch: if this still holds after Phase 4 setup, propose a sync journey.
- 2026-11-28 (run 2): Important entries have behaviour no journey exercises: locking when he leaves the app, a 3-minute hard limit, and asking for the master password on save. Found a real gap there (#16). Second sighting; one more and I'll propose an Important-entries journey.

- 2026-11-28 (run 3): Important behaviour changed again (main unlock now opens Important; leaving the app only locks it after a minute away). Third sighting -> proposal #1. Also new and uncovered by any journey: recovery questions, change master password, Settings, looks (themes), dated notes, Face ID / Touch ID, side-by-side layout on wide screens, automatic update while locked.

- 2026-11-29 (run 4): new and uncovered by any journey: item kinds (Card, Software license, API key, ID document, Secure note), your own boxes ("+ Add field"), locked documents on items, "Use the vault in Google Drive instead", changing one recovery question. Real gaps found in two of them (#32, #33). Proposal #1 still waiting; if it's approved I'll suggest a third journey for item kinds and documents.

- 2026-11-29 (run 5): new and uncovered by any journey: his own categories (add / rename / remove), his own item types, auto-lock time setting per device, list order pills (A–Z / By type / By category), Face ID for Important. Real gap found in categories (#38). Proposal #1 still waiting; if approved, a third journey for Settings (categories, item types, auto-lock time) is next.

- 2026-11-29 (run 7): offline use and the sync status line have no journey (journey 08 in the brief's top jobs, "later phases"). Found a real gap (finding 1, run 7). One sighting so far.

- 2026-11-30 (run 8): no journey covers the per-device auto-lock setting or Important's 3-minute hard limit (journey 06 predates both). Part of proposal #1's Important journey; one sighting for the setting.

- 2026-11-30 (run 9): recovery questions and change master password walked by hand; still no journey (part of proposal #1). Found two gaps there (finding 1, #44).

- 2026-11-30 (run 10): journey 04 (search and copy) predates the redesign: it still expects Show/Hide and doesn't cover Return-to-copy, the list's Copy button, order pills or searching while Important is locked. Real gap found there (#46). One sighting; if it recurs I'll propose rewriting journey 04.

- 2026-11-30 (run 11): journey 03 (add and edit) also predates the redesign: it expects notes inside the edit form (they're on the item page now) and a "Saved" message, and doesn't cover the kind picker, moving between Everyday and Important, or documents. Real gap found there (#48). Second sighting of an out-of-date journey (with run 10's journey 04); one more and I'll propose refreshing the old journeys.

- 2026-12-01 (run 12): journeys 01 and 02 are also out of date: 01 expects the empty list right after setup (recovery questions and the kit now come first) and doesn't cover the new-device path; 02 expects a Show/Hide control (removed on purpose). Third sighting of old journeys (runs 10, 11, 12) -> proposal #2.

- 2026-12-01 (run 13): new and uncovered by any journey: Archive / Unarchive and the Archived page, saved login IDs (Settings + pills on new items), the password shown while adding a new item, and the pull-to-refresh guard. One sighting each; if proposal #2 is approved, Archive belongs in journey 05 (delete) and login IDs in journey 03.

- 2026-12-01 (run 15): the six looks (Settings) and Archive's place in the delete question have no journey; journey 05 (delete) predates Archive. Fits proposal #2's refresh if approved.

- 2026-12-01 (run 14): two-device Google Drive sync has no journey (brief top job 8). Walked it for the first time with a fake Google Drive and found a real gap (#57). First sighting for sync; if it recurs I'll propose a sync journey.

- 2026-12-02 (run 16): dated notes on items and his own item types have no journey (notes predate journey 03's refresh; item types are Settings). Found a real gap in notes (#60). Fits proposal #2 (journey 03) if approved.

- 2026-12-02 (run 17): Face ID / Touch ID (switch on, unlock, Important with a fresh touch, a missing passkey, password change) has no journey. Walked it for the first time with Chrome's pretend fingerprint reader and found a real gap (#62). First sighting for Face ID; fits proposal #1 (Important journey) if approved.

- 2026-12-02 (run 18): documents on items (add, too-big file, open on the other device, delete vs edit across devices) have no journey. Walked them across two devices with the fake Google Drive and found a real gap (#64). Second sighting for documents (run 4 was the first); fits proposal #2 (journey 03) if approved.

- 2026-12-02 (run 19): monthly backups (made, kept, pruned, reached after a password change or on a new phone) and the emergency kit after a password change have no journey. Walked backups for the first time with the fake Google Drive and a moved clock; found #66 and new evidence for #40. First sighting for backups.

- 2026-12-03 (run 20): the printed emergency kit and the small-screen layouts (flip phone cover, closed foldable, phone on its side) have no journey. Walked both for the first time; nothing broken, one small tap-size gap. First sighting.

- 2026-12-03 (run 21): the app switching itself to a newly published version (noted as uncovered in run 3) still has no journey. Walked it for the first time by publishing a second build mid-session; found #69. First sighting.

- 2026-12-03 (run 22): the vault open in two windows on one Mac (installed app plus a tab, or two tabs) has no journey. Walked it for the first time; found real data loss (#71). First sighting.

- 2026-12-03 (run 23): changing the master password on one device and then using another device has no journey (run 9 walked the change on one device only). Walked it for the first time across two devices; found #73. Fits proposal #1's recovery-and-master-password journey if approved.

- 2026-12-04 (run 24): a full-size vault (hundreds of items) has no journey; every journey uses two or three items. Walked it for the first time with 250 fake items; speed is fine, found one everyday annoyance (Back loses your place). First sighting.

- 2026-12-04 (run 25): persona 3's worst day, a new phone **and** a forgotten master password (recovery answers on a vault just fetched from Drive), has no journey; run 9 walked recovery on one device only. Walked it for the first time; found #76. Fits proposal #1's recovery journey if approved.

- 2026-12-04 (run 26): no journey checks the app with a keyboard only, with a screen reader, or with bigger text (all journeys assume default text size and a mouse or finger). Walked it for the first time; found #78. First sighting.

### Told directly
_(none yet)_

## Runs

### 2026-12-04 (run 26)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2, Q3) or IMPROVEMENTS (#1, #2), no comments from Dhruv on my PRs or issues since run 25. Deeper pass on something never walked: **reading and getting around the app without a mouse or perfect eyesight** (bigger text, contrast, keyboard only, screen reader names).
**Tested:** `npm ci`, `npm test` (213/213), `npm run build`, `vite preview`. Headless Chromium, phone at 390x844 and Mac at 1280x800, fake data only (`Fake-Master-Pass-2026`, `Streamflix Premium Family Plan`, `Demo Bank` (Important), `Acme Hardware`, `jane.doe@example.com`, `Fake-Pass-123!`): Tab order on setup and the list, opening an item with Enter, Tabs to "Copy password"; the names a screen reader gets for every button on the list and item page; the copy message's announcement; Mac at 200% zoom (640x400); phone with text raised from 17 to 21, 24 and 28 px; contrast of the grey text.
**What works well:** every icon button has a spoken name ("Lock the vault (log out)", "Copy password for Acme Hardware", "Add an item"); letter tiles and decorative icons are hidden from screen readers; the "Copied" message is announced; buttons show a clear focus ring; Mac zoom at 200% has no sideways scrolling; and the layout copes well with much bigger text (buttons grow, long names get "...").
**Findings:**
1. NEW, everyday comfort: the app ignores the iPhone's own Text Size setting (one fixed size), and the grey second lines (username, labels, Drive status, tips) are about 3 to 1 contrast, under the usual 4.5 to 1 for small text. Since the layout already handles bigger text, following the iPhone setting is a small change. -> issue #78 (A: follow iPhone Text Size, S; B: slightly darker grey, touches his chosen look, S). Picture: `2026-12-04-larger-text.png` in the project's review folder.
2. Minor, no action: on the Mac, opening an item leaves the keyboard at the top of the page, so reaching the big "Copy password" takes 17 Tabs (it goes back through the whole list first); new screens don't move the keyboard or a screen reader to their heading. Only matters for keyboard-only use; he uses a trackpad and touch.
3. Minor, small fix waiting (PR pile limit, Q2 A): the Important star on each row has its "Important" label on a plain span, which VoiceOver may skip, so a screen reader can't tell Important rows apart. Fix: mark it as an image.
4. Harmless, as before (run 4, item 6): one blocked inline style line in the console at start-up.
5. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48, #50, #57, #60, #62, #64, #66 (+ Q3), #69, #71, #73, #76; PRs #29-#31, #39, #41-#43, #45, #47, #49, #51, #56, #58, #59, #61, #63, #65, #67, #68, #70, #72, #74, #75, #77 waiting. Small fixes logged in runs 13-24 still waiting (PR pile limit, Q2 A).
**Actions:** issue #78 (label `reviewer`, assigned to Dhruv); picture in the project's review folder; proposal #3 in IMPROVEMENTS.md (Noise). No new small-fix PR (pile limit, Q2 A). This log goes up on its own branch, stacked on PR #77, as a log-only PR.
**Decisions:** Issue rather than a small fix: following the iPhone text setting changes the size base for all six looks at once, more than a couple of lines. Kept the darker-grey idea as option B because it changes the look he picked. Didn't file the keyboard-only friction: no sign he works that way.
**Proposals:** #3 new (quieter runs while nothing changes); #1 and #2 still open.

### 2026-12-04 (run 25)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2, Q3) or IMPROVEMENTS (#1, #2), no comments from Dhruv on my PRs or issues since run 24. Deeper pass on persona 3's worst day, never walked: **a new phone and a forgotten master password**, getting in with the recovery answers on a vault just copied from Google Drive.
**Tested:** `npm ci`, `npm test` (213/213), build with the test Google ID. Headless Chromium, a "Mac" at 1280x800 and a "phone" at 390x844 (touch), separate profiles, the builder's fake Google Drive, fake data only (`Fake-Master-Pass-2026` -> `Fake-Master-Pass-2027`, made-up answers like `rusty`, `maple street`, `Streamflix`, `Demo Bank` (Important)): Mac creates, sets 10 questions (12 s), connects, adds two items; phone "Get my vault from Google Drive" -> "Forgot it?" -> 8 answers in capitals -> "Not now" -> list -> Settings > Change master password; lock, "Forgot it?" again with answers 3-10 -> new password -> kit; Mac then tries old and new passwords.
**What works well:** the kit's steps match the screens; after fetching, "Forgot it?" is right there; capitals don't matter and blank answers are skipped, so 8 answers opened in about 0.3 s; Drive connected by itself on the answers tap; both Everyday and Important opened; the offer of a new password is plain and kind; saving it goes straight to the emergency kit and syncs.
**Findings:**
1. NEW, stuck: after "Not now", Settings > Change master password asks for the **current** master password, the one he just said he forgot; switching on Face ID and editing the questions want it too. The only way out is Lock -> "Forgot it?" -> answer again, and nothing says so. -> issue #76 (A: keep the no-old-password change open until the vault locks, S; B: words only, S). Picture: `2026-12-04-not-now-then-stuck.png` in the project's review folder.
2. Seen again, not repeated: after the phone chose a new password, the Mac opened once with the old one and then refused it (#73). Right after "Get my vault from Google Drive", the unlock screen still offers "Use the vault in Google Drive instead" (#33), which reads oddly on a device that just did exactly that.
3. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48, #50, #57, #60, #62, #64, #66 (+ Q3), #69, #71, #73; PRs #29-#31, #39, #41-#43, #45, #47, #49, #51, #56, #58, #59, #61, #63, #65, #67, #68, #70, #72, #74, #75 waiting. Small fixes logged in runs 13-24 still waiting (PR pile limit, Q2 A).
**Actions:** issue #76 (label `reviewer`, assigned to Dhruv); picture in the project's review folder. No new small-fix PR (pile limit, Q2 A). This log goes up on its own branch, stacked on PR #75, as a log-only PR.
**Decisions:** Issue, not a small fix: the better answer (A) changes how the rescue is held in the session, which is off-limits to me; B is wording but only half fixes it. Not NEEDS_DHRUV: a dead end, not a direction choice.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-04 (run 24)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2, Q3) or IMPROVEMENTS (#1, #2), no comments from Dhruv on my PRs or issues since run 23. Deeper pass on something never walked: **a full-size vault** (every earlier run used two to a dozen items; he'll move in a few hundred once import or typing catches up), on a phone with the processor slowed 4x to stand in for an older iPhone.
**Tested:** `npm ci`, `npm test` (213/213), `npm run build`, `vite preview`. Headless Chromium, phone at 390x844 (touch) and Mac at 1280x800, fake data only (`Fake-Master-Pass-2026`, 250 logins like `Granite Bank 9` / `jane.doe+9@example.com` / `Fake-Pass-9!`, then 60 `Demo Shop` items spread over five categories): added all 250 through the screens, timing each save; then, slowed 4x: typing a search, Return to copy, the three order pills, opening an item, Back, editing, lock and unlock; scrolled down a long list, opened an item and came Back (phone, A–Z and By category; and Mac side by side).
**What works well:** it stays quick with 250 items. Saving took about the same time for item 250 as item 1 (0.06 s); on the slowed phone a search keystroke shows results in under 0.1 s (0.25 s for the first letter), Return copied the right password at once, opening an item took 0.1 s, the order pills about 0.2-0.3 s, and unlock 1.4 s (mostly the deliberate slow lock). The locked box for 250 items is about 100 KB, so Drive sync stays small. A search is kept when he comes Back. On the Mac, picking an item from far down the list keeps the list where it was.
**Findings:**
1. NEW, small fix waiting (PR cap, Q2 A): on the phone, Back from an item always jumps the list to the top. With a long list browsed "By category" (or A–Z), he scrolls down to, say, Shopping, opens one item, taps Back, and has to scroll all the way down again for the next one. Cause: every screen change scrolls to the top, including returning to the list. Fix: remember where the list was and put it back on Back (new screens still start at the top). Picture: `2026-12-04-back-jumps-to-top.png` in the project's review folder.
2. Minor, no action: with a long list there's no quick way to jump to a letter or a category (the iPhone Contacts-style A–Z strip). Search covers it well enough today; worth an idea only if he says browsing feels slow once his real items are in.
3. Harmless, as before (run 4, item 6): one blocked inline style line in the console at start-up; nothing visible breaks.
4. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48, #50, #57, #60, #62, #64, #66 (+ Q3), #69, #71, #73; PRs #29-#31, #39, #41-#43, #45, #47, #49, #51, #56, #58, #59, #61, #63, #65, #67, #68, #70, #72, #74 waiting. Small fixes logged in runs 13-20 still waiting (PR pile limit, Q2 A).
**Actions:** picture in the project's review folder. No new issue (nothing lost, nothing broken) and no new small-fix PR (pile limit, Q2 A). This log goes up on its own branch, stacked on PR #74, as a log-only PR.
**Decisions:** Logged the Back fix as a small fix rather than an issue: it's layout behaviour in one place, exactly what the charter lets me fix myself once the pile shrinks. Didn't file the A–Z strip: a new feature with no sign yet that he needs it.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-03 (run 23)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2, Q3) or IMPROVEMENTS (#1, #2), no comments from Dhruv on my PRs or issues since run 22. Deeper pass on something never walked: **changing the master password on one device, then picking up the other** (run 9 changed it on one device only; run 19 looked at backups afterwards).
**Tested:** `npm ci`, `npm test` (213/213), build with the test Google ID. Headless Chromium, a "Mac" at 1280x800 and a "phone" at 390x844 with Chrome's pretend fingerprint reader, separate profiles, the builder's fake Google Drive, fake data only (`Fake-Master-Pass-2026` -> `Fake-Master-Pass-2027`, `Streamflix`, `Fake-Pass-123!`): Mac creates and connects; phone gets the vault from Drive and switches Face ID on; Mac changes the password; phone tries the new password, then Face ID, then locks and tries old and new again; phone reloads and tries Face ID.
**What works well:** the Mac syncs the change straight away and opens the emergency kit to write the new one down; the phone picks up the new password quietly on its next sync with nothing lost; once Face ID is tapped after the change, its message ("switched off because your master password… changed… switch it on again in Settings") is clear.
**Findings:**
1. NEW, stuck: on the phone, the **new** password is refused with "That master password didn't work" until the phone syncs, and it can't sync until it's unlocked; the **old** one works once, then never again. No screen explains it, and the Mac's change screen promised "Other devices switch to the new password when they next sync." "Use the vault in Google Drive instead" sits right under the error (ties to #33). -> issue #73 (A: two lines of wording, S; B: try the typed password on Drive's copy, M). Picture: `2026-12-03-new-password-refused-other-device.png` in the project's review folder.
2. New evidence on #62: after the change reached the phone, Settings still said "✓ On for this device" and the Face ID button stayed until tapped once; the Mac never says Face ID will need switching on again elsewhere. -> comment on #62.
3. Same root as Q3 (no new question): a device that hasn't synced keeps opening with the old password, so a password changed "because someone saw it" still opens a tablet in a drawer until that tablet is next unlocked online. Builder's notes list it as a known limit. Added one line to Q3.
4. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48, #50, #57, #60, #64, #66 (+ Q3), #69, #71; PRs #29-#31, #39, #41-#43, #45, #47, #49, #51, #56, #58, #59, #61, #63, #65, #67, #68, #70, #72 waiting. Small fixes logged in runs 13-20 still waiting (PR pile limit, Q2 A).
**Actions:** issue #73 (label `reviewer`, assigned to Dhruv); comment on #62; one line added to NEEDS_DHRUV Q3; picture in the project's review folder. No new small-fix PR (pile limit, Q2 A). This log goes up on its own branch, stacked on PR #72, as a log-only PR.
**Decisions:** Issue, not a small fix: option A is only wording, but the refusal message sits in the unlock flow next to sync behaviour, and the builder may prefer B; I gave both. Not NEEDS_DHRUV: no direction choice, just a dead end.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-03 (run 22)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2, Q3) or IMPROVEMENTS (#1, #2), no comments from Dhruv on my PRs or issues since run 21. Deeper pass on run 21's leftover, never walked: **the vault open in two windows on the same Mac**.
**Tested:** `npm ci`, `npm test` (213/213), `npm run build`, `vite preview`. Headless Chromium at 1280x800, one browser profile with two or three windows, fake data only (`Fake-Master-Pass-2026`, `Streamflix`, `Acme Hardware`, `Demo Library`, `Lake Skiff`, `jane.doe@example.com`, `Fake-Pass-123!`): both windows unlocked, each adds an item, then a fresh window checks what was really kept; three ways: Google Drive not connected, connected and online (fake Google Drive from the builder's sync test), connected but offline with the first window closed before the second saves.
**What works well:** with Drive connected and online, the next sync quietly puts back anything one window wiped; no errors in the page; each window works normally on its own.
**Findings:**
1. NEW, data loss: a save in one window writes its own copy over the one on the device, so an item saved in the other window disappears with no warning (both say saved). Without Drive, each window wipes the other's latest item in turn. With Drive but offline, window 1 said "Offline. Changes are saved here and will sync later.", and once back online the item was gone for good from the Mac and from Drive. Save code is off-limits -> issue #71 (A: one window at a time with "Use this window instead"; B: re-read and merge before each save; S/M). Picture: `2026-12-03-second-window-wipes-item.png` in the project's review folder.
2. Mostly a Mac problem: on iPhone the home-screen app and Safari keep separate storage. Chrome's installed app shares storage with Chrome tabs, so it applies there.
3. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48, #50, #57, #60, #62, #64, #66 (+ Q3), #69; PRs #29-#31, #39, #41-#43, #45, #47, #49, #51, #56, #58, #59, #61, #63, #65, #67, #68, #70 waiting. Small fixes logged in runs 13-20 still waiting (PR pile limit, Q2 A).
**Actions:** issue #71 (label `reviewer`, assigned to Dhruv); picture in the project's review folder. No new small-fix PR (pile limit, Q2 A). This log goes up on its own branch, stacked on PR #70, as a log-only PR.
**Decisions:** Issue rather than NEEDS_DHRUV: it breaks "never lose a password", so fixing it isn't a direction choice; I offered two ways and a pick in the issue. Not a security issue: nothing is exposed.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-03 (run 21)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2, Q3) or IMPROVEMENTS (#1, #2), no comments from Dhruv on my PRs or issues since run 20. Deeper pass on one thing never walked: **the app switching itself to a newly published version** (built in PR #28; read in code only in run 3, item 6).
**Tested:** `npm ci`, `npm test` (213/213), two production builds (the second with one harmless extra line) served from a local folder I could swap mid-session, so the service worker saw a real "new version published". Headless Chromium at 390x844 (touch) and 1280x800, fake data only (`Fake-Master-Pass-2026`, `Streamflix`, `Acme Hardware`, `jane.doe@example.com`, `Fake-Pass-123!`): new version arrives while adding an item; then tapping Lock; then unlocking on the new version; a new version arrives while editing, then auto-lock (set to 1 minute) fires; a control run of the same auto-lock with no update waiting; a new version arrives while the master password is half typed.
**What works well:** the switch never happened while he was typing an item or his master password (boxes kept their text); tapping Lock moved to the new version within a second or two and every item was there after unlocking; nothing broke on either screen size and no errors in the page.
**Findings:**
1. NEW, trust: if an update is waiting when auto-lock fires, the app reloads into the new version at once and the line "Locked because nobody was using it." disappears; he sees the plain welcome line instead. Control run without an update keeps the line. Once PR #43 lands, its "What you were typing wasn't saved." warning would vanish the same way. -> issue #69 (S: carry the one-line reason across the reload, or hold the update until he's back). Picture: `2026-12-03-autolock-reason-lost-on-update.png` in the project's review folder.
2. Minor, no action: the check for a new version only happens when the app comes back to the front or is first opened, so an update that lands while he's on the unlock screen and then clears the box waits until next time. That's fine; nothing is lost.
3. Not checked: two Mac tabs open at once (one locked, one unlocked) when an update arrives. Read from code: the locked tab switches, the open one waits until it locks; the app is one file, so the open tab shouldn't miss anything. Worth a real check another day.
4. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48, #50, #57, #60, #62, #64, #66 (+ Q3); PRs #29-#31, #39, #41-#43, #45, #47, #49, #51, #56, #58, #59, #61, #63, #65, #67, #68 waiting. Small fixes logged in runs 13-20 still waiting (PR pile limit, Q2 A).
**Actions:** issue #69 (label `reviewer`, assigned to Dhruv); picture in the project's review folder. No new small-fix PR (pile limit, Q2 A). This log goes up on its own branch, stacked on PR #68, as a log-only PR.
**Decisions:** Issue, not a small fix: the change sits in the update code next to the service worker and the auto-lock (both off-limits to me), so it's the builder's to make. Not NEEDS_DHRUV: no direction choice, just a missing message.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-03 (run 20)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2, Q3) or IMPROVEMENTS (#1, #2), no comments from Dhruv on my PRs or issues since run 19. Deeper pass on two things never walked: **the emergency kit as printed paper** (persona 3 has only this sheet on a new device) and **the small screens** he named (flip phone outside screen, closed foldable, phone on its side).
**Tested:** `npm ci`, `npm test` (213/213), `npm run build`, `vite preview`. Headless Chromium, fake data only (`Fake-Master-Pass-2026`, `Streamflix Premium Family Plan`, `Demo Bank` (Important), `Acme Hardware`, `jane.doe@example.com`, `Fake-Pass-123!`). Kit: printed to Letter-size PDF from a phone-size window in Plain (light and dark), Brass, Ledger, Signal, Harbour and Field. Screens at 260x300 and 240x320 (flip cover), 344x882 (closed foldable), 844x390 (phone on its side), 390x844: setup, recovery screen, kit, kind picker, add form, item page, list, lock, wrong then right password, Important locked bar and its password box, delete question, Settings; checked for sideways scrolling, cut-off text and small buttons.
**What works well:** the kit prints as one clean black-on-white page in every look, even with the phone in dark mode (no dark background wasting ink), with the web address in bold, numbered steps, and long blank lines for handwriting; buttons and the yellow "print this" box don't print. On the flip cover nothing scrolls sideways, every pop-up fits, long names are cut neatly with "…", and the item page puts Copy username / Copy password right at the top. Phone on its side switches to list-and-item side by side and both Copy buttons are on screen without scrolling.
**Findings:**
1. NEW, small fix waiting (PR cap, Q2 A): the "Lock now" link in the "Important is open" bar is 17 px tall on a phone and 15 px on the flip cover (Apple suggests 44). It's the one button that shuts his bank passwords away on purpose. Fix: give it the same full-size tap area as the other buttons.
2. Minor, no action: on the flip cover and with the phone on its side, the "Important is open… Lock now" bar sits below the bottom of the screen, so he only sees it if he scrolls. Worth a look only if he uses the cover screen for Important items.
3. Minor, no action: on the 300 px-tall cover screen the "Google Drive: not connected" line plus "Connect Google Drive" button take a third of the screen before the list starts. In normal use (Drive connects on unlock) it's one short line, so it only matters offline.
4. Not checked: the kit text when recovery questions are set up (my script didn't get past the questions screen in time); read from code, it says to tap "Forgot it?" and not to write the answers on the sheet, which is right.
5. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48, #50, #57, #60, #62, #64, #66 (+ Q3); PRs #29, #30, #31, #39, #41, #42, #43, #45, #47, #49, #51, #56, #58, #59, #61, #63, #65, #67 waiting. Small fixes logged in runs 13-18 still waiting (PR pile limit, Q2 A).
**Actions:** none outside this log: no new issue (nothing broken) and no new small-fix PR (pile limit, Q2 A). This log goes up on its own branch, stacked on PR #67, as a log-only PR.
**Decisions:** Kept the "Lock now" size as a logged small fix rather than an issue: it's exactly the kind of fix the charter lets me do myself once the pile shrinks. Didn't file the off-screen bar or the Drive line: borderline, and they'd be noise until he says he uses the cover screen.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-02 (run 19)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2) or IMPROVEMENTS (#1, #2), no comments from Dhruv on my PRs or issues since run 18. Deeper pass on the least-covered Must Have: **monthly backups in Google Drive** (never walked, only read in code), plus the **emergency kit after a master password change**.
**Tested:** `npm ci`, `npm test` (213/213), build with the test Google ID. Headless Chromium, a "Mac" at 1280x800 and new "phones" at 390x844, separate profiles, one fake Google Drive, browser clock moved forward month by month for 14 months, fake data only (`Fake-Master-Pass-2026` / `-2027`, `Streamflix`, `Acme Hardware`, `Month Item 2…12`): connect Drive, add, delete, lock and unlock each month (with and without changes), count and name the backups, change the master password, put a backup in place of the main copy and open it on a new phone with the old password, remove the main copy from Drive and try "Get my vault from Google Drive" on a new phone, then sync the Mac again.
**What works well:** backups are named plainly ("Vault backup 2027-04.pwvault") and hold only the locked box; after a password change the emergency kit opens straight away; if the main copy disappears from Drive, any device that still has the vault quietly puts it back on its next sync and says "Synced".
**Findings:**
1. NEW, trust (security, details only in NEEDS_DHRUV Q3): after changing the master password, the older backup copies in Drive still open with the old one (checked by opening one on a new phone), and the screen doesn't say so. Same for recovery answers. Builder's notes list it as a known limit, but he's never been told in plain words. -> issue #66 + NEEDS_DHRUV Q3 (A: re-lock the backups too, M).
2. New evidence on #40 (backups he can't reach): the first backup is taken the moment Drive is connected, so it's empty; a backup is only made in months with a change, and after that change (7 backups over 14 fake months); Settings and the kit never mention backups; and on a new phone with the main copy gone, "Get my vault from Google Drive" says "No vault found in that Google Drive yet." with seven backups sitting there. -> comment on #40. Picture: `2026-12-02-backups-not-found-new-phone.png` in the project's review folder.
3. Not a problem (checked): keeping 12 backups means 12 copies, not 12 months, so quiet months make the history longer, not shorter.
4. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #44, #46, #48, #50, #57, #60, #62, #64; PRs #29, #30, #31, #39, #41, #42, #43, #45, #47, #49, #51, #56, #58, #59, #61, #63, #65 waiting. Small fixes logged in runs 13-18 still waiting (PR pile limit, Q2 A).
**Actions:** issue #66 (label `reviewer`, assigned to Dhruv); comment on #40; NEEDS_DHRUV Q3; picture in the project's review folder. No new small-fix PR (pile limit). This log goes up on its own branch, stacked on PR #65, as a log-only PR.
**Decisions:** Q3 goes to Dhruv because it's a choice about how far a password change should reach (and touches sync, off-limits to me). Kept the public issue to the user-level symptom. Added the backup points to #40 instead of a new issue: same root problem, the safety net he can't reach.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-02 (run 18)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2) or IMPROVEMENTS (#1, #2), no new comments on my PRs or issues since run 17. Deeper pass on **documents kept with an item** (only touched briefly in runs 4, 6 and 11), across two devices.
**Tested:** `npm ci`, `npm test` (213/213), build with the test Google ID. Headless Chromium, a "Mac" at 1280x800 and a "phone" at 390x844 touch, separate profiles, one fake Google Drive, fake data only (`Fake-Master-Pass-2026`, `Lake Skiff`, `jane.doe@example.com`, `Fake-Boat-123!`, a fake `fake-hull-registration-scan.pdf`, an 11 MB fake `big-fake-video.mov`): add a document on the Mac, open it on the phone, button sizes, a too-big file alone and mixed with a small one, delete the item on the phone while the Mac edits it, open the document afterwards on both, sync again.
**What works well:** a document added on the Mac reaches the phone and opens there; deleting an item removes its document from Drive too; Drive only ever holds the locked file.
**Findings:**
1. NEW, a document stranded on one device: phone deletes an item, Mac (not yet synced) edits it, the edit wins and the item comes back still listing its document, but the document is gone from Drive. The phone says "still on its way from Google Drive. Try again in a moment." forever; only the Mac has it. Sync is off-limits -> issue #64 (A: put it back from the device that has it + honest message, S/M). Picture: `2026-12-02-document-stuck-on-its-way.png` in the project's review folder.
2. NEW, small fix waiting (PR cap, Q2 A): picking a file over 10 MB does nothing at all: no message, no document. The "too big" message is written, then the page redraws and wipes it (same family as PR #29, but this message isn't a pop-up so #29 doesn't cover it). Fix: only redraw if something was added, or show it as a pop-up message.
3. Second sighting (first in run 8): pop-up messages are one line on the phone and cut off; today's "This document is still on its way from Go…" lost its key words. Small fix waiting (PR cap): let the message wrap to two lines.
4. Minor: a document's Open and Delete links are 20 px tall on the phone, side by side (Apple suggests 44). Same family as the note's Edit link (run 16).
5. Not repeated: the delete question still doesn't say documents go too (#40).
6. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48, #50, #57, #60, #62; PRs #29, #30, #31, #39, #41, #42, #43, #45, #47, #49, #51, #56, #58, #59, #61, #63 waiting.
**Actions:** issue #64 (label `reviewer`, assigned to Dhruv); picture in the project's review folder. No new small-fix PR (pile limit, Q2 A). This log goes up on its own branch, stacked on PR #63, as a log-only PR.
**Decisions:** Issue rather than NEEDS_DHRUV: it breaks "never lose anything", not a direction choice. Kept the three small screen fixes in the log instead of opening PRs, as agreed in Q2 A, until some of the pile is merged.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-02 (run 17)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2) or IMPROVEMENTS (#1, #2), no new comments on my PRs or issues since run 16. Deeper pass on **Face ID / Touch ID** (never walked by me before; read in code only in runs 3-5), plus run 16's leftover: **removing one of his own item types**.
**Tested:** `npm ci`, `npm test` (213/213), `npm run build`, `vite preview` (on `localhost`: passkeys refuse a bare IP address). Headless Chromium with Chrome's pretend fingerprint reader (PRF on) at 390x844 touch, and 1280x800 for item types, fake data only (`Fake-Master-Pass-2026` / `-2027`, `Streamflix`, `Demo Bank` (Important), `Lake Skiff`, `FAKE-HULL-123`, `FAKE-REG-999`): switch on in Settings, lock, unlock by Face ID, search an Important name afterwards, open Important with a fresh touch, a refused glance, the passkey removed from the device (three taps), Settings afterwards, switch off and on twice, change master password then try Face ID. Item types: make "Boat registration" (Text + Hidden), add an item, remove the type, open, edit and save the item, check "+ Add".
**What works well:** switching on is two calm steps (password, then glance) and a wrong password is refused plainly; Face ID unlock opens Everyday only and the Important bar and "Look in Important too" behave as they do after a password unlock; opening Important offers Face ID first with the password underneath; after a master password change, the first Face ID tap says exactly why it's off and what to do, and the button goes away. Removing an item type asks first, says items keep their boxes, and they do (the Hidden value survives an edit and save).
**Findings:**
1. NEW, dead end (and the one he already hit on 2026-11-29): if the passkey is gone, every Face ID tap says "didn’t finish. Try again, or type your master password.", the button stays, and Settings still says "✓ On for this device". Each switch-on also leaves another passkey named just "Vault" (3 after two off/on cycles), so tidying Passwords can remove the live one again. -> issue #62 (A: say what to do, name passkeys by device and date, S). Picture: `2026-12-02-face-id-passkey-gone.png` in the project's review folder.
2. Minor, in #62: the Important box says "Enter your master password…" right above the Face ID button.
3. Minor, no action: changing the master password doesn't mention that Face ID will be switched off; he finds out (clearly) on the next Face ID tap.
4. Test-tool quirk, not filed: after toggling the pretend reader's "verified" setting, re-switching on reported "cancelled"; a clean run without that toggle worked every time. A real iPhone is the real test.
5. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48, #50, #57, #60; PRs #29, #30, #31, #39, #41, #42, #43, #45, #47, #49, #51, #56, #58, #59, #61 waiting.
**Actions:** issue #62 (label `reviewer`, assigned to Dhruv); picture in the project's review folder. No new small-fix PR (pile limit, Q2 A). This log goes up on its own branch, stacked on PR #61, as a log-only PR.
**Decisions:** Issue, not a small fix: the wording part is small, but naming passkeys touches the Face ID code next to the key-sealing code, which deserves the builder's eye. Not a security issue: nothing is exposed, it's a way of getting stuck.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-02 (run 16)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2) or IMPROVEMENTS (#1, #2), no new comments on my PRs or issues since run 15. Deeper pass on two areas never walked: **dated notes on items** and **his own item types** (Settings > + New item type), plus how notes behave when changes arrive from his other device.
**Tested:** `npm ci`, `npm test` (213/213), build with the test Google ID. Headless Chromium, a "Mac" at 1280x800 and a "phone" at 390x844, separate profiles, one fake Google Drive, fake data only (`Fake-Master-Pass-2026`, `Streamflix`, `Acme Hardware`, `Demo Hardware`, `Lake Skiff`, `FAKE-HULL-123`, `FAKE-REG-999`, notes like "ref FAKE-REF-0042"): add an empty note, a two-line note, edit a note to blank, note button sizes, Back with a half-typed note; typing a note (and editing one) on the phone while the Mac saves another item, then syncing; the same with nothing new from the Mac (control); resizing the Mac window across the two-column width while typing a note; making "Boat registration" (no name first, then Text + Hidden boxes), using it under "+ Add", the item page, the list row, searching by box value and by type name.
**What works well:** notes keep line breaks and show a clear date and time; a blank note is refused ("The note is empty."), and an empty Add note just puts the cursor in the box; own item types are easy: plain name check, boxes appear on the new item, no login boxes when unticked; the Hidden box isn't shown on the item page; the type's name shows on the row and is searchable.
**Findings:**
1. NEW, loses typing: a half-typed note (or a note being edited) is wiped, with no message, when this device syncs and the other device has saved anything at all. With nothing new from the other device, the note survives (control). Resizing a Mac window or turning a tablet across the two-column width does the same. Cause: the item page is redrawn when changes arrive. -> issue #60 (A: don't redraw while a note has typing, S). Picture: `2026-12-02-note-wiped-by-sync.png` in the project's review folder.
2. Minor, in #60: the note's "Edit" link is about 26x32 px on the phone, right next to "Delete"; Back with a half-typed note drops it with no question (same family as #12).
3. Not checked: removing an item type (my script's selector missed the Settings row; code says items keep their boxes). Next time.
4. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48, #50, #57; PRs #29, #30, #31, #39, #41, #42, #43, #45, #47, #49, #51, #56, #58, #59 waiting.
**Actions:** issue #60 (label `reviewer`, assigned to Dhruv); picture in the project's review folder. No new small-fix PR (pile limit, Q2 A). This log goes up on its own branch, stacked on PR #59, as a log-only PR.
**Decisions:** Filed as an issue, not a small fix: the change is in screen code (not off-limits) but it changes when the page redraws, and I'm at the PR limit anyway. Not NEEDS_DHRUV: it's a bug against "never lose anything", not a direction change.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-01 (run 15)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2) or IMPROVEMENTS (#1, #2), no new comments on my PRs or issues since run 14. Deeper pass on **job 6, deleting safely** (last walked in run 6, before Archive existed), plus the **six looks** (never walked).
**Tested:** `npm ci`, `npm test` (213/213), `npm run build`, `vite preview`. Headless Chromium at 390x844 (touch) and 1280x800, fake data only (`Fake-Master-Pass-2026`, `Streamflix`, `Acme Hardware`, `Demo Bank` (Important, with a fake note), `jane.doe@example.com`, `Fake-Stream-123!`): Delete button size and place; the "Are you sure?" box (default button, tap outside, Escape); deleting for real; the wide-screen right-hand side afterwards; archiving then deleting from the Archived page (including the last archived item); the delete question on an Important item with a note; lock and unlock afterwards; search for the deleted name. Looks: all six in light and dark on the phone list, with a contrast measurement on the main labels.
**What works well:** Edit / Archive / Delete are full-size (44 px) and well apart on both sizes; "Keep it" is focused first; tapping outside the box doesn't delete anything; on the Mac the right side goes back to "Pick a password on the left." instead of showing a ghost; deleting the last archived item leaves a calm "Nothing archived." page with "‹ All items"; the item stays gone after lock and unlock. All six looks are readable in light and dark; names, Copy buttons and the Important bar are all comfortably clear.
**Findings:**
1. New angle on #40 (no way back from a delete): now that Archive exists, the delete question still only says "This can’t be undone." and never mentions Archive, the button right next to it. Suggested option D on #40: an "Archive instead" button in the question (screen only, no vault or sync change, S). Commented on #40.
2. Not repeated: "Deleted." still never shows (PR #29); Escape still doesn't close the question (PR #30); with Important locked and only Important items, the list still also says "Nothing saved yet." under the locked bar (run 3, minor).
3. Minor, no action: in the Plain and Harbour looks, a few small labels (the "Google Drive: …" line, the item's second line, the Lock button) measure about 3 to 3.5 : 1 contrast, under the 4.5 : 1 usually advised for small text. They read fine in screenshots; only worth a look if he says the small grey text is hard to read outdoors.
4. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #44, #46, #48, #50, #57; PRs #29, #30, #31, #39, #41, #42, #43, #45, #47, #49, #51, #56, #58 waiting.
**Actions:** comment on #40 (option D). No new issue and no new small-fix PR (pile limit, Q2 A). This log goes up on its own branch, stacked on PR #58, as a log-only PR.
**Decisions:** Kept "Archive instead" on #40 rather than a new issue: same user problem (a delete he regrets), and the old issue already holds the evidence. Didn't file the contrast numbers: they're borderline and he's never mentioned small text, so it would be noise.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-01 (run 14)
**Reviewed:** nothing new: `main` still @ fdb1f51, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2) or IMPROVEMENTS (#1, #2), no new comments on my PRs or issues. Deeper pass on the least-covered job: **job 8, Google Drive sync between Mac and phone** (never walked before; real Google needs his account, so I used the builder's fake Google Drive from `tests/e2e/two-device-sync.mjs`).
**Tested:** `npm ci`, `npm test` (213/213), build with the test Google ID. Headless Chromium, a "Mac" at 1280x800 and a "phone" at 390x844, separate profiles, one shared fake Drive, fake data only (`Fake-Master-Pass-2026`, `Streamflix`, `jane.doe@example.com`, `Fake-Stream-OLD-1!` / `-NEW-2!` / `-NEW-3!`, `Acme Hardware`): Mac creates and connects, phone gets the vault from Drive; phone changes a password (online, and offline then back online) while the Mac then edits the username of the same item; passwords read back by copying on both devices, after a lock and unlock too; Drive refusing saves (server error); Google pass expiring.
**What works well:** getting the vault onto the second device is smooth; a Drive error says "Couldn’t sync with Google Drive. Will try again shortly." with a Try again button; an expired Google pass falls back to "Connect Google Drive" and nothing typed is lost.
**Findings:**
1. NEW, loses a password: phone changes Streamflix's password (synced), then the Mac, which hadn't fetched it yet, changes only the username. The Mac's older copy of the whole item wins and the new password is gone on both devices; both say "✓ Synced". Same with the phone offline. Cause: one winner per item, only notes and documents merged one by one. Archive and category renames trigger it too. Sync is off-limits -> issue #57 (A: merge each detail separately, M).
2. Not a finding (checked): right after an offline save the line still says "Synced" for about 1.5 s before switching to "Offline…"; that's just the short wait before it tries.
3. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48, #50; PRs #29, #30, #31, #39, #41, #42, #43, #45, #47, #49, #51, #56 waiting.
**Actions:** issue #57 (label `reviewer`, assigned to Dhruv). No new small-fix PR (pile limit, Q2 A). This log goes up on its own branch, stacked on PR #56, as a log-only PR.
**Decisions:** Filed as an issue, not NEEDS_DHRUV: it's a bug against a Must Have ("merge without losing anything"), not a direction change. Kept the exploit-free wording since the repo is public, though this is data loss, not a security hole.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-01 (run 13)
**Reviewed:** `main` @ fdb1f51. Merged since run 12 (all builder work): PR #52 (password shown while adding a new item), #53 (Archive), #54 (saved login IDs), #55 (stop pull-down-to-refresh locking the app). No open builder PRs. No answers in NEEDS_DHRUV (Q1, Q2) or IMPROVEMENTS (#1, #2), no new comments on my PRs or issues. All 11 of my waiting PRs still merge cleanly with the new `main`.
**Tested:** `npm ci`, `npm test` (213/213), `npm run build`, `vite preview`. The builder's own click-throughs (archive, login IDs, pull-to-refresh, app flow) all pass here. My own walk in headless Chromium at iPhone 13 and 1280x800, fake data only (`Fake-Master-Pass-2026`, `Streamflix`, `Acme Hardware`, `jane.doe@example.com`, `Fake-Stream-123!`): Settings > Login IDs (empty, duplicate in other capitals, a very long address), pills on a new item, password shown then Hide, editing an item (password hidden, no pills), Archive from a search, the Archived page and an archived item, Back from it, Edit while archived. Also merged PR #29 into a scratch copy to see whether it fixes the new messages. Pull-to-refresh only checked with simulated finger drags; a real iPhone is still the real test.
**What works well:** Archive is calm and reversible: the item page says "Archived on <date>. It's hidden from the list and search." with Unarchive right there, and a search miss offers "Look in Archived (1)". Login IDs refuse an empty box and a duplicate (capitals ignored) in plain words; a long email is cut off neatly in its pill; a tap fills the username box. The new-item password shows as he types with a clear "Hide", while editing an old item still starts hidden.
**Findings:**
1. NEW, same cause as run 6: archiving an item he found by searching lands him on "Nothing called “stream”. + Add “stream”". The confirmation ("Archived. Find it under “Archived”…") never shows (PR #29's cause), so the item just seems to vanish. "Look in Archived (1)" softens it. Small fix (clear the search after Archive, like PR #41 does for Delete): waiting, PR cap. Picture: `2026-12-01-archive-from-search.png` in the project's review folder.
2. Wider, PR #29: none of the new messages show either ("Archived…", "Back in your list.", "Login ID saved / changed / removed."). Checked: with PR #29 merged into a scratch copy, "Saved." and the Archive message both appear, and all 213 tests pass. PR #29 now covers 12+ messages.
3. Minor: login ID pills are 34 px tall (same as the order pills, run 10) and the "Unarchive" link in the archived bar is only 19 px tall on the phone (the full-size Unarchive button further down is fine). Next small fix once the pile shrinks.
4. Watching: an older copy of the app on another device doesn't know about Archive; if it saves that item before updating, the item could come back unarchived. Nothing is lost, and the app updates itself while locked, so low risk.
5. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48, #50; PRs #29, #30, #31, #39, #41, #42, #43, #45, #47, #49, #51 waiting.
**Actions:** picture in the project's review folder. No new issue and no new small-fix PR (8+ waiting, Q2 A). This log goes up on its own branch, stacked on PR #51, as a log-only PR.
**Decisions:** Kept the Archive-from-search finding as a logged small fix rather than an issue, since it's the same one-line cause as PR #41. Didn't flag showing the new-item password as a risk: he asked for it, and it only shows on a new item.
**Proposals:** none new; #1 and #2 still open.

### 2026-12-01 (run 12)
**Reviewed:** nothing new: `main` still @ 18c78d8, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2) or IMPROVEMENTS, no new comments on my PRs or issues. Deeper pass on **jobs 1 and 2, first-time setup and unlocking**, plus persona 3 (new device with the kit in hand). Last walked in runs 3-5.
**Tested:** `npm ci`, `npm test` (194/194), `npm run build`, `vite preview`. Headless Chromium at iPhone 13 and 1280x800, fake data only (`Fake-Master-Pass-2026`): too-short password, mismatched second box, box not ticked, create (about 0.3 s here), recovery questions screen (skipped), emergency kit on screen and printed to a Letter PDF, first list, reload, wrong password, same password in capitals, right password (about 0.3 s here; iPhone timing still needs his phone). Also a fresh "new phone" opening the app as the kit tells him to.
**What works well:** the three setup checks come one at a time in plain words and nothing typed is lost; cursor starts in the password box on both screens; wrong password is calm and keeps what he typed, selected; "Print" is the big button on the kit, not "Continue"; the printed kit fits one page with long writing lines and correct steps.
**Findings:**
1. NEW: on a new phone, "Get my vault from Google Drive" (kit step 2) sits under "Create my vault", below the bottom of the screen on an iPhone and on a Mac window. With his master password in hand he'd type it into the boxes in front of him and get a new, empty vault ("Nothing saved yet"). Recoverable in four screens, but on his worst day. -> issue #50 (A/B/C, S).
2. Minor, small fix waiting (PR cap): no "Caps Lock is on" hint on the unlock box; with the password drawn as dots and no Show button, he can't see why it fails.
3. Minor, no action: right after creating the vault, the recovery questions screen asks for the master password a third time (needed to lock in the answers). Fine, just noticeable.
4. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46, #48; PRs #29, #30, #31, #39, #41, #42, #43, #45, #47, #49 waiting.
**Actions:** issue #50; picture in the project's review folder (`2026-12-01-new-device-drive-button-hidden.png`); proposal #2 (refresh journeys 01-04). No new small-fix PR (8 waiting). This log goes up on its own branch, stacked on PR #49, as a log-only PR.
**Decisions:** Moving the Drive button is a change to how the first screen works for a new device, so issue only. Third out-of-date journey sighting, so opened proposal #2 per the rules.
**Proposals:** #2 new; #1 still open.

### 2026-11-30 (run 11)
**Reviewed:** nothing new: `main` still @ 18c78d8, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2) or IMPROVEMENTS, no new comments on my PRs or issues. Deeper pass on **job 5, adding and editing an item** (last walked properly in run 3-4, before order pills, own categories and the Important timer setting).
**Tested:** `npm ci`, `npm test` (194/194), `npm run build`, `vite preview`. Headless Chromium at iPhone 13 and 1280x800, fake data only (`Streamflix`, `Acme Hardware`, `jane.doe@example.com`, `Fake-Stream-123!`, a 29-byte fake text document): Save with no name; add a login; add a second item with the same name in other capitals; add a note and a document, then move the item from Everyday to Important; open the document afterwards; with Important locked, edit an Everyday item, move it to Important, Cancel the password ask; Return in the Website box of a new login.
**What works well:** moving an item between Everyday and Important keeps its notes and its document (and the document still opens); saving to a locked Important asks for the password, and Cancel keeps everything typed; a missing name gets a plain message.
**Findings:**
1. NEW: Return (the phone keyboard's Go key) in any box of the add/edit form saves at once. Typing name + website and pressing Return saved a login with no username or password, and its page then showed "Password ••••••••" as if one were stored. -> issue #48 (A/B/C, S).
2. Minor, in #48, no action: same-name items save with no hint; after "Please give the entry a name." the cursor isn't moved to the Name box (message at the bottom, box at the top on the phone).
3. Small fix waiting (PR cap, Q2): show "—" instead of dots when there's no password (one line in `src/ui/app.ts`). Plus run 10's Copy/pill tap sizes.
4. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44, #46; PRs #29, #30, #31, #39, #41, #42, #43, #45, #47 waiting.
**Actions:** issue #48; picture in the project's review folder (`2026-11-30-return-saves-half-filled.png`). No new small-fix PR (8 waiting). This log goes up on its own branch, stacked on PR #47, as a log-only PR.
**Decisions:** Changing what Return does is a flow change, so issue only, with the "—" part flagged as a future small fix.
**Proposals:** none new; #1 still open.

### 2026-11-30 (run 10)
**Reviewed:** nothing new: `main` still @ 18c78d8, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2) or IMPROVEMENTS, no new comments on my PRs or issues. Deeper pass on **jobs 3 and 4, finding and copying a password** (last walked in run 3, before order pills, categories on rows and the 1-minute Important timer setting).
**Tested:** `npm ci`, `npm test` (194/194), `npm run build`, `vite preview`. Headless Chromium at iPhone 13 and 1280x800, clipboard read back, fake data only (`Acme Hardware`, `Streamflix`, `Google` (Important), `Demo Bank` (Important), `Demo Bank rewards`, username `jane.doe@gmail.com`, passwords like `Fake-Acme-111!`): search by name, website, username, a pasted login address, a typo; Return after each; same with Important locked; search box after lock and unlock; tap sizes on the list.
**What works well:** name searches put the right item first and Return copies it (checked by reading the clipboard); website search works; the copy message names the item; the search box is emptied after a lock, so nothing he looked for is left on screen; the "Important entries are locked" bar sits right above the results.
**Findings:**
1. NEW: Return copies whatever is first even when it isn't what he meant. "gmail" (in three usernames, no name) copied Acme Hardware's password; with Important locked (its normal state a minute after unlock), "demo bank" copied "Demo Bank rewards" and didn't offer "Look in Important too". A pasted login address finds nothing. -> issue #46 (A/B/C, S).
2. Minor, not acted on (PR cap, see Q2): the list's Copy button is 36 px tall and the order pills 34 px on the phone, under the 44 px Apple suggests; Copy is the most-tapped button in the app. Next small fix once some PRs are merged.
3. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40, #44; PRs #29, #30, #31, #39, #41, #42, #43, #45 waiting.
**Actions:** issue #46; picture in the project's review folder (`2026-11-30-return-copies-wrong-item.png`). No new small-fix PR (8 waiting, the limit from Q2 A). This log goes up on its own branch, stacked on PR #45, as a log-only PR.
**Decisions:** Search ranking lives in `src/model.ts` (not off-limits) but changing when Return copies is a flow change, so issue only. Kept the pasted-address case in the same issue rather than a separate one, since it's the same job.
**Proposals:** none new; #1 still open.

### 2026-11-30 (run 9)
**Reviewed:** nothing new: `main` still @ 18c78d8, no open builder PRs, no answers in NEEDS_DHRUV (Q1, Q2) or IMPROVEMENTS, no new comments on my PRs or issues. Deeper pass on the least-covered area: **recovery questions and changing the master password** (persona 3, getting back in; never walked by me before, only read in code).
**Tested:** `npm ci`, `npm test` (194/194), `npm run build`, `vite preview`. Headless Chromium at iPhone 13 (plus 320 px and 1280x800 for the fix), fake data only (`Fake-Master-Pass-2026`, made-up answers like `Rusty`, `Maple Street`): set up 10 questions (13 s with a progress count), print-kit screen, lock, "Forgot it?", 7 right in capitals (calm refusal after ~12 s, answers stay in the boxes), 8 right in lower case with extra spaces and 2 left blank (opens at once, offers a new master password), "Not now", Settings > Change master password with a wrong current password (calm message, new boxes kept), then the right one (lands on the kit, good), old password refused, new one opens, "Forgot it?" still offered.
**What works well:** capitals and spaces really don't matter; blank answers are skipped so 8 typed answers check in under a second; wrong answers never say which ones were wrong (right for safety); after a rescue the app suggests a new password but lets him say "Not now"; changing the password takes him straight to the kit to write it down.
**Findings:**
1. NEW: on the phone, two of the suggested questions ("…your first car or truck?", "…a teacher you remember from school?") were cut off after two lines on the setup screen, so he'd answer a half-shown question. Small fix -> PR #45 (box grows to fit).
2. NEW: answers are hidden as he types and typed only once, so a typo is saved for good and nothing ever lets him check them; he'd find out on the day he's locked out, after a 30-45 s wait on the phone. -> issue #44 (A: "Check my recovery answers" in Settings, S-M).
3. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40; PRs #29, #30, #31, #39, #41, #42, #43 waiting.
**Actions:** small-fix PR #45 (assigned to Dhruv; stacked on PR #43, same reason as runs 6-8); issue #44; before/after picture in the project's review folder (`2026-11-30-recovery-question-boxes-before-after.png`).
**Decisions:** This makes 8 waiting small-fix PRs, the limit I suggested in Q2 (A); until he answers or some are merged, new small fixes go in the log and digest only. The fix is in the screen code only (`src/ui/app.ts`, `src/style.css`); recovery crypto untouched. Didn't propose showing the answers: he chose hidden answers, so #44 suggests a check instead.
**Proposals:** none new; #1 still open (this run is more evidence for its recovery journey).

### 2026-11-30 (run 8)
**Reviewed:** nothing new: `main` still @ 18c78d8, no open builder PRs, no answers in NEEDS_DHRUV or IMPROVEMENTS, no comments on my PRs or issues. Deeper pass on **job 7, trusting it locks itself (and that Important asks again)**, last walked properly in run 3, before the auto-lock setting and Face ID for Important existed.
**Tested:** `npm ci`, `npm test` (194/194), `npm run build`, `vite preview`. Headless Chromium at iPhone 13 and 1280x800 with a fake clock, fake data only (`Streamflix`, `Demo Bank`, `jane.doe@example.com`, `Fake-Bank-456!`): copy then wait 31 s (clipboard empty, good); Important idle 65 s (locks, good); half-filled new item left 4.5 min (still there) then 5+ min (locks); copied password gone after the lock; steady typing in an Important edit for 3+ minutes; leaving the app 40 s (Important stays open) and 70 s (locks); closing the tab and reopening (unlock screen). Face ID for Important not clicked through (no fingerprint reader here).
**What works well:** every lock fired when promised at both sizes; clipboard wipe and lock-time clipboard clear both worked; the Important bar says plainly whether it's open; leaving for under a minute keeps Important open, as he chose.
**Findings:**
1. NEW: if he starts adding an item and walks off for 5 minutes (say, to find the password on paper), the app locks and the item is gone; the unlock screen only says "Locked because nobody was using it." Locking is right (the typing can't safely be kept), but he should be told. Small wording fix -> PR (see Actions).
2. Got clearer, #16: Important's 3-minute hard limit closed an Important edit **while I was typing steadily** (after 150 s on the phone, since the clock starts at unlock, not at Edit), and the only message was "Important entries locked again." The bar had promised "It locks after 1 minute of no use", with no word of the 3-minute cap. Same PR now says "Locked again. Your edit wasn’t saved."; the cap itself is lock behaviour (off-limits) -> new evidence added to #16.
3. Minor, noted on #16: the Important bar could mention the 3-minute cap ("…or 3 minutes at most") so the cut-off isn't a surprise. Next small fix if #16 isn't changed.
4. Still open, not repeated: #12, #13 (+ Q1), #32, #33, #38, #40; PRs #29, #30, #31, #39, #41, #42 waiting.
**Actions:** small-fix PR #43 (assigned to Dhruv), stacked on PR #42 (same reason as runs 6-7); comment on #16; NEEDS_DHRUV Q2 (how he wants my small fixes); before/after pictures in the project's review folder (`2026-11-30-autolock-message-before-after.png`, `2026-11-30-important-lock-message-before-after.png`).
**Decisions:** Changed only the two messages in `src/ui/app.ts`; when and how it locks is untouched. Kept the Important message short (the pop-up message is one line and cut off anything longer on the phone; checked). Asked Q2 rather than stopping PRs on my own, since the charter allows them.
**Proposals:** none new; #1 still open.

### 2026-11-29 (run 7)
**Reviewed:** nothing new: `main` still @ 18c78d8, no open builder PRs, no answers in NEEDS_DHRUV or IMPROVEMENTS, no comments on my PRs #29, #30, #31, #39, #41 or issues. Per the rules, a deeper pass on the least-covered top job: **job 8, using it offline / installed** (never walked by me before).
**Tested:** `npm ci`, `npm test` (194/194), `npm run build`, `vite preview`. Headless Chromium at iPhone 13 size and 1280x800, fake data only (`Demo Bank`, `Streamflix`, `jane.doe@example.com`): set up online, add an item, cut the internet, close and reopen the app (like opening the installed app on a plane), unlock, copy, add an item, tap the Drive button, internet back on. Also a fresh device with no internet tapping "Get my vault from Google Drive". Real Google sign-in not reachable from here, so the "back online" moment is checked from code only.
**What works well:** the app opens, unlocks, copies (clipboard wipe message shown) and saves with no internet at both sizes; nothing looks broken.
**Findings:**
1. NEW: with no internet, the line under the header says "Google Drive: not connected." with a "Connect Google Drive" button that does nothing when tapped. Because the Google pass is never saved, this is what he sees every time he opens it offline, even on a device that syncs fine, so it reads like Drive got unhooked. The app already has the right words ("Offline. Changes are saved here and will sync later.") but never reaches them. Small wording fix -> PR (see Actions).
2. NEW: on a new device with no internet, "Get my vault from Google Drive" (and the "Replace" confirm) says "Still connecting to Google. Try again in a moment." It will never connect. Same PR: now says "No internet right now. Connect to Wi-Fi or mobile data, then try again."
3. Watching: when the internet comes back he still has to tap "Connect Google Drive" once to send offline changes up (browsers only allow the Google window during a tap). Not a bug, and changes are kept on the device meanwhile; worth checking on his phone.
4. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38, #40. "Saved." again didn't show after an offline save (PR #29 fixes it).
**Actions:** small-fix PR #42 (assigned to Dhruv), stacked on PR #41 (same reason as run 6); before/after pictures in the project's review folder (`2026-11-29-offline-status-before-after.png`, `2026-11-29-offline-new-device-before-after.png`).
**Decisions:** The change is wording on the screen only (`src/ui/app.ts`); sync code (off-limits) is untouched. I hid the Connect button only while there's no internet, since it can't work then. My open PRs are now a chain (#39 -> #41 -> this one), so they should be merged in that order.
**Proposals:** none new; #1 still open.

### 2026-11-29 (run 6)
**Reviewed:** nothing new: `main` still @ 18c78d8, no open builder PRs, no answers in NEEDS_DHRUV or IMPROVEMENTS, no comments on my PRs #29, #30, #31, #39. Per the rules, a deeper pass on the least-covered top job: **job 6, deleting safely** (only touched briefly in runs 1 and 3).
**Tested:** `npm ci`, `npm test` (194/194), `npm run build`, `vite preview`. Headless Chromium at iPhone 13 size and 1280x800, fake data only (`Streamflix`, `jane.doe@example.com`, `Fake-Pass-123!`): item with a note and a small document, Delete, Return key on the "Are you sure?" box, Delete for real, what the list shows afterwards, whether the locked document left the device, any way back.
**What works well:** "Are you sure?" names the item and says it can't be undone; "Keep it" is the default, so a stray Return keeps it (checked); Edit and Delete are full-size, 44 px, well apart; the locked document is removed from the device along with the item, so nothing is left behind.
**Findings:**
1. NEW: after deleting from a search (the usual way he'd find it), he lands back on the list with the old search still typed, so the screen says "Nothing called “Streamflix”. + Add “Streamflix”". With "Deleted." also not showing (PR #29), the moment right after a delete reads like "your password is missing, want to add it?". Small fix -> PR (clears the search after a delete).
2. NEW: there's no way back from a delete at all: no "Recently deleted", no Undo, and the monthly Drive backups can't be opened from the app. -> issue #40 (options A/B/C, S-M).
3. Minor, noted in #40: the "Are you sure?" box doesn't say the item's notes and documents go too.
4. Still open, not repeated: #12, #13 (+ Q1), #16, #32, #33, #38; my PRs #29, #30, #31, #39 waiting.
**Actions:** issue #40; small-fix PR (stacked on PR #39, see Decisions); before/after screenshots in the project's review folder.
**Decisions:** This session may only push to its own branch (`claude/project-thread-9imvpd`), so the fix and this log went up together as one PR. I built it on top of PR #39's branch so the log carries on from run 5 without a clash; it targets that branch and moves to `main` once #39 is merged. Undo / recently deleted is a flow change touching vault and sync code (off-limits), so issue only.
**Proposals:** none new; #1 still open.

### 2026-11-29 (run 5)
**Reviewed:** `main` @ 18c78d8. Merged since run 4: PRs #34-#37 (his own categories and item types; master password boxes no longer offered to the Keychain; auto-lock time per device; Face ID can open Important with a fresh touch; line-icon star, category on every row, order pills). No open builder PRs. No answers in NEEDS_DHRUV or IMPROVEMENTS; my PRs #29, #30, #31 still waiting.
**Tested:** `npm ci`, `npm test` (194/194), `npm run build`, `vite preview`. Headless Chromium at iPhone 13 and 1280x800, fake data only: setup, master password box (plain text box drawn as dots, autocomplete off: Keychain shouldn't recognise it, still needs his real iPhone), Settings categories (add, duplicate name refused in plain words, rename with Important open and locked), auto-lock choices, order pills By category, Important unlock from the bar, new item type "Boat registration" and an item made from it. Face ID for Important not clicked through (no fingerprint reader here); reviewed from the decision log only.
**What works well:** order pills are clear and the category on every row helps; duplicate category names get a calm message; auto-lock choices are sensible and have no "never"; making an item type is easy and it shows up under "+ Add" straight away.
**Findings:**
1. NEW: renaming a category while Important is locked leaves Important items under the old name, which then vanishes from the list; "By category" shows two groups. -> issue #38 (S).
2. Got wider: #32 (look-alike boxes, typed detail lost) now also applies to his own item types. Commented on #32; PR #31 would cover both.
3. Still present (run 3 item 5, run 4 item 4): Lock button tap area 36 px tall on the phone. Small fix -> PR (bigger tap area, same look).
4. Still open, not repeated: #12, #13 (+ Q1), #16, #33. "Item type made" message also doesn't show after Save; same cause as PR #29.
5. On the Mac (side-by-side) there's no "‹ Back" after saving an item; not a problem, the list is beside it.
**Actions:** issue #38; comment on #32; small-fix PR for the Lock tap area (with this log on the same branch, see Decisions).
**Decisions:** This session may only push to its own branch (`claude/project-thread-ax79dd`), not to `main` or a `reviewer/*` branch, so the Lock fix and this log update went up together in one PR to `main`, as two separate commits. Kept the category fix as an issue: it touches the vault code, which is off-limits for me.
**Proposals:** none new; #1 still open.

### 2026-11-29 (run 4)
**Reviewed:** `main` @ bf5e807. PR #28 merged, which also brought: item kinds with your own boxes, locked documents, real Google Drive (client ID now in the build), "Use the vault in Google Drive instead", one-question recovery change, auto-update while locked, line icons. No open builder PRs. No answers in NEEDS_DHRUV or IMPROVEMENTS; no comments on #12, #13, #16, #29, #30.
**Tested:** `npm ci`, `npm test` (171/171), `npm run build`, `vite preview`. Headless Chromium at 1280x800 and iPhone 13, fake data only: setup, recovery questions screen (skipped), emergency kit, kind picker, Card/membership and API key forms, Login (Important) on phone, Copy from list on a card item, add/delete a fake document (delete asks first), lock, "Use the vault in Google Drive instead" warning (cancelled). Google sign-in and real Drive sync not clicked through (needs his Google account); one-question recovery change reviewed from code only.
**What works well:** the kind picker is plain and well described; documents are simple (Add, Open, Delete with a clear "can't be undone" question); the Drive-replace warning says plainly that anything only on this device is lost.
**Findings:**
1. NEW, data loss: on Card/licence/key items each detail has two look-alike white boxes; typing the number into the top one ("Number") saves it as the box's name, and Save quietly drops the empty box, so the number is gone. Small fix for the look -> PR #31; the silent drop itself -> issue #32 (S).
2. NEW: "Use the vault in Google Drive instead" is a full-size button under Unlock on every device, forever, including ones already synced. Once-only, can't-undo action next to the everyday button -> issue #33 (S/M).
3. Changed: #13 / NEEDS_DHRUV Q1. The "Get my vault from Google Drive" button now exists, but a kit printed at setup still tells him to use Drive before his vault is in Drive. Q1 reworded.
4. Still open, not repeated: #12, #16. Lock button on the phone still about 35 px tall (run 3, item 5); next small fix if still there.
5. PRs #29 and #30 were stranded when PR #28's branch merged; both still apply cleanly, so I pointed them at `main` instead.
6. Harmless console line: the browser reports one blocked inline style at start-up (strict security policy doing its job); nothing visible breaks.
**Actions:** PR #31 (targets main, assigned to Dhruv); issues #32, #33; PRs #29, #30 re-pointed at main; NEEDS_DHRUV Q1 updated. Review request failed again (PR author is his account), assigned instead.
**Decisions:** Only one new small-fix PR this run, since three of mine are already waiting. Kept the look fix (allowed) separate from the save behaviour (flow change, issue only).
**Proposals:** none new; #1 still open.

### 2026-11-28 (run 3)
**Reviewed:** a lot changed since run 2. All builder PRs (#1-#8, #24-#27) are merged into `main` (now 72849ba): recovery questions, change master password, the plain Apple-style redesign built for speed, six looks, dated notes, screen sizes, Face ID / Touch ID. Top of the stack is now PR #28 (`claude/project-thread-0afbor` @ e849747): the app switches to a newly published version by itself while locked, and line icons for Lock and Settings. No answers in NEEDS_DHRUV or IMPROVEMENTS; no comments on #12, #13, #16.
**Tested:** `npm ci`, `npm test` (142/142), `npm run build`, `vite preview`. Headless Chromium at 1280x800 and iPhone 13, fake data only: setup (with recovery questions skipped), emergency kit, empty list, add Everyday + Important entries, search + Return to copy (clipboard held the fake password), lock, wrong then right master password, Settings, "Lock now" on Important, search while Important locked, Cancel on a changed edit, delete with "Are you sure?" and Escape, tap-target sizes on the list. Face ID / Touch ID and Google Drive not clicked through (no fingerprint reader or Google client ID here); the auto-update in PR #28 reviewed from code only.
**What works well:** the new look is calm and fast: Copy on every row, Return copies the best match, big Copy buttons on the entry page; the Important bar is now readable and says plainly when it's locked, and a search miss offers "Look in Important too"; wrong password message is calm; the side-by-side layout on the Mac is tidy. PR #28 only reloads when the vault is locked and nothing is typed, which is the right rule.
**Findings:**
1. Still present from run 1: "Saved." / "Deleted." never show, and now the same for "Note added/saved/deleted", "Recovery questions saved" and "Master password changed". Fixed once for all -> PR #29.
2. Still present from run 2: Escape doesn't close any of the four pop-ups (two "Are you sure?" boxes, Important password, Face ID switch-on). -> PR #30.
3. Fixed by the builder's redesign, so my old PRs are no longer needed: #10 (locked list said "No passwords yet"; now a clear locked bar, though with only Important entries it still also says "No passwords yet" below the bar, minor), #11 (Important bar contrast), #14 (Copy/Show sizes). Closed #9, #10, #11, #14, #15: their target branch was merged, so they could never land; #9 and #15 live on as #29 and #30.
4. Still open, unchanged: #12 (Cancel on a changed edit throws it away with no question; reconfirmed today), #13 + NEEDS_DHRUV Q1 (kit still says "Tap Get my vault from Google Drive" and the published build still has no Google client ID). #16 is partly eased: leaving the app no longer locks Important at once, but the 3-minute hard limit can still cut off an Important edit.
5. Minor, not acted on yet: on the phone the Lock button is 36 px tall (below the 44 px Apple suggests), and it's the button he said he couldn't find. Candidate small fix next run if still present.
6. Watching (PR #28): if a new version finishes downloading a second or two after he opens the app, and he hasn't started typing yet, the page reloads under his finger. Harmless (nothing typed is lost), but may feel like a flicker. Worth a look on his iPhone.
**Actions:** PRs #29, #30 (target PR #28's branch, assigned to Dhruv, not merged); closed my stale PRs #9, #10, #11, #14, #15; proposal #1 in IMPROVEMENTS.md.
**Decisions:** Fixed the message bug once in the shared redraw instead of moving each message, since seven messages had the same problem. Re-made fixes as new PRs rather than force-pushing my old branches.
**Proposals:** #1 add journeys for Important entries and for recovery / change master password (Drift, 3 sightings).

### 2026-11-28 (run 2)
**Reviewed:** nothing new from the builder: `phase-6/security-review` still @ 5fcda58 (PR #8), `main` still 8f1e1fa, no answers in NEEDS_DHRUV or IMPROVEMENTS, no comments on #9-#13. So per the rules, a deeper pass on the least-covered top job: **job 7, Important entries locking**.
**Tested:** `npm ci`, `npm test` (81/81), `npm run build`, `vite preview`. Headless Chromium at 1280x800 and iPhone 13, fake data, browser clock sped up: Important unlock dialog (wrong then right password), leaving the app with a half-filled form (Important open vs locked), editing an Important entry while typing past the 3-minute hard limit, Escape on both pop-ups, button heights on the password screen.
**Findings:**
1. NEW: with Important open, switching apps throws away a half-filled Add/Edit form, even for an Everyday entry, with no message. Also: the 3-minute Important hard limit kicks him out of an Important edit while he is typing, losing it; the bar says "after a minute of no use", which doesn't match. Flow change, and auto-lock is off-limits -> issue #16 (links #12).
2. Carried from run 1 item 6, still present: Escape didn't close the delete or Important pop-ups -> small fix PR #15. Copy/Show buttons 40 px tall -> small fix PR #14 (44 px).
3. Works well: wrong Important password gives a calm message and stays in the box; Important bar clearly shows open/locked; Important entries vanish from the list the moment they lock.
**Actions:** PRs #14, #15 (target `phase-6/security-review`, assigned to Dhruv, not merged); issue #16 (label `reviewer`). Skipped the review request this time (GitHub refused it last run because the PR author is his account).
**Decisions:** Didn't comment on #12 to avoid noise; #16 links to it instead. No new NEEDS_DHRUV question; Q1 still open.
**Proposals:** none (Drift on Important is at 2 sightings; threshold is 3).

### 2026-11-28 (run 1, first run)
**Reviewed:** branch `phase-6/security-review` @ 5fcda58 (PR #8), which contains the whole unmerged stack (PRs #1-#4, #6-#8: Phases 1-6). `main` unchanged since 8f1e1fa. Everything was new to me, so this was a full pass.
**Tested:** `npm ci`, `npm test` (81/81 pass), `npm run build`. Walked journeys 01-06 in headless Chromium against the production build (`vite preview`) at 1280x800 and 390x844 (touch), fake data only, browser clock sped up for the 30 s clipboard wipe, 5 min auto-lock and 1 min Important lock. Also checked light vs dark colour schemes for the list screen. Dev server (`npm run dev`) shows the app unstyled because the strict Content-Security-Policy blocks Vite's injected dev styles; harmless for the real app, but use `npm run build && npx vite preview` for reviews.

**What works well:** setup warning about no password reset is plain and needs a tick; too-short and mismatch messages are clear; create and unlock take about 0.3 s here; wrong password gives a calm message; search covers name, website and username; password hidden by default with Show/Hide; copy says "clears in 30 seconds" and the clipboard really was empty after 30 s; delete asks "Are you sure?" with "Keep it" focused; auto-lock after 5 min shows "Locked after a few minutes of no use." with no password left on the page; Important asks for the master password and relocks after 1 min idle; closing and reopening the tab is locked.

**Findings:**
1. "Saved." and "Deleted." messages never appear (the screen redraw wipes them). Small fix -> PR #9.
2. When only Important entries exist and they're locked, the list says "No passwords yet"; searching "bank" says "Nothing matches". Reads like data loss. Small fix -> PR #10.
3. Important bar is pale yellow on near-white in light mode (~1.4:1 contrast). Small fix -> PR #11.
4. Unsaved edits are lost silently on Cancel and on auto-lock. Flow change -> issue #12 (auto-lock behaviour itself is off-limits; reported only).
5. Emergency kit names a "Get my vault from Google Drive" button that doesn't exist until Drive is switched on (published build has no Google client ID). Issue #13 + NEEDS_DHRUV Q1.
6. Minor, not yet acted on: Escape doesn't close the "Are you sure?" or Important password dialogs; Copy and Show buttons are 40 px tall (Apple suggests 44). Candidate small-fix PRs next run if still present.
7. Not built yet (by plan, not a gap): password maker and KeePass export (Could Have, Phase 8), CSV import (Should Have, Phase 7).

**Actions:** PRs #9, #10, #11 (each targets `phase-6/security-review`, never merged by me); issues #12, #13 (label `reviewer`); NEEDS_DHRUV Q1. Review request on the PRs failed (GitHub won't request review from the PR's own author account); assigned to Dhruv instead.
**Decisions:** Reviewed the top of the stack only, since it contains every earlier phase. Kept to three small-fix PRs this run to avoid flooding him; parked the tap-size/Escape polish for next run.
**Proposals:** none (first run, no evidence yet).

