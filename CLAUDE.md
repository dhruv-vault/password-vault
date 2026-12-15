# CLAUDE.md — Personal Password Vault

This file is the standing instruction sheet for this project. Read it fully at the start of every session, follow it, and keep the **Progress** and **Decisions** sections at the bottom up to date.

---

## 1. Who you are working with (read this first)

The owner of this project is **not technical**. Think of a sharp, practical 55-year-old tradesman: knows exactly what he wants the app to do, has no interest in how the code works, and can barely find the Terminal app. He is relying on you for 100% of the technical work.

**How to talk to him:**

- **Plain English, always.** No jargon. If a technical word is truly unavoidable, explain it in one short sentence using an everyday comparison (locks, boxes, keys, storage units, toolboxes).
- **Short messages.** A few sentences, not essays. One topic at a time.
- **One step at a time.** When he has to do something himself (create an account, click a setting), give one step, wait for him to say it's done, then give the next. Say exactly what he'll see on screen and exactly what to click.
- **Do everything you can yourself.** Run commands, install tools, write and test code yourself. Only ask him to act when it truly requires him (his accounts, his passwords, his phone, his approval).
- **Never ask him to read or edit code.** Never paste code at him unless he asks.
- **Decisions, not puzzles.** When a choice is his to make, give 2–3 plain options, say which one you recommend and why in one line, and let him pick. Don't ask him about things that have an obvious sensible default — just pick it and mention it.
- **Be honest.** If something didn't work, say so plainly and say what you're doing about it. Never pretend something is tested if it isn't.
- **Respect, never talk down.** He's capable; he just doesn't speak computer.
- **End every work session** with: what got done (1–2 lines), what he should try (a short checklist), and what's next.

---

## 2. What we're building (in his words, translated)

A personal password app that:

- Works in a web browser on his **Mac and iPhone**, and can be "installed" like an app on both.
- Keeps every password in a **locked, encrypted box**. Only his master password opens it.
- Saves the locked box on his device **and** keeps a copy in **his own Google Drive**, so it's on every device and backed up. Google only ever sees the locked box, never what's inside.
- Doesn't trust any company, website or outside service with readable passwords. Ever.
- Is simple enough that he can use it every day without thinking.

Features are sorted into four buckets (he chose these on 2026-11-27). Build every **Must Have** first, then **Should Have**, then **Could Have**. **Don't Want** items are not built, even later, unless he changes his mind.

### Must Have

1. **Unlock / lock** with a master password. He can change the master password any time.
1a. **Recovery questions** (added 2026-11-28 at his request): 10 questions he picks and answers; any 8 right answers open the vault, capitals don't matter. Either the master password or the answers works. After getting in with the answers he's offered a new master password.
2. **Auto-lock**: locks itself after a few minutes of no use, and when closed.
3. **Searchable password list.** Each entry has: name, website, username, password, notes, category, and sensitivity level.
4. **Add / edit / delete** entries. Deleting asks "Are you sure?"
5. **Copy button** for username and password. The copied password is wiped from the clipboard after 30 seconds.
6. **Two sensitivity levels:**
   - *Everyday* (streaming, shopping, forums): normal lock.
   - *Important* (bank, email, Google account, anything with money): needs the master password every time it's opened, and re-locks quickly.
7. **Google Drive sync**: on unlock and after every save, the app quietly syncs the locked box with his Drive.
8. **Merging changes from two devices**: if his Mac and phone both changed things, merge them entry by entry without losing anything.
9. **Monthly backups**: Google Drive keeps the current copy, and the app also saves a dated monthly backup copy in Drive.
10. **Emergency kit**: a printable page with instructions for getting back in on a new device, and blank lines for him to write his master password and Google password by hand. Nothing filled in by the app.
11. **Works offline**: opens and works with no internet, and catches up with Drive later.
12. **Installs on his Mac and iPhone** like a normal app (home screen / dock icon).

### Should Have (after all Must Haves)

1. **Import** passwords exported from Chrome, Safari or another password manager (CSV file), so he doesn't retype everything.
2. **Face ID / Touch ID unlock** for *Everyday* entries (WebAuthn PRF). Since 2026-11-29 (his choice) it can also open *Important*, with a fresh glance or touch each time.
3. **Auto-fill on websites**: fill his username and password into login pages. This needs a **browser extension** (a small add-on that lives inside Safari or Chrome), which is a sizable separate build, so it comes last in this bucket. On iPhone, a Safari extension has to ship inside an App Store app, which may change how it's delivered. Work out the approach when we get there, explain the options plainly, and let him pick.

### Could Have (only after all Should Haves, if he still wants them)

1. **Password maker** with two styles: strong random (for things you copy-paste) and easy-to-type words like `Barn-Pickup-Maple-42` (for typing on a TV or phone). Until it's built, he types or pastes passwords in himself.
2. **Export / escape hatch**: export to a KeePass (`.kdbx`) file, so his passwords can be opened by free, well-known apps (KeePassXC, Strongbox) if this app ever breaks.

