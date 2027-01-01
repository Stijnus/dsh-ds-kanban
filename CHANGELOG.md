# Changelog

All notable changes to this plugin are documented in this file.

## Unreleased

## 0.4.9 — 2027-01-01

### Fixed

- **My Plugins → Latest release:** the Host version route now reads the installed
  `package.json` version on every request instead of the version captured when the
  Host module loaded, and a cached npm answer re-evaluates the status when that
  version changes. A version bump in a linked checkout — or a release published
  without reloading the plugin — no longer shows **Update available** for a copy
  that is already current.

## 0.4.8 — 2027-01-01

### Added

- **My Plugins Settings tab.** Registers `plugins.bundle.config` keyed by
  `dsh-ds-kanban` and edits the board's browser-local `dsh-kanban:settings`
  record: sorting, density, timestamps, workspace grouping, filters, visibility
  toggles, and the context-warning threshold.
- **Latest release card in the plugin page rail.** Registers
  `plugins.bundle.settings` and portals a localized version card below the
  native Current version / Code source / Package name facts. It shows the check
  status, last checked time, Latest version, a release link when applicable, and
  **Check again**; the main column carries no duplicate version card.
- **Owner-only `GET /ds-kanban/version`.** Reads the package name and version
  from `package.json`, checks the npm `latest` dist-tag with a five-minute
  cache and `?refresh=1` bypass, passes the peer/connection owner gate, and
  ships the dependency-free `lib/version-check.js` helper built from
  `src/version-check.ts`.

## 0.4.7 — 2027-01-01

### Fixed

- **Sidebar attention count no longer covers the panel glyph.** The count moved
  from an icon overlay into the sidebar's `sidebar.panellist.trailing` slot:
  the expanded row shows a compact warning pill at its end, the collapsed rail
  shows a small dot, and the localized sentence stays on the row button as its
  accessible description. Typecheck and all 112 tests pass.

## 0.4.6 — 2026-12-29

### Changed

- Support DeepSeek Harness 0.4.0-rc.1: `engines.dsh` now accepts
  `>=0.4.0-rc.1 <0.5.0-0`, and the client injects the colon-form
  `remote:agentPresets` service key.
- Verified the rebuilt client against the 0.4 client contracts; typecheck and
  all 110 tests pass.

## 0.4.5 — 2026-12-28

### Fixed

- **Stop button works for background sessions on DSH 0.2.x/0.3.x.** `cancelTask`
  now temporarily retains and releases unretained Sessions through
  `sessions.retain` instead of failing with `unknown task` when the session is
  not open in `mainView`.
- **Archiving clears open sessions and handles running turns.** `archiveTask`
  routes through `uiWorkspace.archiveSession` and prompts with
  `stopActivity: true` when archiving a running card.
- **Reconnect rebase no longer stamps off-stream finishes as "now".**
  `createCompletionSource` holds silent rebasing while disconnected and across
  `SessionManager`'s pre-RPC microtask flush until the reconnect `sessions.refresh`
  baseline settles.
- **Sidebar attention badge ignores archived tasks by default.** `PanelIcon`
  respects `includeArchived` instead of counting archived cards permanently.
- **Subagent catalogs on DSH 0.2.x/0.3.x.** Reads `subagentCatalog` (and `goal`)
  from `projectionsBySession` as well as `projectionValues`, treats ready
  sessions without a catalog as empty instead of permanently showing
  `Loading agents… (partial)`, uses `sessions.refreshProjections` on tree
  refresh, adds the `agents.mode.unknown` translation (`en`/`zh`), and caches
  catalog/pending maps per snapshot to avoid redundant scans across cards.
- **Stale persisted filters no longer trap the board empty.** Renders fallback
  `<option>` entries for retired `workspace` or `presetModel` values so they can
  be cleared back to all tasks.
- **Workspace grouping, header clearance, keyboard, and exports.** `groupCards`
  always places Ungrouped last and disambiguates duplicate workspace titles;
  `.dsk-topbar` reserves `--dsh-frame-leading-clearance` and Windows titlebar
  clearance; `CatchUpRail` stays expanded after **Show all**; `ArrowLeft`/`Right`
  stays inside the current workspace group; `/` respects modifiers and open
  modals; forward `Tab` wraps inside `NewTaskModal`; JSON/CSV download blob
  revocation is deferred; CSV cells neutralize formula prefixes; non-finite
  timestamps no longer throw; host `settings.register` disposers register via
  `ctx.effect`.

## 0.4.4 — 2026-12-13

### Fixed

- **Installs on Harness 0.4.x when it lands.** `engines.dsh` capped the range at
  `<0.3.0`, so the plugin would be reported as incompatible with the first 0.4.0
  release. It now reads `>=0.2.2-rc.5 <0.4.0-0`, matching the other Stijnus
  plugins.

