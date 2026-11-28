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

### Features (must-have)

1. **Unlock / lock** with a master password. Locks itself after a few minutes of no use, and when closed.
2. **Password list** with a search box. Each entry has: name, website, username, password, notes, category, and sensitivity level.
3. **Add / edit / delete** entries. Deleting asks "Are you sure?"
4. **Password maker** with two styles: strong random (for things you copy-paste) and easy-to-type words like `Barn-Pickup-Maple-42` (for typing on a TV or phone).
5. **Copy button** for username and password. The copied password is wiped from the clipboard after 30 seconds.
6. **Two sensitivity levels:**
   - *Everyday* (streaming, shopping, forums): normal lock.
   - *Important* (bank, email, Google account, anything with money): needs the master password every time it's opened, and re-locks quickly.
7. **Google Drive sync**: on unlock and after every save, the app quietly syncs the locked box with his Drive. Works offline and catches up later. If two devices changed things, merge them entry by entry without losing anything.
8. **Backups**: Google Drive keeps a copy, and the app also saves a dated monthly backup copy in Drive.
9. **Emergency kit**: a printable page with instructions for getting back in on a new device, and blank lines for him to write his master password and Google password by hand. Nothing filled in by the app.
10. **Import** passwords exported from Chrome, Safari or another password manager (CSV file), so he doesn't retype everything.
11. **Export / escape hatch**: export to a KeePass (`.kdbx`) file, so his passwords can always be opened by free, well-known apps (KeePassXC, Strongbox) if this app ever breaks.

### Features (nice-to-have, later)

- Unlock *Everyday* entries with Face ID / Touch ID (WebAuthn PRF), master password still required for *Important*.
- **Password health check**: flags reused, weak, and old passwords.
- **Breach check** using Have I Been Pwned's k-anonymity range API (only a 5-character hash prefix ever leaves the device). Off by default; explain and ask before enabling.

### Out of scope

- Auto-filling passwords into other websites (would need a browser extension — not now).
- Sharing passwords with other people.
- Storing 2-factor codes in the same vault (explain why if he asks: it puts both keys on one ring).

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
- **KeePass export:** `kdbxweb` (pinned).
- **Hosting:** GitHub Pages, deployed automatically from the repo. HTTPS is required.
- **Offline:** Service worker caches the app so it opens with no internet and only updates when we deploy a new version.

---

## 4. Security rules (non-negotiable)

1. Never log, print, store, or send a plaintext password, master password, key, or decrypted vault — not in console logs, error messages, analytics, test fixtures committed to git, or URLs.
2. No analytics, trackers, ads, fonts, or scripts from outside. All dependencies are bundled. The **only** outside script allowed is Google's sign-in library, loaded only when syncing.
3. Strict **Content-Security-Policy** allowing only our own origin plus the specific Google domains needed for sign-in and Drive.
4. Keep dependencies to the absolute minimum. Pin exact versions. Before adding any new dependency, explain why in the Decisions log.
5. Every change to crypto, the file format, or sync must come with tests, including: wrong password fails cleanly, tampered file is rejected, merges never lose an entry.
6. There is **no password recovery** by design. Make this clear to him in plain words during setup, and make sure he prints the emergency kit.
7. Use realistic fake data in tests and demos — never his real passwords.
8. Never commit secrets (Google OAuth client secrets aren't needed for this flow; only the public client ID goes in the code).

---

## 5. Build plan (phases)

Work one phase at a time. At the end of each phase: run all tests, explain in plain words what's new, give him a short "try this" checklist, and wait for his OK before starting the next phase.

- **Phase 0 — Setting up the workshop.** Check what's installed on his Mac and install what's needed yourself (Node, git, etc.), explaining each in one sentence. Create the project. Walk him, step by step, through making a free GitHub account (the place his app will be stored and hosted). Help him protect it with a passkey.
- **Phase 1 — The lock.** Encryption core + file format + full tests. No screens yet. Explain to him in plain words what got built and that it's the most important part.
- **Phase 2 — The app on his Mac.** Unlock screen, password list, search, add/edit/delete, password maker, copy with auto-clear, auto-lock. Saves only on this computer for now. He tries it with fake entries.
- **Phase 3 — On his phone.** Make it installable and work offline. Publish to GitHub Pages. Walk him through opening it on his iPhone and adding it to his home screen.
- **Phase 4 — Google Drive.** Walk him click-by-click through the Google Cloud setup (create project, enable Drive API, create the OAuth client ID for the app's web address, add himself as a test user). Build sync, conflict merging, and monthly backups. Test with his Mac and phone both editing.
- **Phase 5 — Safety nets.** Sensitivity levels, emergency kit page, CSV import, KeePass export.
- **Phase 6 — Independent check.** Do a full security review as if you'd never seen the code (ideally in a fresh session or via a separate review agent that hasn't seen the work). Fix anything found. Strongly suggest he also have a technically-minded person he trusts look it over before moving important passwords in.
- **Phase 7 — Nice-to-haves.** Face ID unlock, health check, breach check — his pick, in his order.

### Moving in his real passwords (advise him on this at the right time)

1. Keep his existing passwords where they are (or printed and locked away) while the app is new.
2. Move in *Everyday* passwords first, after Phase 4.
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

## 8. Decisions log

_Record every decision he makes and every technical choice you make beyond Section 3, with one line of why._

- 2026-10-06 — Chose to build our own app (Road 1) with Google Drive as storage. Will use KeePass export as an escape hatch.
- 2026-10-06 — Exact version pins enforced by `.npmrc`; strict Content-Security-Policy in place from day one; crypto libraries added only in the phase that needs them (fewest dependencies).
- 2026-10-19 — Repo private for now; going public (needed for free hosting) to be decided with him at Phase 3. Commits use GitHub's private no-reply email.
