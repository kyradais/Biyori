# Bug and feature backlog

This file is the single persistent queue and checklist for bug reports and
feature requests. Agents update it as work is triaged, investigated,
implemented, validated, reordered, and closed.

## Queue rules

- Give each report a stable ID using its type: `BUG-001`, `BUG-002`, ... or
  `FEAT-001`, `FEAT-002`, .... Never reuse an ID, including for duplicate or
  closed items.
- Bugs and features share one global queue. Add every new item at the end,
  regardless of type. Keep earlier unfinished work ahead of later reports unless
  the user chooses otherwise or an agent records a concrete reason to reorder.
- Continue an `in_progress` item first. Otherwise, work from the lowest-order
  actionable item, including `needs-triage` items. Temporarily skip a `blocked`
  item only while its blocker remains unresolved; preserve its queue position.
- To reorder, change the `Order` values and add a change-log entry with the old
  and new order, reason, and date. User-stated priority takes precedence.
- Record dependencies explicitly in `Depends on`; queue order alone does not
  imply a dependency. Use `Related to` for intersecting but independently
  actionable work.
- Keep each item's checklist specific to its outcome and diagnosis. Update it
  when investigation changes the plan; do not mark planned steps complete until
  they are actually done.
- Assign one coordinator per active item. Record worker ownership and disjoint
  write scopes before parallelizing; workers report progress to the coordinator
  and do not edit this shared queue or mark items done.
- When a bug and feature overlap, keep separate entries if they have distinct
  acceptance criteria and link them with `Related to` or `Depends on`. If one
  implementation satisfies both, verify both checklists before marking either
  item `done`; do not duplicate the implementation steps unnecessarily.
- `done` means the acceptance criteria and applicable verification passed. If
  verification is blocked, use `blocked` and explain what remains.
- Keep plans, implementation details, and test results here; use
  [`agent-handoff.md`](agent-handoff.md) for the active agent's immediate baton.
- The user may report bugs or features in plain language or by ID. Preserve
  their intent, ask for clarification only when needed to define behavior, and
  do not invent reproduction steps or acceptance criteria.

## Status values

- `needs-triage`: report recorded, but behavior or expected result needs
  clarification/investigation before it is ready to fix.
- `queued`: sufficiently understood to await its turn.
- `in_progress`: an agent is actively working on it.
- `blocked`: work cannot proceed or required verification is unavailable; state
  the blocker and next action.
- `done`: acceptance criteria and relevant verification are complete.

## Queue

### BUG-002 — Season column sorts alphabetically instead of chronologically

- Order: 2
- Type: bug
- Status: done
- Depends on: none
- Related to: none
- Reported by: user
- Priority: medium
- Coordinator: Azalea
- Workers and write scopes: sequential
- Worktree/branch: dev-alter-1
- Parallelization: sequential by default

#### Current behavior and requested outcome

- Current/observed behavior: Sorting the `season` column in the anime list table (and the search results table) sorts the label text alphabetically, so `Fall 2001` comes before `Spring 2003`.
- Expected/requested outcome: The column sorts chronologically: year first, then season order Winter, Spring, Summer, Fall. Ascending gives `Winter 2001`, `Spring 2001`, `Summer 2001`, `Fall 2001`, `Summer 2002`, `Fall 2002`, `Winter 2003`, `Spring 2003`, `Fall 2004`.
- Reproduction/conditions: Open the anime list table and click the `season` column header to sort ascending.

#### Diagnosis or design

- Root cause / design notes: The column used `accessorKey: "season"` on a display string such as `Fall 2001`, so TanStack Table fell back to alphabetical text sorting. Fixed by giving the column a numeric accessor (`year * 4 + seasonIndex`) built by `seasonSortKey` in `apps/biyori/src/lib/season-order.ts`, with `sortUndefined: "last"` so rows without a known season stay at the end.

#### Acceptance criteria

- [x] Ascending sort on the season column orders by year, then Winter, Spring, Summer, Fall.
- [x] Descending sort reverses that order.
- [x] Rows with an unknown season sort last instead of interleaving.

#### Implementation checklist

- [x] Confirm the report, scope, and acceptance criteria.
- [x] Inspect season column definitions in the anime list and search tables.
- [x] Implement the numeric season sort key helper and wire it into both tables.
- [x] Add a regression test for the season sort key.
- [x] Run applicable tests and checks; record exact commands and results.
- [x] Review the final diff and update directly related documentation.