## 0.4.3 — 2026-12-12

### Fixed

- Blank Inbox and Ready cards label their footer **Created …** instead of **Last prompt …**, which named a prompt that never happened. Nonblank cards still read **Last prompt …** until this client observes a finish.

## 0.4.2 — 2026-12-12

### Changed

- CI and release workflows use the Node 24 action releases — `checkout@v5`, `setup-node@v5`, `pnpm/action-setup@v5`, `upload-artifact@v6`, and `download-artifact@v7` — clearing the runner's Node 20 deprecation annotations. Self-hosted Actions runners must be `2.327.1` or newer; GitHub-hosted runners already are.

## 0.4.1 — 2026-12-12

### Added

- **Hide tasks that never started** in View options (`hideBlank`, default `false`) removes blank Sessions — no prompt, steps, or tokens — from Inbox, Ready, and every other column, so abandoned shells stop cluttering the board. Preferences stored before the field existed decode with the filter off instead of resetting every other preference.

## 0.4.0 — 2026-12-12

### Added

- A **Catch up on finished agents** rail above the columns lists every conversation whose agent stopped while it was not the open conversation, newest finish first. Each row shows the conversation, workspace, preset and model, subagent count, the goal objective or failure line, and how long ago plus how long the turn ran. Selecting a row opens that conversation, which is what clears the reminder.
- A plugin-scoped observation journal records when each Session stopped and started from the Session list's authoritative `running` flag, so the board can order finishes and show turn durations that Harness publishes no timestamp for. It never fabricates a boundary it did not witness, drops turn windows that a reconnect or restart cut in half, and is discarded with the plugin scope.
- **Recently finished** sort order, which orders every column by observed finish time.

### Changed

- Relative labels age on the board: an internal minute tick re-renders the rail and the memoized cards, so "just now" cannot stay on screen for an hour.
- **Recent** and **Oldest** ordering count an observed finish or turn start as activity, not just a human prompt.
- The stale-running warning measures from the last known activity — prompt or observed turn start — instead of only the prompt.
- The rail wraps its rows into a grid; eight show at once and **Show all** reveals the remainder, so no row hides in a horizontal scroller.

### Fixed

- Card timestamps no longer call the last human prompt "last activity". A card reads **Working now**, **Finished …** for an observed stop, or **Last prompt …** otherwise, and an **Unreviewed** badge marks the completions the rail lists.
- The rail's finish time, its **Unreviewed** badge, and the Goal complete status label mix the success token with the label ink, so they stay legible on a light shell where the raw success fill measures about 2.3:1.
- The rail's rows expose their full content as the button name, use a `<time>` element, announce the unreviewed count through a live region, and label the section by its heading.
- Subagent counts skip catalog rows marked external, which the agent tree cannot open.
- A Session that started working again is never shown as unreviewed, whatever order the reminder and running flag arrived in.

### Documentation

- README, README.zh, and ARCHITECTURE describe the catch-up rail, the observed-versus-durable timestamp distinction, the sort and stale basis, and the new sort order.

## 0.3.5 — 2026-12-06

### Changed

- Targets DeepSeek Harness Web `>=0.2.2-rc.5 <0.3.0`: Session navigation moves to the `uiWorkspace` service, task creation retains the new Session while configuring it, subagent catalogs come from projection values, queue length comes from pending submissions, and context/step metrics use the per-Session projection fallback.
- Migrates bundled types and development dependencies to the `0.2.2-rc.5` snapshot, switches preset types to `@deepseek-ai/dsh-agent-preset-registry`, and declares `engines.dsh`.
- Publishes to npm from CI through trusted publishing with a SLSA provenance attestation.
- Documentation covers the new compatibility floor, npm installation, and the Harness 0.2.2 behavior.

### Fixed

- Opening a task or a subagent selects it through `uiWorkspace` instead of calling the removed Session `open` verb.
- Task creation works on 0.2.x by retaining the freshly created Session before applying the preset, title, and initial prompt.
- Host startup no longer depends on the removed atomic `settings.register` provider; registration is skipped when SettingsForms is installed.
- Agent rows show catalog labels, modes, and live activity instead of `agents.mode.undefined` and zero-total summaries.
- Preset lookup accepts the 0.2.x `gateway/invocation-unavailable` error code.
- Context, step, and queue metrics populate on 0.2.x through projection and pending-submission fallbacks.

## 0.3.4 — 2026-12-06

### Changed

- Documentation now describes the 0.3.x sidebar panel page, browser-local preferences, installation channels, and the complete usage and configuration reference.

### Fixed

- The board header now reserves the macOS frame clearance, so its title clears the traffic lights in collapsed and drawer states.

### Added

- Visible 2px focus rings on the board's text fields, selects, and textareas, matching the button focus ring.
