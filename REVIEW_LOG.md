# Review log — Vault

_Written by the reviewer after every run. Newest run at the top._

Last reviewed commit: 5fcda58 (Phase 6: independent security review and fixes)
Last reviewed branch: phase-6/security-review (PR #8, top of the builder's stack)

## Signals

### Rejected
_(none yet)_

### Missed
_(none yet)_

### Overruled
_(none yet)_

### Noise
_(none yet)_

### Drift
- 2026-11-28: Google Drive sync ("Get my vault from Google Drive", sync status line) and the Important-entries unlock bar/dialog exist in code but no journey covers them. Drive can't be walked until it's switched on (no client ID in the build). Journey 06 step 3 covers Important only lightly. Watch: if this still holds after Phase 4 setup, propose a sync journey.

### Told directly
_(none yet)_

## Runs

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

