# MEMORY — decisions (append-only)

- 2026-10-06 — Pinned exact versions via `.npmrc save-exact=true`. Why: CLAUDE.md security rule 4. Rejected: caret ranges.
- 2026-10-06 — Kept Node 25 already on the Mac rather than installing an LTS. Why: works with Vite 8/Vitest 5, avoids touching his system. Revisit only if a tool complains.
- 2026-10-06 — Strict Content-Security-Policy in index.html from day one (self only). Google domains get added in Phase 4.
- 2026-10-06 — Delay installing hash-wasm / kdbxweb until the phase that uses them. Why: minimum dependencies at every step.
