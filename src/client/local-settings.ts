/**
 * Browser-local settings scope for the Kanban board.
 *
 * Harness 0.1.2-alpha exposed a client `settingsScope` service whose
 * `bind({ namespace, decode })` mirrored the Host settings provider. Harness
 * 0.2.x removed that service: no client service offers the binding any more,
 * so a plugin that injected it never activates (`pending (waiting for service:
 * settingsScope)`), which is why the board never appeared.
 *
 * The Host half still registers the `ds-kanban` namespace, but reading it from
 * the browser needs a Host remote API this port does not add yet. Until then
 * the same decoded record lives in `localStorage`, so preferences survive a
 * reload. `mode` is `memory` only when storage is unavailable — the board's
 * badge means "these preferences will not persist", which stays accurate.
 */
import { DEFAULT_SETTINGS, SETTINGS_VERSION, decodeSettings, type KanbanSettings } from '../settings.ts'

/** Observes the current preferences; `mode` drives the persistence badge. */
export interface SettingsSnapshot {
  readonly value: KanbanSettings
  readonly mode: 'host' | 'memory'
}

/** Minimal observable settings scope the slot hooks and the board consume. */
export interface KanbanSettingsScope {
  getSnapshot(): SettingsSnapshot
  subscribe(listener: () => void): () => void
  set<K extends keyof KanbanSettings>(field: K, value: KanbanSettings[K]): Promise<void>
}

const STORAGE_KEY = 'dsh-kanban:settings'

/** Resolve usable localStorage, or undefined when the browser denies it. */
function openStorage(): Storage | undefined {
  try {
    const store = globalThis.localStorage
    if (store === undefined) return undefined
    const probe = `${STORAGE_KEY}:probe`
    store.setItem(probe, '1')
    store.removeItem(probe)
    return store
  } catch {
    return undefined
  }
}

/** Read the persisted record, falling back to the defaults on any corruption. */
function readStored(store: Storage | undefined): KanbanSettings {
  if (store === undefined) return DEFAULT_SETTINGS
  try {
    const raw = store.getItem(STORAGE_KEY)
    if (raw === null) return DEFAULT_SETTINGS
    return decodeSettings(JSON.parse(raw) as unknown) ?? DEFAULT_SETTINGS
  } catch {
    return DEFAULT_SETTINGS
  }
}

/**
 * Build one observable settings scope shared by the sidebar action and the board.
 * @returns settings scope with browser-local persistence.
 */
export function createKanbanSettingsScope(): KanbanSettingsScope {
  const store = openStorage()
  const listeners = new Set<() => void>()
  let snapshot: SettingsSnapshot = {
    value: readStored(store),
    mode: store === undefined ? 'memory' : 'host',
  }

  const notify = (): void => {
    for (const listener of [...listeners]) listener()
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async set(field, value) {
      snapshot = { ...snapshot, value: { ...snapshot.value, [field]: value, version: SETTINGS_VERSION } }
      if (store !== undefined) {
        try {
          store.setItem(STORAGE_KEY, JSON.stringify(snapshot.value))
        } catch {
          snapshot = { ...snapshot, mode: 'memory' }
        }
      }
      notify()
    },
  }
}
