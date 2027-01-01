# DS Kanban

[![CI](https://github.com/Stijnus/dsh-ds-kanban/actions/workflows/ci.yml/badge.svg)](https://github.com/Stijnus/dsh-ds-kanban/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Stijnus/dsh-ds-kanban)](https://github.com/Stijnus/dsh-ds-kanban/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Harness Web](https://img.shields.io/badge/Harness%20Web-0.2.x-5a4bff)](https://github.com/Stijnus/dsh-ds-kanban)

English | [中文](README.zh.md)

DS Kanban turns your DeepSeek Harness sessions into a live operations board. It is an installable plugin bundle for DeepSeek Harness Web: a sidebar panel page that projects the sessions, workspaces, goals, and subagents Harness already owns. There is no second task database, no extra server, and no model-facing tool.

- Seven live columns: Inbox, Ready, Running, Waiting, Blocked or failed, Idle, Goal complete.
- Live statistics, full-text search, workspace/status/preset filters, workspace grouping, density and timestamp controls.
- A catch-up rail that names every finished agent you have not opened yet, newest first, with its workspace, agent, subagent count, and turn duration.
- An attention count on the sidebar icon for tasks that wait on you, fail, block, or approach their context limit.
- Durable goal and subagent visibility without opening transcripts.
- Create tasks, open sessions, stop a turn, archive, copy task IDs, and export JSON or CSV.
- Keyboard navigation, focus management, light/dark theme tokens, and English/Chinese UI following the Harness locale.
- A **Settings** tab on My Plugins and a **Latest release** card in the plugin page's version rail with an npm version check.
- No polling or telemetry. The only outbound request is the Host's cached npm registry lookup for the version card; a one-minute repaint keeps relative timestamps honest.

## Contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Usage](#usage)
- [Configuration](#configuration)
- [Development](#development)
- [Troubleshooting](#troubleshooting)
- [Security and privacy](#security-and-privacy)
- [Limitations and unsupported data](#limitations-and-unsupported-data)
- [Model experience](#model-experience)
- [Contributing](#contributing)
- [License](#license)

## Requirements

| Requirement | Details |
| --- | --- |
| DeepSeek Harness | Harness Web **`>=0.4.0-rc.1 <0.5.0-0`**. The client integration uses the sidebar panel, main page, and `uiWorkspace` navigation surfaces, and is built and tested against the published `0.4.0-rc.1` client contracts. |
| Profile | A profile that boots the Web client (`@deepseek-ai/dsh-web-app`) — for example the `web` profile used by `dsh web`, or your desktop profile. |
| Browser | Any current browser engine with `localStorage` and modern CSS. The board runs inside the Harness Web UI and inherits its theme. |
| Build toolchain | Only needed to build from source: Node `^22.19.0 || >=24.0.0` and pnpm 11. |

> **Compatibility:** the plugin version and the Harness release move independently. This README documents the `0.4.x` line. If the board does not appear after installation, see [Troubleshooting](#troubleshooting).

## Installation

Install the package into the profile you actually boot. `<profile>` below is that profile name — `web` for `dsh web`, or `desktop` for the desktop app. Installation changes profile composition and client bundle discovery, so **restart the profile's Host afterwards**.

### Option 1 — npm (recommended)

```bash
dsh plugin --profile <profile> add dsh-ds-kanban@0.4.5
```

npm releases are built by GitHub Actions from the tagged commit and published through npm trusted publishing with a SLSA provenance attestation.

### Option 2 — Release tarball

Download `dsh-ds-kanban-<version>.tgz` from [GitHub Releases](https://github.com/Stijnus/dsh-ds-kanban/releases), then install it from disk:

```bash
dsh plugin --profile <profile> add ./dsh-ds-kanban-0.4.5.tgz
```

You can also hand pnpm the release URL directly:

```bash
dsh plugin --profile <profile> add https://github.com/Stijnus/dsh-ds-kanban/releases/download/v0.4.5/dsh-ds-kanban-0.4.5.tgz
```

The tarball ships the built Host and client bundles, so no build permission is required.

### Option 3 — Pinned git reference

```bash
dsh plugin --profile <profile> add github:Stijnus/dsh-ds-kanban#v0.4.5
```

A git install fetches sources, so pnpm runs the package's `prepare` build. pnpm 11+ blocks that build until it is allowed: copy the package key pnpm prints into the profile's `pnpm-workspace.yaml` under `allowBuilds` (pnpm 10 used the `onlyBuiltDependencies` list), then run the `add` command again. Pin a commit or tag so a later push cannot silently change what runs — and treat the allowance as permission to execute this package's build on your machine.

### Option 4 — Plugins UI (local package)

Extract the release tarball, install its runtime dependencies in the extracted directory, and then use **Plugins → Add plugin** in Harness and select that directory:

```bash
cd <extracted-package-directory>
pnpm install --prod --ignore-scripts
```

A local directory is linked, not installed, so pnpm does not install its dependencies automatically; without `@deepseek-ai/schemastery` in the directory's own `node_modules` the bundle row fails to activate with `Cannot find package '@deepseek-ai/schemastery'`. `--ignore-scripts` skips the `prepare` build because the tarball already ships the built Host and client bundles. This links the local copy rather than downloading a registry package; rebuild and relink after changing it.

### Option 5 — Plugin market index

Both of these format-1 indexes list `dsh-ds-kanban` and can be added in **Plugins → Discover → Index sources**:

```
https://raw.githubusercontent.com/Stijnus/dsh-ds-kanban/main/market-index.json
https://raw.githubusercontent.com/Stijnus/dsh-composer-predictions/main/market-index.json
```

The first is this repository's own focused index; the second is the aggregate of every Stijnus plugin.

All channels install the same bundle; choose whichever matches how you distribute plugins in your profile.

### Verify the install

1. Restart the profile (quit and reopen the desktop app, or restart `dsh <profile>`).
2. Open the sidebar panel list. **DS Kanban** should appear with a checklist icon alongside the other panel pages.
3. Select it. The board page opens with the title **DS Kanban**.

If the entry does not appear, check the Host startup output for a failed `dsh-ds-kanban` bundle row.

### Update

Repeat the install with the newer version, then restart:

```bash
dsh plugin --profile <profile> add dsh-ds-kanban@0.4.5
```

The profile pins the exact npm version, tarball, URL, or git reference, so adding a newer spec replaces the old one.

### Uninstall

```bash
dsh plugin --profile <profile> remove dsh-ds-kanban
```

Restart the profile. The board stops loading; Harness sessions, workspaces, and transcripts are untouched. Board preferences live in the browser (see [Configuration](#configuration)) and can be cleared separately.

## Quick start

1. Open **DS Kanban** from the sidebar.
2. Cards appear immediately from your live Harness sessions. A task that is executing lands in **Running**; one waiting on an approval or answer lands in **Waiting**.
3. Select **New task**, choose a workspace (and optionally a preset), write the prompt, and create it. The real Harness session is created and opened.
4. Click any card to open its underlying session. Drag a blank card between **Inbox** and **Ready** to order work that has not started.
5. Use the attention count at the end of the **DS Kanban** sidebar row to spot tasks that need you; the collapsed rail marks it with a small dot.

## Usage

### Board columns

Each card is one top-level Harness session, placed by the first matching rule:

| Column | Meaning |
| --- | --- |
| **Inbox** | A blank session with no goal, no queued work, and no manual placement. This is the default landing column. |
| **Ready** | A blank session that you manually moved here with drag and drop. |
| **Running** | The session is currently executing a turn. |
| **Waiting** | A pending interaction — approval, question, or another input request — blocks the session. |
| **Blocked or failed** | The last agent attempt failed, or the durable goal is in the `blocked` phase. |
| **Idle** | A stopped session that already has content or a goal, or one with queued messages. |
| **Goal complete** | The durable goal projection reports `complete`. This is not a reviewer sign-off. |

State precedence, highest first:

1. Waiting
2. Running
3. Blocked or failed
4. Idle (queued work)
5. Goal complete
6. Idle (nonblank session or any goal)
7. Inbox / Ready (manual placement, blank sessions only)

Automatic state always wins over manual placement. A stopped turn or the sidebar's unread-completion reminder never counts as success.

### Cards and actions

A card shows its title and status, workspace (or working directory / task ID), badges for archived state, queued messages, preset, next model, step and token counts, context usage, and — when the agent stopped outside the open conversation — a finished-and-unreviewed mark. When Harness publishes them, a goal block shows the objective, phase, rounds used against the cap, and any blocker reason.

| Action | How |
| --- | --- |
| Open the task | Click the card, or focus it and press <kbd>Enter</kbd>. This opens the real Harness session. |
| Copy task ID | Copy icon in the card footer. Failures appear in the board error banner. |
| Stop the current turn | Stop icon while the task is running. Asks for confirmation; queued work is retained. |
| Archive | Archive icon on a non-archived card. Asks for confirmation and is one-way in the current client API. |
| Refresh | **Refresh tasks** in the toolbar. Agent-tree refresh does the same list refresh. |
| Export | **Export JSON** or **Export CSV** in the toolbar. |

A running card whose latest known activity — the last prompt or an observed turn start — is older than **10 minutes** gets a stale warning. The threshold is fixed projection policy, not a stored preference. Attention buttons only navigate to the session; approvals and answers stay with the Harness interaction that owns them.

### Catching up on finished agents

With several conversations in flight, an agent that stops while you are reading another conversation is the easiest thing to lose. The board keeps a **Catch up on finished agents** rail above the columns: one row per conversation whose agent stopped while it was not the open conversation, newest finish first.

| Row fact | Source |
| --- | --- |
| Conversation title and workspace | Session list and Workspace projection |
| Agent: preset, then provider/model | Agent-preset and model-selection projections |
| Subagent count | The Session's published subagent catalog |
| Goal objective or failure line | Goal and runtime-failure projections on the card |
| Finish time and turn duration | Observed by this client from the Session list's running flag |

- The rail covers the whole workspace scope, so a **Status** or search filter cannot hide a finish you have not seen.
- Selecting a row opens that conversation. Opening it is what clears the reminder; the board only reports the reminder Harness already tracks.
- Rows wrap into a grid, so nothing is scrolled out of sight. Eight rows show at once; **Show all** reveals the rest.
- **Hide** / **Show** collapses the rail and keeps the unreviewed count in its header.
- **Recently finished** in the sort menu orders every column by the same finish time.

Cards label their last turn explicitly: **Working now** while a turn runs, **Finished …** for a stop this client watched, and **Last prompt …** otherwise. A blank Inbox or Ready card has no prompt to name, so it reads **Created …**. The durable activity time on a Harness session row is the latest human prompt, not the agent's last work, so the board never presents it as a finish. An **Unreviewed** badge marks the cards the rail lists, and an observed turn also shows its duration, for example **ran 6m**.

The reminder and the elapsed times are observations, not durable history: a stop that happened before this client started has no finish time and sorts by prompt time instead.

### Filtering, sorting, and statistics

- **Search** matches task ID, title, workspace title, working directory, preset, provider, and model. Matching is case-insensitive.
- **Workspace** limits the board to one workspace.
- **Status** can show all statuses, a single column, or **Needs attention**. Selecting a single column focuses it at a readable width and hides the others; **Needs attention** keeps the full grid filtered to attention cards. Choose **All statuses** to restore the unfiltered grid.
- **View options** contains the remaining controls: preset or model, sort order, density, timestamp format, **Active only** (running, waiting, or blocked), **Include archived**, **Hide tasks that never started**, and **Group by workspace**.

A task is *blank* until its first prompt: it has no steps and no tokens, and without a goal or queued work it waits in Inbox or Ready. **Hide tasks that never started** drops those cards from every column, which is useful once you only supervise sessions that already have content. It is off by default because the Inbox lane depends on them.

Sort orders:

| Order | Behaviour |
| --- | --- |
| Recent activity | Newest activity first (default), counting both a prompt and an observed finish. |
| Recently finished | Latest observed finish first; tasks without an observed finish fall back to their prompt time. |
| Oldest activity | Oldest activity first, on the same definition of activity. |
| Title | Alphabetical by title. |
| Token usage | Most tokens first; tasks without usage data sort last. |
| Context risk | Closest to the context limit first. |

The statistics strip shows visible tasks, running tasks, waiting tasks, blocked or failed tasks, completed goals, total tokens, average context usage, and active workspaces. **Only the Visible/Running/Waiting/Blocked/Goals complete tiles filter the board**; token, context, and workspace tiles are informational. Average context shows **Unavailable** when no visible card exposes context data. The completed tile counts Goal complete cards under the current filters — it is not a "completed today" count. Child agent rows do not contribute to these totals.

Each column initially renders 60 cards and reveals further cards in pages of 60. Filters and statistics still cover the complete matching set.

### Keyboard and focus

| Key | Action |
| --- | --- |
| <kbd>Tab</kbd> / <kbd>Shift</kbd> + <kbd>Tab</kbd> | Move through controls. |
| <kbd>Enter</kbd> on a focused card | Open that task. |
| <kbd>←</kbd> / <kbd>→</kbd> on a focused card | Move focus to the first card in the next populated column. |
| <kbd>/</kbd> | Focus the search field (when focus is not in an input or textarea). |
| <kbd>Esc</kbd> | Close the **New task** dialog. The board is a page, so Escape does not close it. |

The New task dialog traps Tab focus and restores focus to its opener when closed.

### Creating tasks

**New task** opens a dialog with workspace, agent preset, title, and initial prompt. The prompt is required; title is optional. Leave workspace or preset at their default options to use the Harness defaults. The preset list includes only healthy presets exposed by Harness.

Creating a task performs the real Harness operations in order: create the session in the chosen workspace, select the preset, rename the session when a title was supplied, queue the prompt, and open the session. Duplicate submissions are coalesced while a creation is in flight. If a later step fails, the dialog reports the error and the created task remains on the board for recovery.

### Subagents

Each card summarizes the subagents published for its session, including a running count while the section is collapsed. **Show agents** expands the hierarchy; **All agents**, **Running agents**, and **Waiting agents** filter it while keeping ancestor paths. Each row shows its activity, its one-shot or continuable mode, and a **Model & usage** disclosure with the details Harness reports. Selecting an agent opens that subagent's session; **Refresh entire agent tree** refreshes the session list.

Harness `0.2.x` publishes direct child sessions, so the tree is one level deep there. When a host exposes nested catalogs, deeper rows expand in place. Child rows always stay outside top-level filters, totals, and exports. Inactive does not imply success.

### Goals and attention

When Harness publishes a durable goal, the card shows its phase, objective, rounds used against the cap, and any blocker explanation. Rounds measure continuation usage, not percentage complete. An active goal can still be idle, and the projection does not expose whether automatic continuation is armed — open the session to use its goal controls.

The attention count at the end of the **DS Kanban** sidebar row counts top-level tasks that need attention, regardless of the board's filters. The collapsed rail marks the same attention with a small dot. Reasons, in priority order:

| Reason | Trigger |
| --- | --- |
| Approval required | A pending approval interaction. |
| Question pending | A pending question interaction. |
| Input required | Any other pending interaction domain; the generic label is used. |
| Execution failed | The last agent attempt reported an error. |
| Work blocked | The blocked column or a blocked goal. |
| High context usage | Context usage at or above the configured warning threshold. |

The **Needs attention** status filter shows the same reasons on the board, subject to your other filters.

### Exporting

**Export JSON** downloads `ds-kanban.json`; **Export CSV** downloads `ds-kanban.csv`. Both contain only the cards currently visible under the active filters, and only the explicit allowlist:

`id`, `title`, `workspace`, `status`, `archived`, `updatedAt`, `preset`, `provider`, `model`, `steps`, `totalTokens`, `contextPercent`

Optional fields are omitted when Harness does not publish them. JSON is `{ "version": 1, "exportedAt": "...", "tasks": [...] }`; CSV is RFC 4180-style with a header row. Exports never include prompts, transcripts, tool results, credentials, goal objectives, or blocker explanations.

### Language and appearance

The UI follows the Harness locale and ships English and Chinese dictionaries. Colors, typography, and controls resolve through Harness theme tokens, so light and dark themes stay consistent with the host. Density switches between comfortable and compact spacing, and timestamps switch between relative and absolute formats. The layout adapts down to narrow and mobile widths.

## Configuration

### Where preferences live

Board preferences are **browser-local**. They are stored under the `localStorage` key `dsh-kanban:settings` for the Harness Web origin, so they persist across page reloads of that origin but are not shared between browsers or machines. If the Harness UI is served from a different origin (a different scheme, host, or port), the browser treats it as a separate site and starts from defaults. They are unrelated to Harness sessions, workspaces, and profile files.

If the browser blocks storage (for example, a locked-down private window), the board shows **Preferences are memory-only — Host settings are unavailable.** Changes still apply for the page's lifetime but reset on reload.

The Host half attempts to register a versioned `ds-kanban` settings schema when the Host settings provider exposes the alpha atomic `register` surface. DSH 0.2.x replaced that provider with SettingsForms and no longer offers the verb, so registration is best-effort and skipped there. The `0.2.x` client also has no binding for Host settings; hydration is a future capability, not a current source of truth. Stored data is validated as version 1: malformed JSON, an unknown version, an invalid column value, an invalid enum, a wrong type, or an out-of-range threshold is rejected and the defaults are used instead. Rejected data is not rewritten until the next successful write.

### My Plugins page and version check

DS Kanban adds a real **Settings** tab on **My Plugins → DS Kanban** through the `plugins.bundle.config` slot keyed by `dsh-ds-kanban`. It edits the same browser-local `dsh-kanban:settings` record the board's filters and View options use, so a change in either place appears in the other immediately. The tab exposes sorting, density, timestamps, workspace grouping, workspace/status/preset filters, active-only/archived/blank toggles, and the context-warning threshold; the threshold has no board control and is normally set here. The tab reports when the browser is memory-only.

The plugin page's native right-hand version rail only lists versions for bundles installed from the registry; `link:` copies show only Current version, Code source and Package name. DS Kanban supplies a **Latest release** card below those native facts via the `plugins.bundle.settings` list slot and a react-dom portal into `[data-plugin-detail="dsh-ds-kanban"] [data-package-info]`. The card shows the status (Up to date, Update available, Ahead of npm, Not published on npm, Couldn't check for updates, or Couldn't compare versions), the last checked local time, **Latest version** (the native rail above already shows Current version), and a **Check again** button. When a newer release exists it links to the GitHub release and explains that this linked copy is updated from its git checkout. It is updated only in the right rail; the Settings tab and main column carry no duplicate version card.

The card asks the Host's owner-only `GET /ds-kanban/version` route. The Host reads name and version from this package's `package.json`, asks `registry.npmjs.org` and then `registry.npmmirror.com` for the `latest` dist-tag, caches a successful answer for five minutes, and accepts `?refresh=1` for **Check again**; registry failures return a status payload rather than an HTTP error. The route is admitted through the WebServer peer (or `Connection.admit()` on older hosts), requires the owner principal, and rejects non-GET methods with `405`. `lib/version-check.js` is the dependency-free helper, built from `src/version-check.ts`.

### Settings reference

Settings are edited in the board or in **My Plugins → DS Kanban → Settings**. Values below are exactly what the stored record accepts.

| Field | Where to change it | Values | Default | Effect |
| --- | --- | --- | --- | --- |
| `workspace` | Workspace filter | Workspace id, or `""` | `""` | Limits the board to one workspace. |
| `status` | Status filter, or status tiles | `""`, `attention`, `inbox`, `ready`, `running`, `waiting`, `blocked`, `idle`, `done` | `""` | Filters by column or attention. A single column value focuses that column. |
| `presetModel` | View options → Preset or model | Preset, provider, or model string, or `""` | `""` | Matches cards by exact preset, provider, or model. |
| `manual` | Drag and drop between Inbox and Ready | Record of session id → `inbox` \| `ready` | `{}` | Manual placement for blank sessions. Automatic state overrides it. |
| `activeOnly` | View options → Active only | `true` / `false` | `false` | Keeps only Running, Waiting, and Blocked or failed cards. |
| `includeArchived` | View options → Include archived | `true` / `false` | `false` | Shows archived sessions with their badge. |
| `hideBlank` | View options → Hide tasks that never started | `true` / `false` | `false` | Hides blank Sessions — no prompt, steps, or tokens — from every column. |
| `groupByWorkspace` | View options → Group by workspace | `true` / `false` | `false` | Renders a workspace section per group; filters apply before grouping. |
| `sort` | View options → Sort | `recent`, `oldest`, `title`, `tokens`, `risk` | `recent` | Card order within each group. |
| `density` | View options → Density | `compact`, `comfortable` | `comfortable` | Card and column spacing. |
| `timeMode` | View options → Timestamps | `relative`, `absolute` | `relative` | Last-activity formatting. |
| `contextWarningPercent` | My Plugins → Settings (no board control) | Integer `1`–`100` | `80` | Warning tone, context attention, and Needs attention threshold. |
| `version` | Stored record only | `1` | `1` | Settings format version. Unknown versions are rejected. |

The search text and the 10-minute stale threshold are not persisted; the 60-card page size is a layout constant.

### Editing or resetting stored preferences

Open the browser's developer console on the Harness page. To change a value, merge it into the complete record and reload. Starting from the defaults keeps the record valid on a browser that has never saved preferences:

```js
const key = 'dsh-kanban:settings'
const defaults = {
  version: 1, manual: {}, workspace: '', status: '', presetModel: '',
  activeOnly: false, includeArchived: false, hideBlank: false, groupByWorkspace: false,
  sort: 'recent', density: 'comfortable', timeMode: 'relative',
  contextWarningPercent: 80,
}
const settings = { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? '{}') }
settings.contextWarningPercent = 70
localStorage.setItem(key, JSON.stringify(settings))
location.reload()
```

A complete default record for reference:

```json
{
  "version": 1,
  "manual": {},
  "workspace": "",
  "status": "",
  "presetModel": "",
  "activeOnly": false,
  "includeArchived": false,
  "hideBlank": false,
  "groupByWorkspace": false,
  "sort": "recent",
  "density": "comfortable",
  "timeMode": "relative",
  "contextWarningPercent": 80
}
```

To reset every board preference, remove the key and reload:

```js
localStorage.removeItem('dsh-kanban:settings')
location.reload()
```

Manual placements for sessions that no longer exist are harmless; they are ignored and can be removed from the record.

## Development

### Setup

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

`pnpm test` reads the built client artifact, so on a clean checkout build before testing. The test suite enforces `typecheck`, build, and test in CI as separate steps.

### Scripts

| Command | What it does |
| --- | --- |
| `pnpm build` | Runs `tsdown`: emits the Host ESM entrances (`lib/index.js`, `lib/index.d.ts`, `lib/version-check.js`, `lib/version-check.d.ts`) and the browser bundle (`lib/client.js` plus source map) wrapped for `window.__ModuleLoader__`. |
| `pnpm typecheck` | Runs `tsc --noEmit`. |
| `pnpm test` | Runs the Vitest suite. Node is the default environment; `.client` specs opt into jsdom. |
| `pnpm exec vitest` | Runs Vitest in watch mode during development. |
| `pnpm exec vitest bench --run tests/runtime.bench.ts` | Measures runtime publication with 1,000 sessions and 20 active agents; excludes React rendering and network delivery. |
| `pnpm pack:check` | Packs the publishable tarball into `.artifacts/`. |
| `pnpm prepare` | Runs the build automatically; this is also what git-based installs execute. |

### Project layout

```text
src/
├── index.ts              Host half: settings schema + owner-only version route
├── manifest.ts           Shared package name, repository URL, version endpoint
├── version-check.ts      Dependency-free npm dist-tag probe and semver compare
├── settings.ts           Shared settings types, defaults, decoder
├── settings-schema.ts    Host validation schema (Schemastery)
└── client/
    ├── index.ts          Client entry: shell + My Plugins slot registrations
    ├── KanbanBoard.tsx   Board page, cards, columns, filters, New task dialog
    ├── settings-panel.tsx My Plugins Settings tab over the local settings scope
    ├── version-info.tsx  Latest release rail card and react-dom portal
    ├── board.ts          Pure projection, filtering, sorting, statistics
    ├── runtime.ts        Per-session lifecycle subscriptions
    ├── completion.ts    Observed turn boundaries for catch-up and durations
    ├── local-settings.ts Browser-local settings scope
    ├── AgentTree.tsx     Collapsed totals and expandable hierarchy
    ├── AgentList.tsx     Subagent rows and navigation
    ├── actions.ts        Coalesced task creation
    ├── export.ts         JSON/CSV allowlist export
    ├── locales.ts        English and Chinese dictionaries
    ├── styles.ts         Theme-token stylesheet
    ├── icons.tsx         Vendored Harness-style icons
    └── PanelIcon.tsx     Sidebar mark and attention count
tests/                    Vitest specs, jsdom component tests, runtime bench
cordis.patch.yml          Bundle patch: inserts the Host plugin row
```

`package.json` declares `dsh.bundle.patch`, which makes the package a bundle, and `dsh.client`, which declares the Web client bundle and its injected services. `lib/` is generated and not committed.

### How it works

- **No second task store.** `board.ts` projects cards from the authoritative Session list, Workspace snapshot, pending-interaction status, per-session runtime faces, and optional projections (goal, model, token usage, context pressure). It never writes those facts.
- **Three shell contributions and two plugin-page contributions.** The client registers a `sidebar.panellist` item (the checklist icon), its matching `sidebar.panellist.trailing` attention count, and a `main` page (the board). The count sits at the end of the expanded row and shows as a dot in the collapsed rail, so it never covers the glyph. The page renders in the shell's slot site rather than covering the shell, so sidebar and shell navigation remain available. On the plugin page it adds `plugins.bundle.config` (the Settings tab) and `plugins.bundle.settings` (the rail version card).
- **One owner-only version route, no polling.** All mutations reuse existing authenticated Harness services: session create/retain/rename/prompt/cancel, `uiWorkspace` navigation, workspace archive, agent-preset selection, and session refresh. The Host adds the best-effort settings registration and `GET /ds-kanban/version` for the release card; the card fetches it on mount and on **Check again**, and nothing polls.
- **Harness 0.2.2 surfaces.** Session selection goes through `uiWorkspace`, a newly created Session is retained while the create flow configures it, agent catalogs come from projection values, queue length comes from pending submissions, and context/step metrics fall back to per-Session projection snapshots. Legacy host generations still use their parent-addressed catalog map and retain/queue fields.
- **Lifecycle-owned resources.** Session subscriptions, slot registrations, locale dictionaries, and the injected stylesheet are removed when the plugin scope is disposed; component subscriptions release their settings listeners.
- **Pure, memo-friendly projection.** Runtime callbacks suppress unchanged values, immutable snapshots keep unaffected entries, and unchanged cards retain object identity so memoized cards skip unrelated updates.
- **Single client artifact.** The browser bundle is CommonJS wrapped for the Harness module loader. Its runtime externals are `react`, `react/jsx-runtime`, `react-dom` (for the rail portal), and `@deepseek-ai/dsh-client-store`, and a test asserts that set so accidental externals fail CI.

See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the ownership and data-flow notes and [`SECURITY.md`](SECURITY.md) for the threat summary.

### Tests

The suite covers projection and column precedence, filtering and sorting, statistics, settings decoding and schema registration, runtime subscription identity and disposal, task creation, export shape and locale completeness, keyboard and focus behaviour, panel attention counts, agent trees, supervision states, semver comparison and the cached npm probe, the owner-only version route, the My Plugins Settings tab over the real preferences record, and the rail card's portal, version states and refresh. The browser-bundle test reads `lib/client.js` and rejects removed or unexpected module references.

### Releases

Development happens on `main`. Releases are tagged `vX.Y.Z`; the `release.yml` workflow runs the checks, packs the tarball, attaches it to the GitHub Release, and publishes the same version to npm through trusted publishing with a SLSA provenance attestation. This requires the `NPM_PUBLISH` repository variable and the npm trusted-publisher configuration for `release.yml` to stay in place. The `ci.yml` workflow runs typecheck, build, test, and a pack smoke test on pushes and pull requests. Both workflows use the Node 24 action releases, so self-hosted Actions runners must be `2.327.1` or newer; GitHub-hosted runners already meet that floor.

When adapting to a newer Harness release, update the `@deepseek-ai/dsh-*` development dependencies to the target snapshot, re-run typecheck/build/test, exercise the board live, and release the result as a new version.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| No **DS Kanban** entry in the sidebar | Package not installed in the active profile, Host not restarted, or the bundle row failed to load. | Confirm the profile with `dsh plugin --profile <profile> why dsh-ds-kanban`, restart the profile, and check Host startup output for a failed bundle row. |
| Sidebar entry exists but the page is blank | Stale client bundle, or a Harness client API mismatch. | Reinstall the matching release tarball, restart, and check the browser console for a module-loader error. |
| Preferences reset after a reload or restart | Browser storage is blocked, or the Harness UI is served from a different origin/port than before. | The board shows the memory-only warning when storage is blocked. Allow `localStorage` for the Harness origin, or open the board from the same URL you used previously. |
| **Disconnected — showing the last received task state.** | The Harness connection dropped. | The board keeps the last snapshots while the connection loop reconnects; select **Refresh tasks** after recovery. |
| Filters, archive, cancel, copy, or refresh fail | The connection dropped or the operation was rejected. | Read the inline error banner, reconnect, and retry. |
| Tasks seem missing | Filters, workspace selection, **Active only**, **Include archived**, or **Hide tasks that never started** hide them. | Clear filters, choose **All statuses** / **All workspaces**, and turn off the hide options. |
| A column shows fewer cards than exist | Columns page at 60 cards. | Use **Show more**; filters and statistics already cover all matching cards. |
| A metric or action is missing | Harness does not expose that data or operation. | See [Limitations and unsupported data](#limitations-and-unsupported-data). Unsupported values are omitted, never synthesized. |
| New task reports an error but a task appeared | Session creation succeeded and a later step failed. | Open the created session and finish setup (preset, title, or prompt) there. |
| Agent hierarchy is one level deep | Harness `0.2.x` publishes direct child catalogs only. | Expected. Deeper rows appear only on hosts that expose nested catalogs. |
| Client loader failure after an upgrade | Built artifact and installed version do not match. | Install the matching release tarball and restart; for source installs run `pnpm build` and `pnpm test`. |

## Security and privacy

The plugin creates no WebSocket endpoint, starts no server, runs no shell command supplied by the browser, and emits no telemetry. Its only HTTP endpoint is the owner-authenticated `GET /ds-kanban/version`, which asks the npm registry for a package's `latest` dist-tag and returns the version comparison; it sends no session or profile data. It reads list summaries and lightweight lifecycle/projection state — including goal objectives and blocker explanations when present — but does not request message content, prompts, transcripts, credentials, attachment bytes, tool-result payloads, or workspace files. Exports use a fixed summary allowlist; goal text is shown locally and excluded from exports. Archive and cancellation require explicit confirmation, and the plugin exposes no delete operation. Lifecycle disposal removes registrations, subscriptions, dictionaries, and the injected stylesheet.

See [`SECURITY.md`](SECURITY.md) for the full threat and data summary.

## Limitations and unsupported data

- **Harness API gaps.** The current client APIs do not expose authoritative cost, task start/runtime history, durable completion timestamps, tool-call totals, Git branch/worktree, changed-file counts, short final-result summaries, pin/unpin, or unarchive. DS Kanban therefore offers no cost or runtime sort and omits those metrics rather than synthesizing them.
- **Completion count.** The completed statistic counts Goal complete cards under the active filters; it is not a daily completion count.
- **Observed completion times.** Harness exposes no durable "agent finished at" timestamp. The catch-up rail's order, elapsed times, and turn durations are observations of this client while it runs: they are not stored, do not survive a restart, and never claim a finish the client did not see — a turn bounded by a disconnect or a restart simply has no observed window.
- **Archive is one-way** in the supported client API. Archived tasks stay visible only with **Include archived**.
- **Top-level scope.** The board projects top-level sessions. Child agent rows are excluded from filters, totals, and exports.
- **Direct subagents only on 0.2.x.** Current Harness publishes direct child catalogs, so deeper ancestry is not shown.
- **Fixed policy constants.** A running card becomes stale after 10 minutes without activity, and columns page at 60 cards.
- **No polling.** The board updates from live subscriptions and the reconnect loop. One display-only timer re-renders relative timestamps and the stale threshold every minute; it performs no I/O or background refresh.
- **Model label.** A card shows the *next* model selection, which is not necessarily the model that served the previous request.
- **Goal semantics.** An active goal does not prove automatic continuation is armed, and Goal complete is not editorial acceptance.
- **Preferences** are browser-local and not synced with the Harness profile or across machines.
- **No approval authority.** Attention actions navigate; approvals and answers remain with the owning Harness interaction.
- **Limited task controls.** There is no delete, retry, or re-run control; archiving is the only way to retire a task.

## Model experience

None. DS Kanban is an operator-facing client projection. It adds no model-visible tools, prompt content, or request inputs.

## Contributing

Issues and pull requests are welcome at [github.com/Stijnus/dsh-ds-kanban](https://github.com/Stijnus/dsh-ds-kanban). Before opening a pull request:

```bash
pnpm install
pnpm typecheck
pnpm build
pnpm test
```

Keep changes compatible with the Harness Web `0.2.x` client surface, include tests for behaviour changes, and describe the Harness version you verified against. Report defects with the Harness version, plugin version, browser, reproduction steps, and any console output.

## More DSH plugins by Stijnus

Install any of these the same way: `dsh plugin add <name>`.

| Plugin | What it does |
| --- | --- |
| [`dsh-composer-predictions`](https://github.com/Stijnus/dsh-composer-predictions) | Tab autocomplete in the composer: next-message ghost text, inline draft continuation, candidate cycling. |
| [`dsh-composer-snippets`](https://github.com/Stijnus/dsh-composer-snippets) | Reusable prompt, command and example snippets, inserted from the `/` menu or a trigger word. |
| [`dsh-prompt-rewrite`](https://github.com/Stijnus/dsh-prompt-rewrite) | Rewrites the composer draft into a structured prompt, with a preview before it replaces anything. |
| [`dsh-workspace-studio`](https://github.com/Stijnus/dsh-workspace-studio) | Collapsible sidebar sections, a background AI organizer, and conversation moves between workspaces. |
| [`dsh-workspace-status`](https://github.com/Stijnus/dsh-workspace-status) | Status marks on workspace rows, a pinned-conversation section, and pinned-only notifications. |
| [`dsh-skills-studio`](https://github.com/Stijnus/dsh-skills-studio) | A Skills page in Settings: inspect what the registry serves, install, edit and validate `SKILL.md` files. |
| [`dsh-rev-eng`](https://github.com/Stijnus/dsh-rev-eng) | The REA and BAMA agent skill packs for reverse engineering apps and building native Mac apps. |
| [`dsh-moodboard`](https://github.com/Stijnus/dsh-moodboard) | Visual reference boards and pinned style guides the agent reads before it generates or restyles UI. |
| [`dsh-ds-kanban`](https://github.com/Stijnus/dsh-ds-kanban) | A live Kanban board over the sessions, goals and subagents Harness already tracks. |
| [`dsh-local-router`](https://github.com/Stijnus/dsh-local-router) | Local-first provider routing: cloud by default, a local model only when a rule matches. |

## License

[MIT](LICENSE) © 2026 Stijnus