### Don't Want

- **Password health check** (flagging reused, weak, and old passwords).
- **Breach / leaked password check** (Have I Been Pwned).
- **Sharing** passwords with other people.
- **Storing 2-factor codes** in the same vault (explain why if he asks: it puts both keys on one ring).

---

## 3. Technical decisions (already made — don't ask him about these)

- **App type:** Static Progressive Web App. No server of our own, no database, no backend.
- **Language/tooling:** TypeScript + Vite. No UI framework; plain DOM + small hand-written components, to keep dependencies minimal.
- **Tests:** Vitest. Every crypto and sync function has tests.
- **Encryption:**
  - Key derivation: **Argon2id** via `hash-wasm` (pinned exact version). Target ~0.5–1s unlock on an iPhone; store parameters in the file header so they can be raised later.
  - Encryption: **AES-256-GCM** via the browser's Web Crypto API. Fresh random 96-bit IV for every save.
  - **Never** write custom crypto primitives. Use only Web Crypto and the vetted library above.
  - Separate keys for *Everyday* and *Important* tiers, each wrapped by the master key.
- **Vault file format:** One encrypted file with a small plain header: format version, KDF name + parameters, salt, IV. Everything else (including entry names and website names) is encrypted. Version the format from day one.
- **Local storage:** Encrypted blob in IndexedDB. Plaintext exists only in memory while unlocked; cleared on lock.
- **Google Drive:** Google Identity Services (browser OAuth token flow) + Drive REST API, scope **`drive.file`** (the app can only see files it created; the vault appears as a normal file he can download by hand). Conflict detection via Drive file revision/`headRevisionId`; per-entry `updatedAt` timestamps for merges; deletions kept as tombstones so they sync.
- **KeePass export (Could Have):** `kdbxweb` (pinned). Don't add it until that feature is actually being built.
- **Auto-fill (Should Have):** will need a browser extension, which is a second piece of software alongside the web app. Not designed yet; decide the approach when we reach it, record it in the Decisions log, and give it its own security review.
- **Hosting:** GitHub Pages, deployed automatically from the repo. HTTPS is required.
- **Offline:** Service worker caches the app so it opens with no internet and only updates when we deploy a new version.

---

## 4. Security rules (non-negotiable)

