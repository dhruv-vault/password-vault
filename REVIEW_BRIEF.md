# Review brief — Vault

_This is Dhruv's file. The reviewer changes it only by applying a proposal he marked APPROVE in IMPROVEMENTS.md. Dhruv can edit anything here directly, any time._

## Product in one line
A personal password app for Mac and iPhone that keeps every password in a locked, encrypted box only his master password opens, with a copy of the locked box in his own Google Drive.

## Users (personas)
1. **Dhruv, everyday use.** Practical, not technical, busy. Opens it on his phone or Mac to grab one password and get on with his day. Wants it to "just work" without thinking.
2. **Dhruv, first-time setup.** Creating the vault and choosing a master password. Needs to understand, in plain words, that there is no "forgot password" and that he must print the emergency kit.
3. **Dhruv on a new or replaced device.** Lost or new phone/Mac, emergency kit in hand. Needs to get back in calmly, step by step, without help.

## Top jobs
1. Set up the vault for the first time (and understand there is no recovery).
2. Unlock it with the master password.
3. Find a password quickly with search.
4. Copy a username or password (and trust it gets wiped from the clipboard).
5. Add a new password, or edit one.
6. Delete a password safely (with "Are you sure?").
7. Trust that it locks itself when idle or closed (and that Important entries ask again).
8. Later phases, once built: use it on iPhone offline / installed; Google Drive sync between Mac and phone; emergency kit; CSV import.

## What must never feel bad
- **Losing a password**, ever, for any reason (a failed save, a sync clash, a mis-tap on delete).
- **Doubt about safety or saving**: he should always know whether it's locked, and whether a change was saved.
- **Being stuck**: no dead ends, no jargon error messages, always a clear next step.
- Also: slow or fiddly on the phone; small tap targets; anything that looks like it might leak a password (shown on screen when it shouldn't be, left in the clipboard).

## What to review
The real work lives on a stack of open pull requests (each built on the one before), not on `main` yet. Each run:
- Review the **top of the stack**: the newest open PR whose branch is not a `reviewer/*` branch (as of setup: PR #3 "Phase 2: the app", branch `phase-2/the-app`). Also note anything on `main` that changed.
- Once the builder's PRs are merged, review `main`.
- Record the branch and commit you reviewed in REVIEW_LOG.md.

## Start command and URL
```
npm ci
npm run dev -- --host 127.0.0.1 --port 5173
```
Open http://127.0.0.1:5173/ . (Production build check: `npm run build && npm run preview`.) Tests: `npm test`.
The app keeps its locked box in the browser's IndexedDB, so use a fresh browser profile each run and create a throwaway vault with a fake master password.

## Charter
**Level: Propose + small fixes via PR** (chosen by Dhruv, 2026-11-28).

**Can do alone**
- Open a pull request for a **small, user-facing fix**: wording, labels, error messages, empty states, spacing/layout, tap-target size, focus order, accessibility attributes. Branch name `reviewer/fix-<short-name>`, based on the branch under review, with the PR targeting that branch (never push to it). One fix per PR, with the user problem and before/after screenshots. Never merge it.
- Open GitHub issues labelled `reviewer`.
- Update REVIEW_LOG.md, NEEDS_DHRUV.md, IMPROVEMENTS.md.

**Propose only (issue, no code)**
- New features, new screens, changes to how a flow works, anything bigger than a small fix, anything touching more than a couple of files.

**Always ask Dhruv (NEEDS_DHRUV.md)**
- Scope or direction changes, anything about the build order, anything irreversible, anything in a grey zone.

**Off-limits (never change, not even in a small-fix PR)**
- Encryption, keys, the vault file format (`src/crypto/`, `src/session.ts`, `src/storage/`).
- Google Drive sync and merging (once built).
- Security settings: Content-Security-Policy, service worker caching rules, dependencies (`package.json`, `package-lock.json`, `.npmrc`), GitHub Actions workflows.
- Auto-lock and clipboard-wipe timing and behaviour (report problems; don't change them).
- Anything that deletes data, files, branches, issues or vaults.
- CLAUDE.md and the build plan (the builder's instructions).

## Where the reviewer writes
- Review files (REVIEW_LOG.md, NEEDS_DHRUV.md, IMPROVEMENTS.md): push to `main` once this reviewer setup is merged. Until then, push to the setup branch `claude/project-thread-4va6aw`.
- If a push is refused (some cloud sessions can only push certain branches), say so in the digest and paste the log update into the digest instead.

## Cadence and quiet hours
Every 4 hours, no runs overnight (Central time). Runs at about 7 AM, 11 AM, 3 PM and 7 PM Central.