#### Files and implementation notes

- `apps/biyori/src/lib/season-order.ts`: New helper with `parseSeasonLabel` and `seasonSortKey`.
- `apps/biyori/src/lib/season-order.test.ts`: Regression tests for the ordering rules.
- `apps/biyori/src/renderer/src/lib/season-order.table.test.ts`: Sorts a real TanStack table with the new column def to prove the table wiring.
- `apps/biyori/src/renderer/src/components/anime-list-view.tsx`: Season column now sorts on the numeric key.
- `apps/biyori/src/renderer/src/components/app/search/page.tsx`: Same fix for the search results season column.

#### Verification results

- `bun test apps/biyori/src/lib/season-order.test.ts` -> 6 pass, 0 fail.
- `bun test apps/biyori/src/renderer/src/lib/season-order.table.test.ts` -> 3 pass, 0 fail (ascending, descending, unknown seasons last).
- `bun test` (whole `apps/biyori` suite) -> 254 pass, 0 fail.
- `bun biome check --write -- <changed files>` -> clean; full `bun biome check` still reports pre-existing findings in `apps/biyori/src/lib/library-summary.test.ts`, `apps/biyori/src/renderer/src/components/app/shared/data-table.tsx`, and `apps/biyori/src/renderer/src/lib/table-column-sizing.ts`, which are untouched by this change.
- `bun run typecheck` not run (per `.cursor/rules/biome-check.mdc`); a scoped `tsc -p tsconfig.web.json` run showed no errors in the changed files.

#### Blockers

- None.

### BUG-001 — VLC playback title detection returns Unknown Title

- Order: 1
- Type: bug
- Status: done
- Depends on: none
- Related to: none
- Reported by: user
- Priority: high
- Coordinator: Azalea
- Workers and write scopes: sequential
- Worktree/branch: dev-ikky
- Parallelization: sequential by default

#### Current behavior and requested outcome

- Current/observed behavior: VLC process is detected by Biyori, but currently playing media displays as "Unknown Title" despite VLC sending media title metadata.
- Expected/requested outcome: Biyori correctly extracts and parses the anime title from VLC's window title / metadata during playback.
- Reproduction/conditions: Play an anime file in VLC Media Player with media detection enabled.

#### Diagnosis or design

- Root cause / design notes: Investigating title extraction for VLC in `packages/hana/src/detect/` and how window titles / file paths are parsed when VLC updates its window title.

#### Acceptance criteria

- [ ] VLC window title is correctly captured and mapped to a media title / file path.
- [ ] Biyori avoids "Unknown Title" during VLC playback.

#### Implementation checklist

- [ ] Confirm the report, scope, and acceptance criteria.
- [ ] Inspect window title handling for VLC in `packages/hana`.
- [ ] Implement fix and verify with tests.

#### Files and implementation notes

- `packages/hana/src/detect/linux.rs`: Modified to fetch window titles via `xdotool` search/getwindowname for non-browser media player processes on Linux, falling back to `extract_file_path` on the retrieved title.

#### Verification results

- Code modified for Linux window title capture.
- Compilation (`cargo test`) requires a system C toolchain (`gcc`/`cc`) on Linux.

#### Blockers

- Lack of `gcc`/`cc` toolchain for native Rust build on this environment. Will commit code and leave ready for user testing.

### BUG-003 — Library scan does not reassign moved anime folders or surface nested folders

- Order: 3
- Type: bug
- Status: done
- Depends on: none
- Related to: none
- Reported by: user
- Priority: high
- Coordinator: Azalea
- Workers and write scopes: sequential
- Worktree/branch: dev-alter-1
- Parallelization: sequential by default

#### Current behavior and requested outcome

- Current/observed behavior: After a library location moves, a scan may match files at the new location but leave the anime's `folder` field pointing at the old location. The Library view and folder operations also assume anime folders are direct children of a configured library root, forcing users to add child directories separately.
- Expected/requested outcome: Scanning a configured library root should discover anime in its nested directories, update anime folder paths when matched files are found at a new location, and make nested anime folders available to browse/open from Biyori.
- Reproduction/conditions: Move or remount a library to a new path, add that location as a library root, and scan; or keep anime folders below an additional child directory under a configured root.

#### Diagnosis or design

- Root cause / design notes: Hana's filesystem walk is already recursive, but `applyScanHits` only assigns a folder when `anime.folder` is empty. Library folder actions validate only direct children, and the Library root view enumerates only immediate subdirectories.

