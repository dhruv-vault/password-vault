# Security review — Phase 6 (2026-11-28)

An independent reviewer, a fresh agent that hadn't seen the work, read the whole codebase against CLAUDE.md's design and security rules. Everything below comes from that review. Each finding is followed by what was done about it.

## Findings and fixes

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | High | Every GitHub Pages project under `dhruvc0110.github.io` counts as the same website to a browser. Any other project published there could read the unlocked vault page or its storage. | **Fixed (2026-11-28).** Repo moved into its own organization `dhruv-vault`, so the vault lives at `dhruv-vault.github.io` and shares its address with nothing. Rule: never publish anything else from that organization. |
| 2 | Medium-high | Safari only lets a page write to the clipboard during a tap, so the timed 30-second wipe can fail. | **Fixed:** an owed wipe is retried on the next tap or key press, and again on Lock. **Still to check by hand in Safari** on his Mac and iPhone. |
| 3 | Medium | Sync replaced a locked Important section with Drive's copy without being able to check it. A damaged or rolled-back Drive copy could have wiped out Important entries. | **Fixed:** a locked section is never replaced. Both copies are kept and merged entry by entry on the next unlock. Drive copies with different Argon2 settings are refused. Tests added for a junk section, a rolled-back revision and changed settings. |
| 4 | Medium | The browser's own password manager (iCloud Keychain, Google) could offer to save the master password or entries. | **Fixed as far as a web page can:** fields are marked "don't save", the entry form is no longer a login-style form, and the entry password is a masked text field. **Tell him:** never tap "Save password" in the browser for this app. |
| 5 | Low-medium | While he kept tapping around, Important stayed open indefinitely. | **Fixed:** Important also locks 3 minutes after it was opened, however busy he is. |
| 6 | Low-medium | The build job had publish permissions, and package install scripts ran in CI. | **Fixed:** only the publish job has publish permission, `npm ci --ignore-scripts` is used, and Dependabot is added. *Follow-up:* pin actions to commit SHAs. |
| 7 | Low | A tampered Drive file with huge Argon2 settings could freeze a new phone. | **Fixed:** maximum lowered to 256 MiB and 10 passes. |
| 8 | Low | The page could be shown inside another website's frame. | **Fixed:** the app refuses to run inside a frame. |
| 9 | Low | A device with a wrong clock can lose an edit race. The entry is kept, but the edit is lost. | Known limit, accepted for now (two devices, one person). Could later keep a "conflict copy". |

## Smaller points fixed
- The password field's value is no longer written into the page markup.
- The screen is blanked when the app goes to the background, so the iPhone app switcher shows nothing.
- Drive's "too many requests" (403 rate limit) is no longer treated as "signed out".
- The service worker fetches fresh files with `cache: 'reload'` when a new version installs.
- A damaged Drive copy gets a plain message, and the vault on the device is left alone.

## Accepted as-is
- Google's sign-in script runs in the page. CLAUDE.md allows it, and it only loads once Drive is set up.
- The Drive token isn't revoked on lock, only forgotten. It is short-lived and limited to the app's own files.
- JavaScript can't guarantee that strings are wiped from memory. That's a platform limit.

## What the reviewer checked and found sound
- The crypto design: Argon2id settings and limits, a non-extractable master key, non-extractable tier keys, a fresh IV for every seal, and AAD binding that ties every sealed piece to the header and its slot.
- Strict file parsing.
- No `innerHTML` or `eval`, and only http(s) website links.
- The CSP has no `unsafe-inline`.
- Nothing is logged, and no plaintext goes to storage or Drive.
- Locking clears keys and entries, and the timestamp-based auto-lock works.
- Sync runs through one queue and re-checks the revision before uploading. Deletion markers prevent deleted entries coming back.
- Monthly backups are pruned correctly.
- Dependencies are pinned exactly, with one runtime dependency.

## Recommended before moving Important passwords in
Ask a technically-minded person he trusts to look over the app (CLAUDE.md §5, Phase 6).
