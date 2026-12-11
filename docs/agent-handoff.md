# Agent handoff

This is the shared baton for work that is continuing in another agent, model, or
session. The active task's agent updates it before handing off; the next agent
verifies it against the worktree and user request.

Use `idle` when no work is being handed off, `active` when another agent must
continue unfinished work, and `complete` when the task is finished.

**Status:** complete

## Task and acceptance criteria

- Task: FEAT-005 — use a manually matched episode as a reference for sibling files.
- Criteria: After manual confirmation, scan that anime's assigned folder using the parsed reference title; keep using manual references during later scans without guessing when parsing fails.

## Backlog items

- FEAT-005 complete
- FEAT-004 complete
- FEAT-003 is also complete; its uncommitted preference-persistence change was preserved.

## Coordinator and parallel workers

- Coordinator: Azalea
- Workers and owned paths: None
- Worktree/branch: dev-alter-1
- Integration status: Complete.

## Progress

- Completed: `runScan` derives title aliases from existing, parseable manual episode paths and only adds them to that anime's candidate when the reference is inside its assigned folder and current scan roots. Confirming a manual match now scans only its assigned folder; future scans reuse the stored manual reference.

## Changed files for this task

- apps/biyori/drizzle/0002_special_zombie.sql
- apps/biyori/drizzle/meta/0002_snapshot.json
- apps/biyori/drizzle/meta/_journal.json
- apps/biyori/package.json (version 1.3.1)
- apps/biyori/src/lib/manual-episode.ts
- apps/biyori/src/lib/manual-episode.test.ts
- apps/biyori/src/main/db/schema.ts
- apps/biyori/src/main/router/app.ts
- apps/biyori/src/main/router/desktop.ts
- apps/biyori/src/main/track/library.ts
- apps/biyori/src/main/track/match.ts
- apps/biyori/src/main/track/match.test.ts
- apps/biyori/src/renderer/src/components/anime-list-view.tsx
- apps/biyori/src/renderer/src/components/app/anime-info/item-commands.tsx
- apps/biyori/src/renderer/src/desktop-rpc.ts
- apps/biyori/src/renderer/src/lib/library-folder.ts
- apps/docs/content/docs/library.mdx
- packages/translations/locales/en.yml
- packages/translations/src/i18next.d.ts
- docs/work-backlog.md
- docs/agent-handoff.md

## Decisions and constraints

- Manual matches are marked in the database so automatic upserts and stale-scan cleanup do not overwrite or remove them; missing manual files are cleaned up.
- Validation requires an existing video file inside the anime's assigned folder, and that folder must be under a configured library root.
- The native picker only chooses the file; a separate confirmation action submits the anime and episode mapping.
- The FEAT-003 On disk filter persistence changes remain in the worktree and were not reverted.
- The AppImage was rebuilt after this UI adjustment and again after automatic sibling matching.
- Release version was set to 1.3.1 and the Linux AppImage was rebuilt for the release.
- Keep reference aliases transient and scoped to the anime candidate/folder; the manual match row remains the persistent source. The selected file's manual episode index must not be overwritten by automatic matching.
- If Hana cannot parse the reference title or sibling episode numbers, files remain unmatched rather than guessed.
- No commit was requested.

## Validation

- `bun test apps/biyori/src/lib/manual-episode.test.ts apps/biyori/src/lib/schemas/app-settings.test.ts apps/biyori/src/lib/library-folders.test.ts apps/biyori/src/renderer/src/lib/anime-list-filter.test.ts apps/biyori/src/renderer/src/lib/season-order.table.test.ts packages/translations/src/locales.test.ts` -> 41 pass, 0 fail.
- Scoped `bun biome check -- ...` -> 13 files checked, clean.
- `bun run --cwd apps/biyori build:linux` -> passed; produced `apps/biyori/dist/Biyori-1.2.0-linux-x64.AppImage` (125 MB), verified as an ELF binary. Its typecheck first exposed an incorrect SQLite type annotation in the new test; this was corrected before the successful build.
- `bun test apps/biyori/src/lib/manual-episode.test.ts` -> 4 pass, 0 fail after the type correction.
- `bun biome check -- apps/biyori/src/lib/manual-episode.test.ts` -> clean.
- `bun biome check` -> passed; reports existing diagnostics in untouched `apps/biyori/src/lib/library-summary.test.ts` and `apps/biyori/src/renderer/src/components/app/shared/data-table.tsx`.
- `git diff --check` -> clean.
- The build emitted existing Rollup, Hana Rust, and electron-builder warnings.
- `bun run --cwd apps/biyori build:linux` -> passed after the Match episodes menu change; regenerated `apps/biyori/dist/Biyori-1.2.0-linux-x64.AppImage` (125 MB), verified as an ELF binary.

## Current validation

- `bun test apps/biyori/src/main/track/match.test.ts apps/biyori/src/main/track/match-core.test.ts apps/biyori/src/main/track/parse.test.ts apps/biyori/src/lib/manual-episode.test.ts packages/translations/src/locales.test.ts` -> 16 pass, 0 fail.
- Scoped `bun biome check --write -- ...` and `bun biome check -- ...` on `library.ts`, `match.ts`, and `match.test.ts` -> clean.
- `bun biome check` -> passed; existing diagnostics remain in untouched `apps/biyori/src/lib/library-summary.test.ts` and `apps/biyori/src/renderer/src/components/app/shared/data-table.tsx`.
- `git diff --check` -> clean.
- `bun run --cwd apps/biyori build:linux` -> passed at the user's request after FEAT-005; regenerated `apps/biyori/dist/Biyori-1.2.0-linux-x64.AppImage` (125 MB), verified as an ELF binary. Existing dependency, Hana, and electron-builder warnings remained.
- `bun run --cwd apps/biyori build:linux` -> passed for v1.3.1; generated `apps/biyori/dist/Biyori-1.3.1-linux-x64.AppImage`.
- Release tests: 50 pass, 0 fail across the focused 9-file test command.

## Blockers

- None.

## Git and worktree state

- Branch: dev-alter-1.
- Release commit: `5befd57` (`feat(library): auto-match episodes from manual references`).
- Pushed to `origin/dev-alter-1`; annotated tag `v1.3.1` points to this commit.
- Linux artifact: `apps/biyori/dist/Biyori-1.3.1-linux-x64.AppImage` (125 MB).
- Worktree was clean after pushing the release.

## Next actions

- None.