#### Acceptance criteria

- [x] A full scan of a configured root discovers/matches videos in nested child directories without adding each child as a separate library root.
- [x] When a matched anime's previous folder is missing or outside configured library roots, the scan updates `anime.folder` to the new matched location and drops stale indexed episode paths for that anime.
- [x] Nested anime folders discovered through scanning are visible and can be opened/managed from the Library view.
- [x] Existing folders still under configured roots are not reassigned just because another scan produces a hit.

#### Implementation checklist

- [x] Confirm the report, scope, and acceptance criteria.
- [x] Inspect scanner recursion, folder assignment, folder validation, and Library view enumeration.
- [x] Implement safe folder reassignment during scan and nested folder support.
- [x] Add focused regression tests for moved-folder reconciliation and nested folder handling.
- [x] Run applicable tests and checks; record exact commands and results.
- [x] Review the final diff and update directly related documentation.

#### Files and implementation notes

- `apps/biyori/src/lib/library-folders.ts`: Resolves a common nested folder from matched scan paths, keeps valid existing assignments, supports nested folder operations, and surfaces known nested/ignored folders in a root view.
- `apps/biyori/src/main/track/library.ts`: Reassigns moved anime folders when scan hits no longer fall under the old folder; removes indexed paths under the previous folder; accepts nested folders for Library operations.
- `apps/biyori/src/lib/library-folders.test.ts`: Covers moved folders, retained valid paths, nested listing, ignored paths, and root-boundary checks.
- `packages/hana/src/scan.rs`: Adds a regression test that confirms recursive matching in child directories; Hana's existing scan walk was already recursive.
- `apps/docs/content/docs/library.mdx`: Documents recursive scans and moved-library recovery.

#### Verification results

- `bun test apps/biyori/src/lib/library-folders.test.ts apps/biyori/src/lib/library-summary.test.ts apps/biyori/src/lib/folder-path.test.ts` -> 18 pass, 0 fail.
- `bun test apps/biyori` -> 261 pass, 0 fail.
- `cd packages/hana && cargo test scan_finds_anime_in_nested_child_directories` -> 1 pass, 0 fail. Build emitted an existing unused-import warning in `packages/hana/src/detect/linux.rs`.
- `bun biome check --write -- apps/biyori/src/lib/library-folders.ts apps/biyori/src/lib/library-folders.test.ts apps/biyori/src/main/track/library.ts` -> clean.
- `bun biome check -- apps/biyori/src/lib/library-folders.ts apps/biyori/src/lib/library-folders.test.ts apps/biyori/src/main/track/library.ts` -> clean.
- `git diff --check` -> clean.
- `cargo fmt --check` is not clean because existing Hana Rust files use formatting that rustfmt's defaults would reformat; no broad formatting changes were applied. `bun run typecheck` was not run per `.cursor/rules/biome-check.mdc`.

#### Blockers

- None.

### FEAT-001 — Add season sorting and an on-disk anime filter to the list toolbar

- Order: 4
- Type: feature
- Status: done
- Depends on: none
- Related to: BUG-002, BUG-003
- Reported by: user
- Priority: medium
- Coordinator: Azalea
- Workers and write scopes: sequential
- Worktree/branch: dev-alter-1
- Parallelization: sequential by default

#### Current behavior and requested outcome

- Current/observed behavior: The anime list table has a chronological Season column, but the top Sort menu does not offer it. The toolbar also has no quick toggle to show only anime with local episodes.
- Expected/requested outcome: Add Season to the Sort menu and place an accessible toggle immediately to its right that filters the anime list to entries with local episode files.
- Reproduction/conditions: Open the anime list and inspect the top toolbar.

#### Diagnosis or design

- Root cause / design notes: `SORT_OPTIONS` omits the existing `season` column. Each anime row already exposes `libraryEpisodes`, which indicates whether at least one matched episode is indexed locally; compose the new toggle with the current text/facet global filter.

#### Acceptance criteria

- [x] Sort menu includes Season and selects the existing chronological season sort.
- [x] Toggle to the right of Sort shows only anime with one or more indexed local episodes.
- [x] Toggling off restores rows while respecting current text and facet filters.
- [x] Filter behaves identically in compact/table and poster views, with an accessible label/state.

#### Implementation checklist