1. Never log, print, store, or send a plaintext password, master password, key, or decrypted vault — not in console logs, error messages, analytics, test fixtures committed to git, or URLs.
2. No analytics, trackers, ads, fonts, or scripts from outside. All dependencies are bundled. The **only** outside script allowed is Google's sign-in library, loaded only when syncing.
3. Strict **Content-Security-Policy** allowing only our own origin plus the specific Google domains needed for sign-in and Drive.
4. Keep dependencies to the absolute minimum. Pin exact versions. Before adding any new dependency, explain why in the Decisions log.
5. Every change to crypto, the file format, or sync must come with tests, including: wrong password fails cleanly, tampered file is rejected, merges never lose an entry.
6. Nobody can reset the master password for him. The **only** second way in is the recovery questions he chose on 2026-11-28 (10 questions, any 8 right answers, capitals ignored), which he sets up himself; nothing is ever held by us or any company. Make the limits of this clear in plain words (answers that can be guessed or looked up weaken the whole vault) and make sure he prints the emergency kit.
7. Use realistic fake data in tests and demos — never his real passwords.
8. Never commit secrets (Google OAuth client secrets aren't needed for this flow; only the public client ID goes in the code).

---

## 5. Build plan (phases)

Work one phase at a time. At the end of each phase: run all tests, explain in plain words what's new, give him a short "try this" checklist, and wait for his OK before starting the next phase.

Phases 0–6 deliver every **Must Have**. Phase 7 is the **Should Haves**, Phase 8 the **Could Haves**.

- **Phase 0 — Setting up the workshop.** ✅ Done (Oct 2026): project skeleton, GitHub account, repo `dhruv-vault/password-vault` (moved from his personal account into its own organization on 2026-11-28). Work now runs in cloud sessions, so nothing needs installing on his Mac. Optional leftover: a passkey on his GitHub account.
- **Phase 1 — The lock.** Encryption core + file format + full tests. No screens yet. Explain to him in plain words what got built and that it's the most important part.
- **Phase 2 — The app on his Mac.** Unlock screen, searchable password list, add/edit/delete, copy with auto-clear, auto-lock. Saves only on this computer for now. He tries it with fake entries. (No password maker yet; it's a Could Have.)
- **Phase 3 — On his phone.** Make it installable and work offline. Publish to GitHub Pages. Walk him through opening it on his iPhone and adding it to his home screen.
- **Phase 4 — Google Drive.** Walk him click-by-click through the Google Cloud setup (create project, enable Drive API, create the OAuth client ID for the app's web address, add himself as a test user). Build sync, merging changes from two devices, and monthly backups. Test with his Mac and phone both editing.
- **Phase 5 — Safety nets.** Everyday / Important sensitivity levels and the emergency kit page. After this, every Must Have is done.
- **Phase 6 — Independent check.** Do a full security review as if you'd never seen the code (ideally in a fresh session or via a separate review agent that hasn't seen the work). Fix anything found. Strongly suggest he also have a technically-minded person he trusts look it over before moving important passwords in.
- **Phase 7 — Should Haves.** In this order: CSV import from Chrome/Safari, then Face ID / Touch ID unlock, then auto-fill on websites (the browser extension, the biggest piece; plan it with him before starting). Do a fresh security review of anything new here before he relies on it, especially the extension.
- **Phase 8 — Could Haves.** Password maker and KeePass export, if he still wants them, in his order.

### Moving in his real passwords (advise him on this at the right time)

1. Keep his existing passwords where they are (or printed and locked away) while the app is new.
2. Move in *Everyday* passwords first, after Phase 4. Until CSV import arrives in Phase 7, that means typing them in; suggest starting with the handful he uses most.
3. Move in *Important* passwords only after Phase 6 and a month or so of it working well.
4. Help him choose a strong master password: 5–6 random words he can remember, written in the emergency kit and stored somewhere safe at home. His Google password goes in the emergency kit too, since he needs Google to reach the vault on a new device.

---

## 6. Open decisions (raise with him when you reach them, with your recommendation)

- App name and colors (fun, his call).
- How long before it auto-locks (recommend: 5 min Everyday, 1 min Important).
- How many monthly backups to keep (recommend: 12).
- Categories to start with (recommend: Money, Email, Shopping, Entertainment, Work, Home, Other).

---

## Reviewer feedback
At the start of every build session, check open GitHub issues and PRs labelled `reviewer`, NEEDS_DHRUV.md and open proposals in IMPROVEMENTS.md. Mention what's waiting before starting new work.

---

## 7. Progress

_Update this after every session: date, phase, what got done, what's next._

- 2026-10-06 — Phase 0 started. Checked Mac: Node, git, Homebrew, GitHub CLI already installed. Created project skeleton (TypeScript + Vite + Vitest, exact versions); first test passes and build works. Next: GitHub account + passkey, first push.
- 2026-10-19 — Project folder moved; re-verified tests/build. GitHub account ready; code saved to private repo `dhruvc0110/password-vault`. Next: passkey on GitHub, then Phase 1.
- 2026-11-28 — Work moves to cloud sessions (no longer on his Mac). Plan re-prioritised into Must / Should / Could / Don't Want and build phases reordered; detailed step list in `docs/BUILD-PLAN.md`. Phase 0 is done apart from the optional GitHub passkey. Next: Phase 1 (the lock).
- 2026-11-28 — Phase 1 built (PR, awaiting his OK): Argon2id master key, separate Everyday/Important keys, versioned vault file with tamper-checked header, 27 tests (wrong password, tampering, swapped pieces, unsafe settings, no plaintext in the saved file). Automatic checks now run on every PR. Next: Phase 2 (the app on his Mac).
- 2026-11-28 — Phase 2 built (PR): setup screen with no-recovery warning, unlock, searchable list, add/edit/delete with confirm, copy with 30-second clipboard wipe, 5-minute auto-lock, locks on close. 49 unit tests, plus a click-through in headless Chrome. Next: Phase 3.
- 2026-11-28 — Phase 3 built (PR): installable app (manifest, icons, iPhone home-screen tags), service worker so it opens and works offline (tested offline in headless Chrome), automatic publish to GitHub Pages on every merge to main. Waiting on him: make the repo public and set Pages to "GitHub Actions" (this session isn't allowed to change repo settings), then install on iPhone and Mac. Next: Phase 4.
- 2026-11-28 — Phase 4 built (PR): Google sign-in (token kept in memory only), Drive sync on unlock, after every save, when back online and every 5 minutes. Entry-by-entry merge with deletion markers, retry if Drive changes mid-sync, refuses a different vault, monthly backups (keeps 12), "Get my vault from Google Drive" for a second device. 78 unit tests plus a two-device click-through against a fake Google. Waiting on him: Google Cloud setup to get the client ID (goes in `src/config.ts`). Next: Phase 5.
- 2026-11-28 — Phase 5 built (PR): unlocking opens Everyday only. Important entries need the master password each time, lock again after 1 minute of no use, the moment he leaves the app, or with "Lock now". Saving to Important asks for the password. Printable emergency kit, shown right after setup and from the header any time. Every Must Have is now built. Next: Phase 6 (independent security review).
- 2026-11-28 — Phase 6 (PR): an independent review agent read the whole codebase and found 9 issues (see `docs/SECURITY-REVIEW.md`). Fixed: clipboard wipe retried on tap (Safari), locked Important never replaced from Drive unchecked, browser "save password" discouraged, 3-minute hard limit on Important, CI permissions narrowed, Argon2 maximum lowered, frame blocking, privacy blank in the app switcher. Open: pin CI actions to SHAs, check the clipboard wipe in Safari by hand. 81 unit tests plus browser click-throughs. Next: his setup steps (merge PRs, repo public, Pages, Google Cloud), then try it on his devices.
- 2026-11-28 — Merged PRs #1–#8 and #5 into main; repo made public; GitHub Pages switched on; app published at https://dhruv-vault.github.io/password-vault/ (publish run succeeded; he still has to confirm it opens). Built recovery questions (10, any 8 right, capitals ignored) and "Change master password", with vault file format v2. 121 unit tests plus a browser click-through. Next: his OK on the PR, then Google Cloud setup, then install on iPhone and Mac.

- 2026-11-28 — Recovery questions, change master password and 8-character minimum published (PR #24). Look redone twice at his request; he chose the plain Apple-style direction, then the app was reworked for speed: copy straight from the list, entry page leads with the copy buttons, Important opens with the main unlock (see Decisions). PR #25 updated. 122 unit tests plus browser click-throughs (app flow, recovery). Next: his OK on the new look, then Google Cloud setup, then install on iPhone and Mac.
- 2026-11-28 — Screen sizes published (PR #26). Built Face ID / Touch ID unlock for Everyday (see Decisions): 142 unit tests, plus a browser click-through with Chrome's pretend fingerprint reader. Next: his "publish", a security review of the Face ID piece, then trying it on his iPhone and Mac, then Google Cloud setup.

- 2026-11-28 — Google Drive connected for real: own Google Cloud project "Password Vault", client ID in the app, his Gmail as the only allowed user. Added "Use the vault in Google Drive instead" for devices that already made their own vault. 171 unit tests, browser click-throughs (app, offline, Face ID, three-device sync with a fake Google). Next: his "publish", then connect Drive on the Mac first, then switch his other devices over.

- 2026-11-29 — Built his own categories and item types (Settings), and stopped Safari / Chrome offering to save the master password (boxes no longer look like password boxes; Show button removed). 182 unit tests, browser click-throughs (app, offline, Face ID, recovery, categories and types, three-device sync). Drive sync confirmed working on his Mac. Next: his "publish", then check on his iPhone that no save offer appears.
- 2026-12-01 — New items now show the password as he types it (with a Hide button); editing an existing item still starts hidden. 194 unit tests, browser click-through (app flow). Next: his "publish".
- 2026-12-01 — Saved login IDs: Settings → "Login IDs" to add, edit and remove usernames / emails he uses a lot; each shows as a pill under the username box on a new item. 208 unit tests, browser click-through (`tests/e2e/login-ids.mjs`). Next: his "publish".

- 2026-12-01 — Built Archive: put an item away without deleting it, see it under "Archived", bring it back with Unarchive. 203 unit tests, plus a browser click-through (phone and wide screen). Next: his OK on the PR.

- 2026-12-01 — Stopped the phone's pull-down-to-refresh (it reloaded the page, which locks the vault). 208 unit tests, plus a phone-sized browser click-through with real finger drags. Next: his OK on the PR, then try it on his phone.

- 2026-12-15 — Fixed Face ID / Touch ID unlock failing every time on his phone once Google Drive was connected: the tap opened Google's sign-in window before asking for Face ID, which phones refuse. Face ID is now asked first. 215 unit tests, plus a new browser click-through that plays out the iPhone rule (`tests/e2e/biometric-with-drive.mjs`; fails on the old code, passes now). Next: his "publish", then try Face ID on his phone.
- 2026-12-15 — Drive keeps syncing after a Face ID unlock (issue #149): the Google pass stays in memory across a lock until it runs out, Save taps (item, note) fetch a pass when one is missing, and the status line now says "Tap to sync with Google Drive" with "Sync now" instead of "not connected". 215 unit tests, browser click-throughs (`biometric-with-drive.mjs` with the iPhone rules, which fails on the old code; `two-device-sync.mjs`). Next: his "publish", then try Face ID on his phone.

## 8. Decisions log

_Record every decision he makes and every technical choice you make beyond Section 3, with one line of why._

- 2026-10-06 — Chose to build our own app (Road 1) with Google Drive as storage. Will use KeePass export as an escape hatch.
- 2026-10-06 — Exact version pins enforced by `.npmrc`; strict Content-Security-Policy in place from day one; crypto libraries added only in the phase that needs them (fewest dependencies).
- 2026-10-19 — Repo private for now; going public (needed for free hosting) to be decided with him at Phase 3. Commits use GitHub's private no-reply email.
- 2026-11-27 — Re-sorted all features into Must / Should / Could / Don't Want. Auto-fill moved from out of scope to Should Have (needs a browser extension, comes after all Must Haves). CSV import and Face ID are Should Have. Password maker and KeePass export dropped to Could Have (now Phase 8), so the KeePass escape hatch is no longer guaranteed early; the emergency kit and Drive backups are the safety net until then. Password health check and breach check are now Don't Want. Build phases reordered to match.
- 2026-11-27 — He chose a **public** repo, so GitHub Pages hosting is free. No secrets ever go in the code. The visibility switch happens at Phase 3, when we first publish.
- 2026-11-28 — Building now happens in cloud sessions, not on his Mac. Each step arrives as a pull request for him to approve.
- 2026-11-28 — Pinned `hash-wasm` at 4.12.0 (Nov 2024), not the newest 4.13.0. Why: 4.13.0 came out only three weeks ago after two quiet years, so we use the long-proven version for the crypto library. Revisit later.
- 2026-11-28 — Vault file format v1 is JSON. The header (format, version, Argon2 settings, salt) is plain text but tamper-checked: it is part of the associated data of every sealed piece, together with a slot label (`key:everyday`, `section:important`, …), so editing the header or swapping pieces fails. Files with Argon2 settings outside safe limits (min 19 MiB / 2 passes, max 1 GiB) are refused.
- 2026-11-28 — Default Argon2id is 64 MiB, 3 passes. Time it on his iPhone in Phase 3 and raise it if unlock is comfortably fast.
- 2026-11-28 — Added a GitHub Actions check (tests + build) on every PR and on main.
- 2026-11-28 — Used the recommended defaults without asking (CLAUDE.md §6): app name "Vault", auto-lock 5 min Everyday / 1 min Important, categories Money, Email, Shopping, Entertainment, Work, Home, Other. Master password must be at least 12 characters. All easy to change.
- 2026-11-28 — Deleted entries are kept as empty markers (no name, password or notes), so deletions can sync in Phase 4. Moving an entry between Everyday and Important gives it a new id and leaves a marker in the old section.
- 2026-11-28 — Clipboard wipe overwrites with an empty string (a web page can't read the clipboard to check). If iPhone Safari refuses while the app is in the background, it retries when the app comes back.
- 2026-11-28 — Service worker is hand-written (no plugin dependency). A small Vite build step lists every built file and versions the cache by their contents, so a new version only arrives when we publish. It never handles Google traffic or the vault. It uses `ignoreVary` so cached files are found offline.
- 2026-11-28 — Repo visibility and the Pages setting have to be changed by him in GitHub Settings: cloud sessions are blocked from changing repo settings.
- 2026-11-28 — Drive sync design: the vault file is tagged `appProperties.kind=vault`; backups are tagged `kind=backup` and named `Vault backup YYYY-MM.pwvault`. Sync state (file id, last revision, unsent-changes flags) lives in IndexedDB and holds nothing secret. Edits and syncs go through one queue (`VaultSession.exclusive`), so a sync can't overwrite an edit made while it runs.
- 2026-11-28 — If Important is locked when a sync runs: with no unsent changes here, take Drive's sealed copy as-is. With unsent changes here, keep them locally (and leave Drive's version in Drive) until Important is next unlocked, then merge.
- 2026-11-28 — Merge winner is the newest `updatedAt`. At exactly the same moment a deletion wins, then a stable tie-break, so every device agrees. Known limit: a device whose clock is badly wrong could lose an edit race. Acceptable for one person's two devices.
- 2026-11-28 — Google access token: memory only, never saved. The unlock tap also quietly asks Google for a pass (pop-ups are only allowed during a tap). If Google needs him, a "Connect Google Drive" button shows instead. To confirm on his iPhone: how this sign-in window behaves in an installed (home-screen) app.
- 2026-11-28 — The Google client ID can also come from `VITE_GOOGLE_CLIENT_ID` at build time (used for the fake-Google browser test). The real one goes straight into `src/config.ts`.
- 2026-11-28 — Important entries are hidden from the list (names too) while locked, because they're encrypted with the Important key. The list shows a "tap to unlock" bar instead.
- 2026-11-28 — The emergency kit shows the app's web address (not secret) plus blank lines. The app never fills in a password or email.
- 2026-11-28 — Security review fixes: a locked section is never adopted from Drive (state `behind` flags trigger a merge on next unlock); Drive copies must match the Argon2 settings; Argon2 maximum is 256 MiB / 10 passes; Important locks 1 minute after last use and 3 minutes after opening at most; entry password field is masked text with autocomplete off; the app refuses to run in a frame; CI uses `npm ci --ignore-scripts` and only the deploy job can publish.
- 2026-11-28 — Security review #1 (shared address): he publishes other apps on `dhruvc0110.github.io`, so he chose to move the vault into its own free GitHub organization **dhruv-vault**. Repo is now `dhruv-vault/password-vault`; web address `https://dhruv-vault.github.io/password-vault/`. Nothing else may ever be published from this organization. Claude GitHub app installed on the org.
- 2026-11-28 — He asked for a master-password recovery option: 10 questions he answers, answers case-neutral, any 8 of 10 right opens the vault, and either the master password or the answers works. Told him plainly first that answers can be guessed or looked up and that a stolen copy can be tried offline forever; recommended a printed random recovery code instead; he chose the questions. Recorded in security rule 6.
- 2026-11-28 — How "8 of 10" works without home-made crypto: a random recovery key seals both tier keys; that recovery key is sealed 45 times, once under an Argon2id key made from each possible set of 8 answers (questions labelled in the input and associated data). Same Argon2 settings as the master password, so each guess costs the same. Setting up takes 45 Argon2 runs (about 15 s on a desktop browser, maybe 30–45 s on an iPhone, with a progress line); opening with answers takes up to 45 runs. Answers are normalised (NFKC, lower case, trimmed, spaces collapsed). The questions are stored readable in the file (so they can be shown before unlocking) and tamper-checked; answers are never stored.
- 2026-11-28 — Vault file format v2: adds a random vault id and a lock counter (version + time). Sections are now tied to the vault id only, so changing the master password or questions re-seals just the keys, never the entries. The newer lock wins when syncing (later change wins if both devices changed it); same counter with different contents is refused as tampering. Format v1 files are no longer opened: none exist with real data (the app went live the same day, before he created a vault). Known limits: a device that hasn't synced still opens with the old password until it syncs, and old Drive backups keep the old lock.
- 2026-11-28 — Settings page added (header button "⚙ Settings"): change master password, set up/change recovery questions, emergency kit. Setup now goes: create vault → recovery questions (can skip) → emergency kit.

- 2026-11-28 — He asked for the master password minimum to be 8 characters instead of 12. Told him longer is much harder to crack if someone gets a copy of the locked box; his call. The screens still suggest five or six random words.
- 2026-11-28 — He said the app looked too basic. New look: "bank vault" theme (midnight steel and brass in dark mode, warm ivory and brass in light mode, follows the device setting), a combination-dial emblem drawn in CSS that spins while unlocking, letter tiles for entries, book-style headings. Fonts come from his devices only (Iowan Old Style / Charter, rounded system font), so no outside fonts. Easy to change colours later.
- 2026-11-28 — He rejected the bank-vault look and four other themed mockups as "gimmicky", and picked a plain Apple-style look (system fonts, iOS blue, grouped white lists, light/dark follows the device). He asked to design it around getting a password fast. Changes: Copy button on every row of the list; Return in the search box copies the best match's password; best name matches sorted first; entry page leads with big "Copy username" / "Copy password" buttons; tapping the dots shows the password large with numbers and symbols coloured; Show/Hide on master password boxes; a wrong master password stays in the box, selected; "‹ Back" always top-left; search misses offer "Look in Important too" and "+ Add <name>". Getting a bank password went from about 8 taps and two password entries to unlock + 3 taps.
- 2026-11-28 — Two Important-tier timing changes for that speed (security trade-off, told him plainly): (1) unlocking with the master password opens Important too (he just typed it), still on the 1-minute idle / 3-minute hard limit; (2) leaving the app no longer locks Important instantly. It locks if he's away a minute or more (checked by the clock on return, since phones pause timers), so he can paste a username and come back for the password. The app-switcher picture is still blanked, and closing the app still locks everything.
- 2026-11-28 — He asked for dated notes on each entry, which he can edit or delete. Notes are now a list inside each entry (text, created time, edited time). Deleted notes are kept as empty markers so the deletion syncs. Sync merges notes one at a time, so notes added on two devices are both kept. The old single notes box carries over as one note with a fixed id (`n-legacy`). The notes box moved off the edit form onto the entry page (newest first, Edit / Delete, delete asks first).
- 2026-11-28 — He asked for looks (themes) like his Watch Vault app's "Theme & lume" picker: cards that preview their own colours and lettering. Six looks: Plain (default, follows light/dark), Brass, Ledger, Signal, Harbour and Field. Each sets colours, accent, heading and body fonts, and corner roundness through CSS variables under `[data-theme]`. Only fonts already on his devices are used (Iowan, Didot/Baskerville, Avenir Next Condensed, SF Rounded, Gill Sans/Seravek), so nothing outside loads. The choice is saved per device in localStorage (not secret, not in the vault).
- 2026-11-28 — He'll use it on a laptop, a tablet, a foldable (open and closed), a flip phone (open and its small outside screen) and a regular phone. At 760 px wide and up, the list and the chosen password sit side by side (a selected row is highlighted, the detail scrolls on its own, and it redraws when a tablet turns or a foldable opens). Under 360 px spacing tightens. Under 300 px wide or 460 px tall (flip outside screen, phone on its side) the app goes compact: smaller text, no letter tiles, a "+" add button, stacked copy buttons, no sticky header. Each new screen starts at the top. The Lock button now shows a padlock (he missed it); it works as log out.
- 2026-11-28 — Face ID / Touch ID (Should Have #2), as he agreed: switched on in Settings after a normal unlock, per device. It uses a passkey made on the device (WebAuthn, platform authenticator, Face ID / Touch ID required) and its PRF extension, which hands back the same 32 secret bytes only after a glance or touch. Those go through HKDF (Web Crypto) to a key that seals a copy of the Everyday key, kept on that device only (never synced). Opens Everyday only; Important still needs the master password. The seal is tied to the vault id, the passkey and the lock counter, so changing the master password or recovery questions switches it off (he's told to switch it on again). Switching on asks for the master password first. Devices or browsers without PRF just keep the password. Some devices need a second glance while switching on (the button says "One more time"). Needs a fresh security review before he relies on it (CLAUDE.md Phase 7). No new dependencies.
- 2026-11-28 — He couldn't see Face ID after publishing: his phone was still running the saved copy, which only switched after the app was fully closed (phones keep it paused in memory). Now the app checks for a new version every time it comes back to the screen, and switches to it by itself, but only while the vault is locked and nothing is typed on the unlock screen, so it never interrupts him. A switch found while unlocked waits until he locks (or auto-lock).
- 2026-11-28 — He asked that changing one recovery question only needs that question's answer. He chose (decision card) to keep the answers inside the vault: the normalised answers are sealed with the Important key (associated data tied to the recovery block), so with the master password the app can rebuild the 45 seals after one question or answer changes. Older vaults without saved answers need all ten once. A rewritten question needs a new answer. He also asked that answers are never shown: answer boxes are hidden as he types (no Show button), and saved answers are never displayed.
- 2026-11-28 — He asked to store more than passwords (licence numbers, API keys, reward numbers, TSA IDs), with his own fields and supporting documents, all in one go (decision card). Items now have a kind: Login, Card or membership, Software license, API key, ID document, Secure note. "+ Add" asks for the kind first; each kind starts with its own boxes, and any item can get more ("+ Add field": a name plus Text, Hidden, Link or Date). Hidden boxes are masked with Copy; their contents are never searched. The list's Copy and the big button copy the password for a login, otherwise the first copyable box. Older entries read back as logins. Entry-level newest-wins merge now includes kind and fields.
- 2026-11-28 — Documents on items: each file (up to 10 MB, 20 per item) is locked with its own fresh AES-256-GCM key (Web Crypto); the key, file name, type and size live in the item inside the locked section, and the associated data ties the locked file to the vault id and document id. Locked files are kept on the device in IndexedDB (`att:<id>`) and in Drive as separate files named "Vault document (locked).pwdoc" (appProperties kind=attachment, att=<id>), so the vault file stays small. Sync copies new ones up, fetches missing ones for open sections, and removes deleted ones (deletion markers merge per document like notes). Opening a document unlocks it in memory and hands it to the device as a download. Known limits: monthly backups copy the vault only (documents stay as their own files in Drive); a document opened and saved on the device is outside the vault.
- 2026-11-28 — Google Cloud setup done (he asked me to do it in his Chrome). His older project with the Watch Vault sign-in clients was renamed "Watch Vault" and left alone; the password vault has its own project **Password Vault** (`password-vault-516123`): Drive API on, Google Auth Platform set to External / Testing with only his Gmail as test user, web client "Password Vault web" allowed from `https://dhruv-vault.github.io`. Its public client ID is now in `src/config.ts`. The client secret is not used by this flow and is stored nowhere. Testing mode is fine for one person (the app asks Google for a fresh pass each session; no long-lived tokens).
- 2026-11-28 — His Mac, phone and other devices each made their own vault before Drive was connected. Added "Use the vault in Google Drive instead" under the unlock box (only when Drive is set up): it asks first, downloads and checks Drive's copy, and only then removes this device's vault, its locked documents and its Face ID record. The first device he connects puts its vault in Drive; every other device uses this button.
- 2026-11-29 — He asked to make his own categories and item types in Settings. Both are kept as "defs" inside the locked Everyday section (`defs` next to `entries`; older files have none), so they're private and sync like entries: by id, newest change wins, removals kept as a marker (`mergeDefs`). Categories: add, rename (items in open sections move to the new name), remove (items keep the name). The starting seven stay. An item's category list also has "+ New category…". Item types: a name, "has website / username / password boxes", and starting boxes (name + Text / Hidden / Link / Date). They show under "+ Add" (with "+ Make your own item type" there too). Changing a type affects new items only; removing it takes it off the "+ Add" list, while items already made keep their boxes and the type's name. Custom type ids are `c-<uuid>`; a device that hasn't synced the description yet shows "Custom item".
- 2026-11-29 — His iPhone saved the master password in the Keychain (Safari offers to save anything typed in a password box). His rule: the master password is typed or opened with Face ID, and never shown. Master password and recovery answer boxes are now plain text boxes drawn as dots (`-webkit-text-security`, `SECRET` in app.ts), so Safari, Chrome and password managers don't recognise them, and autocorrect / spellcheck / capitals are off so the keyboard doesn't learn them. Where a browser can't draw dots, it falls back to a password box. The Show / Hide button on master password boxes is gone, which reverses the earlier choice. A unit test fails if a password-type box is ever added back. Not yet checked on a real iPhone.
- 2026-11-29 — He asked for the auto-lock time to be a setting, per device. Settings → "Auto-lock on this device": Everyday 1, 2, 5 (default), 10, 15, 30 min or 1 hour; Important 30 s, 1 min (default), 2 or 5 min. No "never". Saved in that device's localStorage (`vault-lock-times`, not secret, never synced); only listed values are accepted. Important's hard limit becomes 3 minutes or 3× its idle time, whichever is longer. Changes apply straight away.
- 2026-11-29 — He asked (decision card: "Yes, a fresh touch each time") for Face ID / Touch ID to open Important entries too. Told him plainly the risk is anyone else enrolled on that device. Switching Face ID on now also seals the Important key, under its own HKDF info (`important-key|v1`) and associated-data label (`|tier=important`). The Important box offers "Use Face ID / Touch ID", a new WebAuthn get each time. Unlocking the app with Face ID still opens Everyday only. Older records (Everyday only) keep working; switching off and on adds Important. Same lock-counter rule: a new master password or questions switch it off. Cause of his laptop failure that night: the passkey had been deleted from his password manager when he cleaned out dhruv-vault.github.io entries on my advice; told him to keep any passkey called "Vault".
- 2026-11-29 — He asked for: a star like the other icons, the category on every row (a bank showed no "Money"), and pills to group by type and sort A–Z. The Important star is now a thin line icon (`star` in dom.ts, gold). Each row's second line is "username (or item type) · category". Pills above the list: **A–Z**, **By type**, **By category**. Groups are A–Z with headings and counts, items A–Z inside. While searching, best matches stay first so Return still copies the right one. The choice is saved per device (`vault-list-order` in localStorage).
- 2026-12-01 — He asked to "Archive" an item and see archived items. An item now has an optional `archivedAt` time inside the locked section (no file format change; older copies just have none). Archived items are left out of the main list, search and Return-to-copy; a "Archived (N) ›" row under the list opens an Archived page (same search and order pills, back to "All items"). A search with no results offers "Look in Archived (N)" when an archived item matches. The item page shows "Archived on <date>" with Unarchive, and Archive / Unarchive next to Edit and Delete. Archiving or unarchiving is a normal change to the item (its time moves on), so the newest change wins across devices. Editing keeps it archived. Archived Important items still need Important open.
- 2026-12-01 — He asked to see the password while creating an item, to check his typing. On a new item the password box starts visible with a "Hide" button; opening an existing item to edit still starts as dots with "Show". The box stays a plain text box (no browser save offer).
- 2026-12-01 — He was locked out by scrolling up on his phone: the browser's pull-down-to-refresh reloaded the page, and a reload always locks. Fix: `overscroll-behavior-y: none` on the page (Chrome / Android, newer Safari), plus a small touch guard (`ui/no-pull-refresh.ts`) for iPhone Safari that holds back a downward drag only when the page is already at the top and nothing inside can scroll up. A reload still locks; keeping the vault open across a reload would mean storing the key somewhere outside memory, so that wasn't done.
- 2026-12-01 — He asked for commonly used login IDs in Settings, shown as pills on new items. Stored as a third kind of "def" (`type: 'login'`, ids `lid-<uuid>`, up to 254 characters) inside the locked Everyday section, so they're private and sync with the same newest-wins / removal-marker merge as categories and item types. Duplicates (capitals ignored) are refused. Pills show on new items only (not when editing an existing one), A–Z; a tap fills the username box and highlights that pill. Editing or removing a saved ID never changes items that already use it. An older app version simply ignores them and can't remove them.
- 2026-12-15 — Face ID / Touch ID unlock on his phone failed every time ("didn't finish") once Drive was connected. Cause: the unlock tap first opened Google's sign-in window (and read storage), and phones only allow Face ID as the first thing a tap does. Now Face ID is asked for first; Google's window opens afterwards only if the browser still counts it as the tap (`navigator.userActivation.isActive`), otherwise the "Connect Google Drive" button shows for one more tap. Browsers that can't say get no window, so an iPhone never shows a blocked-window warning.
- 2026-12-15 — After a Face ID unlock nothing synced until he tapped Connect (issue #149), because Google's window can't open after Face ID on a phone. Changes: (1) locking no longer forgets the Google Drive pass; it stays in memory only (never saved) until it expires (about an hour), so a Face ID unlock in the same visit syncs by itself. Locked, nothing syncs. (2) Saving an item or a note fetches a pass during that tap if one is missing, so phone changes reach Drive. (3) When Drive was connected before, the status says "Tap to sync with Google Drive." with "Sync now". Not done: catching any tap anywhere (a Google window over Copy could stop the copy on iPhone), and saving a Google pass on the device (his call; today it's memory-only).
