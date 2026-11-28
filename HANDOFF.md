# HANDOFF — Password Vault

**Last updated:** 2026-11-28
**Phase:** building Phases 2–6 as stacked PRs (each PR is based on the one before)

## State
- Work now runs in cloud sessions; each step is a pull request he approves. Nothing runs on his Mac.
- Plan re-prioritised (Must / Should / Could / Don't Want); see CLAUDE.md §2 and §5, and the step list in `docs/BUILD-PLAN.md`.
- Repo is private; he has chosen to make it public at Phase 3 for free GitHub Pages hosting.

## Waiting on owner
- Optional: passkey on GitHub. Not blocking.

## Phase 1 notes
- Crypto lives in `src/crypto/` (`vault-file.ts` is the entry point: createVault / unlock / readSection / writeSection / serializeVault / parseVault).
- Phase 2 must add `'wasm-unsafe-eval'` to `script-src` in the CSP (index.html), because Argon2 runs as WebAssembly. Nothing in the UI imports the crypto yet.
- Changing the master password (re-wrapping the tier keys) isn't built yet. Add it when there's a screen for it.

## How to resume
1. Once he OKs Phase 1, start Phase 2 step 2.1 from `docs/BUILD-PLAN.md`.