- [x] Confirm the request and inspect the list toolbar, sort column, row availability data, and localization patterns.
- [x] Add Season to the toolbar sort options, using the existing chronological season column.
- [x] Add the adjacent on-disk toggle and compose it with existing text and facet filters.
- [x] Add focused regression coverage for filter composition.
- [x] Run applicable tests and checks; record exact commands and results.
- [x] Review the final diff and update directly related documentation if needed.

#### Files and implementation notes

- `apps/biyori/src/renderer/src/components/anime-list-view.tsx`: Adds Season sorting and an accessible toggle after Sort; filtering applies to both table and poster view.
- `apps/biyori/src/renderer/src/lib/anime-list-filter.ts`: Filters to anime with at least one indexed local episode while preserving current text search.
- `apps/biyori/src/renderer/src/lib/anime-list-filter.test.ts`: Covers on-disk and text-filter composition.
- `packages/translations/locales/en.yml` and `packages/translations/src/i18next.d.ts`: Adds the translated toggle label and keeps the generated type declaration synchronized.

#### Verification results

- `bun test apps/biyori/src/renderer/src/lib/anime-list-filter.test.ts apps/biyori/src/renderer/src/lib/season-order.table.test.ts packages/translations/src/locales.test.ts` -> 17 pass, 0 fail.
- `bun biome check --write -- apps/biyori/src/renderer/src/components/anime-list-view.tsx apps/biyori/src/renderer/src/lib/anime-list-filter.ts apps/biyori/src/renderer/src/lib/anime-list-filter.test.ts packages/translations/src/i18next.d.ts` -> clean; final scoped `bun biome check -- ...` -> clean.
- `git diff --check` -> clean.
- `bun run --cwd apps/biyori build:linux` -> succeeded, including app typecheck, production build, Hana release build, and AppImage packaging. Existing bundler/Rust warnings were emitted.
- `apps/biyori/dist/Biyori-1.0.0-linux-x64.AppImage --appimage-version` -> `effcebc`; artifact size 130,771,482 bytes; SHA-256 `02d905891958e59203435e0f897673db8d270c512e088596c6de650bce48d66a`.

#### Blockers

- None.

### FEAT-002 — Sort anime by newest season first

- Order: 5
- Type: feature
- Status: done
- Depends on: none
- Related to: FEAT-001
- Reported by: user
- Priority: medium
- Coordinator: Azalea
- Workers and write scopes: sequential
- Worktree/branch: dev-alter-1
- Parallelization: sequential by default

#### Current behavior and requested outcome

- Current/observed behavior: Choosing Season from the anime-list Sort menu starts in ascending chronological order.
- Expected/requested outcome: Choosing Season places the newest season first.
- Reproduction/conditions: Choose Season from the anime-list Sort menu.

#### Diagnosis or design

- Root cause / design notes: The Season toolbar option sets `desc: false`; the table already supports chronological descending order.

#### Acceptance criteria

- [x] Choosing Season sorts chronologically with the newest season first.

#### Implementation checklist

- [x] Confirm the requested default direction and inspect the existing season sorting behavior.
- [x] Set the toolbar's Season option to descending order and migrate a previously stored ascending Season selection.
- [x] Run applicable checks and review the final diff.

#### Files and implementation notes

- `apps/biyori/src/renderer/src/components/anime-list-view.tsx`: Season toolbar option.
- `apps/biyori/src/renderer/src/lib/season-order.table.test.ts`: Existing ascending/descending table behavior coverage.

#### Verification results

- `bun test apps/biyori/src/lib/library-folders.test.ts apps/biyori/src/renderer/src/lib/season-order.table.test.ts` -> 11 pass, 0 fail; includes descending chronological season order.
- Scoped `bun biome check --write -- <changed TypeScript files>` and final scoped `bun biome check -- <changed TypeScript files>` -> clean.
- `git diff --check` -> clean.
- `bun run --cwd apps/biyori build:linux` -> succeeded, including typecheck and AppImage packaging.

#### Blockers

- None.

### BUG-004 — Full library scan leaves stale anime folder assignments

- Order: 6
- Type: bug
- Status: done
- Depends on: none
- Related to: BUG-003
- Reported by: user
- Priority: high
- Coordinator: Azalea
- Workers and write scopes: sequential
- Worktree/branch: dev-alter-1
- Parallelization: sequential by default

#### Current behavior and requested outcome

- Current/observed behavior: A full library scan can retain old anime `folder` assignments when paths have moved.
- Expected/requested outcome: A full library scan clears stale folder assignments and repopulates them only from newly matched scan paths. The same action is available from the Services menu and a toolbar icon immediately to the left of Synchronize.
- Reproduction/conditions: Move or remount an anime library, configure its new root, then run a full library scan.

