# MEMORY — decisions (append-only)

- 2026-10-06 — Pinned exact versions via `.npmrc save-exact=true`. Why: CLAUDE.md security rule 4. Rejected: caret ranges.
- 2026-10-06 — Kept Node 25 already on the Mac rather than installing an LTS. Why: works with Vite 8/Vitest 5, avoids touching his system. Revisit only if a tool complains.
- 2026-10-06 — Strict Content-Security-Policy in index.html from day one (self only). Google domains get added in Phase 4.
- 2026-10-06 — Delay installing hash-wasm / kdbxweb until the phase that uses them. Why: minimum dependencies at every step.
- 2026-10-19 — Repo created **private** for now. Why: safest default; Pages decision (needs public on free plan) deferred to Phase 3 with his OK. Rejected: public from day one without asking.
- 2026-10-19 — Commits use GitHub noreply email. Why: keeps his personal email out of public history if the repo goes public.
- 2026-11-27 — Features re-sorted into Must / Should / Could / Don't Want; phases reordered. Why: his priorities. Password maker + KeePass export moved to Phase 8; health and breach checks dropped.
- 2026-11-27 — Repo will go public at Phase 3. Why: his choice, and it makes GitHub Pages free.
- 2026-11-28 — Development moved from his Mac to cloud sessions. Why: no setup on his machine, and every change is reviewable as a PR.
- 2026-11-28 — hash-wasm pinned 4.12.0, not 4.13.0. Why: 4.13.0 is three weeks old after two quiet years; a proven version is safer for crypto.
- 2026-11-28 — Header bound as associated data with per-slot labels. Why: catches header edits and swapped pieces with no extra crypto.
