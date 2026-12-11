# Agent handoff

This is the shared baton for work that is continuing in another agent, model, or
session. The active task's agent updates it before handing off; the next agent
verifies it against the worktree and user request.

Use `idle` when no work is being handed off, `active` when another agent must
continue unfinished work, and `complete` when the task is finished.

**Status:** complete

## Task and acceptance criteria

- Task: FEAT-002 and BUG-004 — sort Season newest-first and rebuild anime folder assignments from a full library scan.
- Criteria: Season choice sorts descending chronologically; a successful full scan replaces stale folder assignments with current matches; the same full scan is available from Services and the toolbar button beside Synchronize.

## Backlog items

- FEAT-002
- BUG-004

## Coordinator and parallel workers

- Coordinator: Azalea
- Workers and owned paths: None
- Worktree/branch: dev-alter-1
- Integration status: Complete.

## Progress

- Completed: Changed Season's toolbar sort direction to newest-first and migrates a previously stored ascending Season selection. Full library scans now rebuild all anime folder assignments transactionally after scan success; unmatched anime are left with an empty folder, and old indexed episode paths are removed when an assignment changes. Added a Services menu action and a folder-search toolbar icon before Synchronize. Updated library documentation, bumped the app version to 1.2.0, and built the Linux x64 AppImage.
- Release actions: The user requested a commit, push to `dev-alter-1`, and a `v1.2.0` release tag; this handoff is included with those changes.

## Changed files for this task

- apps/biyori/src/lib/library-folders.ts
- apps/biyori/src/lib/library-folders.test.ts
- apps/biyori/src/main/track/library.ts
- apps/biyori/src/renderer/src/components/anime-list-view.tsx
- apps/biyori/src/renderer/src/components/app/shell/top-menu-bar.tsx
- apps/biyori/src/renderer/src/components/app/shell/toolbar.tsx
- apps/docs/content/docs/library.mdx
- apps/biyori/package.json
- docs/work-backlog.md
- docs/agent-handoff.md

Earlier BUG-003 and FEAT-001 changes remain in the same worktree and were preserved.

## Decisions and constraints

- Folder assignments are rebuilt only after the full filesystem scan succeeds, within the same database transaction that applies scan hits.
- The full scan action reuses `library.scanAll`; targeted folder scans and quick/watch scans keep their existing non-rebuild behavior.
- Season selection defaults to descending order; a prior stored ascending Season selection is migrated.
- Followed `AGENTS.md`; the user requested commit, push, and the `v1.2.0` tag.

## Validation

- `bun test apps/biyori/src/lib/library-folders.test.ts apps/biyori/src/renderer/src/lib/season-order.table.test.ts` -> 11 pass, 0 fail.
- Scoped `bun biome check --write -- <changed TypeScript files>` and final scoped `bun biome check -- <changed TypeScript files>` -> clean.
- `bun biome check --` -> no errors; reports a pre-existing warning in `apps/biyori/src/renderer/src/components/app/shared/data-table.tsx` and informational diagnostics in `apps/biyori/src/lib/library-summary.test.ts`, both untouched.
- `git diff --check` -> clean.
- `bun run --cwd apps/biyori build:linux` -> succeeded, including app typecheck, production build, Hana release build, and AppImage packaging; existing dependency and Rust warnings were emitted.
- `bun install --frozen-lockfile` -> succeeded, 1046 installs across 1227 packages; no changes.
- `apps/biyori/dist/Biyori-1.2.0-linux-x64.AppImage --appimage-version` -> `effcebc`; size 130,771,129 bytes; SHA-256 `37e17b5630b62ff17179c38281d0922abab631486273c244fb479eae866cbc07`.

## Blockers

- None.

## Git and worktree state

- Branch: dev-alter-1.
- Earlier BUG-003 and FEAT-001 changes, as well as this task's changes, are part of the requested v1.2.0 release changes.
- AppImage output: `apps/biyori/dist/Biyori-1.2.0-linux-x64.AppImage`.

## Next actions

- None.
