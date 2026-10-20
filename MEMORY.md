# MEMORY — decisions (append-only)

- 2026-10-06 — Pinned exact versions via `.npmrc save-exact=true`. Why: CLAUDE.md security rule 4. Rejected: caret ranges.
- 2026-10-06 — Kept Node 25 already on the Mac rather than installing an LTS. Why: works with Vite 8/Vitest 5, avoids touching his system. Revisit only if a tool complains.
- 2026-10-06 — Strict Content-Security-Policy in index.html from day one (self only). Google domains get added in Phase 4.
- 2026-10-06 — Delay installing hash-wasm / kdbxweb until the phase that uses them. Why: minimum dependencies at every step.
- 2026-10-19 — Repo created **private** for now. Why: safest default; Pages decision (needs public on free plan) deferred to Phase 3 with his OK. Rejected: public from day one without asking.
- 2026-10-19 — Commits use GitHub noreply email. Why: keeps his personal email out of public history if the repo goes public.
