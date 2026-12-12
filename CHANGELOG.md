# Changelog

All notable changes to this plugin are documented in this file.

## 0.4.0 — 2026-12-12

### Added

- A **Catch up on finished agents** rail above the columns lists every conversation whose agent stopped while it was not the open conversation, newest finish first, with its workspace, the preset and model that worked it, its direct-subagent count, and the last turn's duration. Selecting a row opens that conversation, which is what clears the reminder.
- A plugin-scoped observation journal records when each Session stopped and started from the Session list's authoritative `running` flag, so the board can order finishes and show turn durations that Harness publishes no timestamp for. It never fabricates a boundary it did not witness and is discarded with the plugin scope.
- **Recently finished** sort order, which orders every column by observed finish time and falls back to prompt time.

### Fixed

- Card timestamps no longer call the last human prompt "last activity". A card now reads **Working now**, **Finished …** for an observed stop, or **Last prompt …** otherwise, and a **Finished · review** badge marks the unread completions the rail lists.
- An observed turn duration appears on the card and in the rail when both bounds are known.

### Documentation

- README, README.zh, and ARCHITECTURE describe the catch-up rail, the observed-versus-durable timestamp distinction, and the new sort order.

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
