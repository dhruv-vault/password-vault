# Vault — Build Plan

Based on PWD.md (updated 2026-11-27). Each numbered step is about one pull request (PR). After each phase you get a short "try this" list, and the next phase starts only after you say OK.

🖐 = needs your own hands. Everything else is done in cloud sessions, so nothing needs installing on your Mac.

---

## Decisions to make before we start

1. ✅ **Decided: public.** ~~Who can see the code (public or private)?~~ GitHub only hosts the web page for free from a *public* repo. A private repo needs GitHub Pro (about $4 a month) to host it.
   - **Recommended: public.** No passwords or secrets ever go in the code, and well-known password apps (Bitwarden, KeePassXC) publish their code openly. Your vault only lives in your browser and your Drive.
   - Or: private, plus GitHub Pro.
2. ✅ **Repo:** `dhruv-vault/password-vault`, in its own GitHub organization so no other app shares its address. Your web address will be `dhruv-vault.github.io/password-vault`.
3. **App name and colors.** Recommended: just "Vault", in a calm dark theme. Easy to change later.
4. **Auto-lock times.** Recommended: 5 minutes for Everyday, 1 minute for Important.
5. **Starting categories.** Recommended: Money, Email, Shopping, Entertainment, Work, Home, Other.
6. **Monthly backups to keep.** Recommended: 12.

The rest can wait until we reach them.

---

## Phase 0 — Set up the workshop ✅ Done

Done in October: project skeleton and the repo (now `dhruv-vault/password-vault`). It stays private until Phase 3, when it goes public so it can be hosted. Optional: add a passkey to your GitHub account for extra protection.

## Phase 1 — The lock (the most important part) ✅ Built, waiting for your OK

- **1.1 Encryption core.** Turning your master password into a key, and locking and unlocking data with it.
- **1.2 Vault file format.** The locked box itself: a small label on the outside, everything else sealed.
- **1.3 Two keys.** Separate keys for Everyday and Important entries.
  *Try it:* nothing to click yet. You'll get a plain summary of what the tests prove (wrong password fails, a tampered file is rejected).

## Phase 2 — The app (on your Mac, in the browser) ✅ Built

- **2.1 Create vault and unlock screen**, including the plain "there is no password recovery" warning.
- **2.2 Password list with search.**
- **2.3 Add, edit and delete** (with "Are you sure?").
- **2.4 Copy buttons** that clear the clipboard after 30 seconds.
- **2.5 Auto-lock** after no use, and when closed.
  *Try it:* a preview link where you add fake entries, search, copy, and watch it lock itself.

## Phase 3 — On your phone ✅ Built (needs your clicks to publish)

- **3.1 Publish the app** to its web address, updating itself each time a change is approved.
- **3.2 Works offline and installs** like an app.
- **3.3 🖐 Install it.** Open the address on your iPhone in Safari → Share → **Add to Home Screen**. On your Mac, add it to the Dock from Safari or Chrome.
  *Try it:* turn on airplane mode and open it.

## Phase 4 — Google Drive ✅ Built (needs your Google setup)

- **4.1 🖐 Google Cloud setup** (about 15 minutes, I'll guide every click): create a project, turn on Drive, create the app's sign-in ID, add yourself as a tester.
- **4.2 Sign in to Google and save the locked box to Drive.**
- **4.3 Sync** on unlock and after every save, catching up after being offline.
- **4.4 Merging changes from two devices** without losing anything.
- **4.5 Monthly backups** in Drive.
  *Try it:* 🖐 edit on your Mac and your phone at the same time, then check both have everything. You can start moving in Everyday passwords after this phase.

## Phase 5 — Safety nets ✅ Built

- **5.1 Everyday and Important levels.** Important entries ask for the master password every time.
- **5.2 Printable emergency kit.**
  *Try it:* 🖐 print the kit, write it out by hand, and store it somewhere safe. **Every Must Have is now done.**

## Phase 6 — Independent check ✅ Done (one decision for you)

- **6.1 Full security review** by a fresh session that hasn't seen the code, plus fixes.
- **6.2 🖐 (Recommended)** Ask a technical person you trust to look it over.
  Important passwords go in only after this and about a month of smooth use.

## Phase 7 — Should Haves

- **7.1 Import from Chrome, Safari, or another password manager (CSV).**
- **7.2 Face ID / Touch ID unlock** for Everyday entries.
- **7.3 Auto-fill on websites.** This is a separate browser add-on and the biggest single piece. On iPhone it may need to ship as an App Store app. We'll plan it together before starting, and it gets its own security review.

## Phase 8 — Could Haves (if you still want them)

- **8.1 Password maker** (random, plus easy-to-type words).
- **8.2 Export to KeePass.**

---

**Rough size:** about 23 PRs to go. Phases 1–6 (the rest of the Must Haves) come to about 17 of them.
