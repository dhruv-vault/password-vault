# HANDOFF — Password Vault

**Last updated:** 2026-11-28
**Phase:** 0–6 built as stacked PRs #1 → #2 → #3 → #4 → #6 → #7 → #8, waiting for him to merge in order. (#5 is a separate reviewer-bot PR from another thread.)

## Waiting on owner
1. Merge the PRs in order.
2. GitHub Settings → make the repo Public; Settings → Pages → Source: GitHub Actions. Cloud sessions can't change repo settings.
3. Google Cloud setup (authorised JavaScript origin `https://dhruv-vault.github.io`) → OAuth client ID → put it in `src/config.ts` (one small PR).
4. Install on iPhone and Mac. Time the unlock (Argon2 is 64 MiB, 3 passes). Check the clipboard wipe and the Google sign-in pop-up inside the installed app.

## Notes
- Repo moved to `dhruv-vault/password-vault` (own organization, so no other app shares its web address). Sessions must attach `dhruv-vault/password-vault`.
- Browser click-throughs live in `tests/e2e/` (see the README there).
- Changing the master password isn't built yet.