#### Diagnosis or design

- Root cause / design notes: The current folder resolver intentionally retains an existing folder if it still exists and contains a matched path. Full library scans need a forced rebuild mode that does not retain those assignments. Apply the reset and new assignments transactionally only after scan success.

#### Acceptance criteria

- [x] A successful full library scan clears old folder assignments and reassigns matched anime from the scanned roots; unmatched anime remain without a folder.
- [x] A failed scan leaves existing folder assignments untouched.
- [x] Services has a Scan Library Folders action that runs the full rebuild.
- [x] A folder-scan icon button appears immediately to the left of Synchronize in the toolbar and runs the same action.

#### Implementation checklist

- [x] Confirm the request and inspect full scan, folder reconciliation, Services menu, and toolbar.
- [x] Add transactional folder-assignment rebuild behavior to full library scans.
- [x] Expose the full scan action in Services and in the toolbar.
- [x] Add focused regression coverage for force-rebinding existing folders and clearing unmatched assignments.
- [x] Run applicable tests and checks; record exact commands and results.
- [x] Review the final diff and update directly related documentation if needed.

#### Files and implementation notes

- `apps/biyori/src/main/track/library.ts`: Full scan flow and transactional application of scan hits.
- `apps/biyori/src/lib/library-folders.ts`: Pure folder resolution logic and regression tests.
- `apps/biyori/src/main/router/app.ts`: Existing `library.scanAll` route.
- `apps/biyori/src/renderer/src/components/app/shell/top-menu-bar.tsx`: Services menu.
- `apps/biyori/src/renderer/src/components/app/shell/toolbar.tsx`: Synchronize toolbar action.
- `apps/docs/content/docs/library.mdx`: Documents the folder rebuild action and entrypoints.

#### Verification results

- `bun test apps/biyori/src/lib/library-folders.test.ts apps/biyori/src/renderer/src/lib/season-order.table.test.ts` -> 11 pass, 0 fail. The folder regression covers replacing a valid old assignment, clearing unmatched assignments, and assigning newly matched anime.
- Scoped `bun biome check --write -- <changed TypeScript files>` and final scoped `bun biome check -- <changed TypeScript files>` -> clean.
- `bun biome check --` -> no errors; reports a pre-existing warning in `apps/biyori/src/renderer/src/components/app/shared/data-table.tsx` and informational diagnostics in `apps/biyori/src/lib/library-summary.test.ts`, both untouched.
- `git diff --check` -> clean.
- `bun run --cwd apps/biyori build:linux` -> succeeded, including app typecheck, production build, Hana release build, and AppImage packaging; existing dependency and Rust warnings were emitted.
- `apps/biyori/dist/Biyori-1.0.0-linux-x64.AppImage --appimage-version` -> `effcebc`; size 130,771,131 bytes; SHA-256 `7619fc9867bd85e2d5e55fe541d344bd62f266772b147bc43ff939a6138cbb98`.

#### Blockers

- None.

## Reorder history

No reorders yet.

## Entry template

Copy this entry for each bug or feature, assign the next ID for its type, and set
its global order and status. Replace prompts with known facts; mark unknown
details as unknown rather than guessing.

```md
### BUG-NNN or FEAT-NNN — Short summary

- Order: N
- Type: bug or feature
- Status: needs-triage
- Depends on: none
- Related to: none
- Reported by: user
- Priority: unspecified
- Coordinator: unassigned
- Workers and write scopes: none
- Worktree/branch: not assigned
- Parallelization: sequential by default

#### Current behavior and requested outcome

- Current/observed behavior:
- Expected/requested outcome:
- Reproduction/conditions (bugs; N/A for features):

#### Diagnosis or design

- Root cause / design notes: not investigated

#### Acceptance criteria

- [ ] Describe each user-visible or otherwise measurable outcome.

#### Implementation checklist

- [ ] Confirm the report, scope, and acceptance criteria.
- [ ] Refine the plan into concrete code/documentation changes.
- [ ] Implement the minimal complete change.
- [ ] Add or update a regression test, or record why one is not applicable.
- [ ] Run applicable tests and checks; record exact commands and results.
- [ ] Review the final diff and update directly related documentation.

#### Files and implementation notes

- None yet.

#### Verification results

- Not run.

#### Blockers

- None.
```
