/** My Plugins -> DS Kanban -> Settings: the board's durable preferences. */
import { useCallback, useSyncExternalStore } from 'react'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { BOARD_COLUMNS } from './board.ts'
import type { KanbanSettingsScope } from './local-settings.ts'
import type { KanbanTranslate } from './version-info.ts'
import {
  DENSITIES, DEFAULT_SETTINGS, SORT_ORDERS, TIME_MODES,
  type Density, type KanbanSettings, type SortOrder, type TimeMode,
} from '../settings.ts'

/** Observable Workspace-list source used for the workspace filter options. */
export interface WorkspaceListSource {
  getSnapshot(): WorkspaceSnapshot
  subscribe(listener: () => void): () => void
}

const EMPTY_WORKSPACES: WorkspaceSnapshot = {
  phase: 'ready',
  state: 'idle',
  error: null,
  items: [],
  archivedSessionIds: [],
  pinnedSessionIds: [],
}

const EMPTY_WORKSPACE_SOURCE: WorkspaceListSource = {
  getSnapshot: () => EMPTY_WORKSPACES,
  subscribe: () => () => {},
}

/** Selector hook shared by the settings scope and the workspace list. */
function useSnapshot<T>(source: { getSnapshot(): T; subscribe(listener: () => void): () => void }): T {
  const subscribe = useCallback((listener: () => void) => source.subscribe(listener), [source])
  const read = useCallback(() => source.getSnapshot(), [source])
  return useSyncExternalStore(subscribe, read, read)
}

/** Plugin-owned styles for the Settings tab; theme tokens only. */
export const SETTINGS_CSS = [
  '.dsk-settings{display:grid;gap:18px;min-width:0;max-width:720px;padding:4px 0 12px}',
  '.dsk-settings__lead{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
  '.dsk-settings__group{display:grid;gap:10px;min-width:0}',
  '.dsk-settings__group-title{margin:0;font-size:11px;line-height:16px;font-weight:600;letter-spacing:.02em;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}',
  '.dsk-settings__grid{display:grid;gap:10px 18px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));align-items:start}',
  '.dsk-settings__field{display:grid;gap:4px;min-width:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
  '.dsk-settings__field>span{color:var(--dsw-alias-label-secondary)}',
  '.dsk-settings :is(select,input[type="text"],input[type="number"]){box-sizing:border-box;width:100%;min-height:32px;padding:4px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-fill-l3);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px}',
  '.dsk-settings select{color-scheme:light}',
  'body[data-ds-dark-theme] .dsk-settings select{color-scheme:dark}',
  '.dsk-settings :is(select,input,button):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
  '.dsk-settings__checks{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}',
  '.dsk-settings__check{display:flex;align-items:center;gap:8px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);cursor:pointer}',
  '.dsk-settings__check input{box-sizing:border-box;width:16px;height:16px;margin:0;accent-color:var(--dsw-alias-brand-primary)}',
  '.dsk-settings__note{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
  '.dsk-settings__threshold{display:flex;align-items:center;gap:8px}',
  '.dsk-settings__threshold input{width:5.5rem}',
  '.dsk-settings__threshold span{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
].join('')

/** Props passed by the bundle config slot registration in `client/index.ts`. */
export interface KanbanSettingsPanelProps {
  readonly t: KanbanTranslate
  readonly settings: KanbanSettingsScope
  readonly workspaces?: WorkspaceListSource
}

/**
 * Settings tab for the plugin page. It edits the same browser-local record the
 * board's View options write to (`dsh-kanban:settings`), so changes in either
 * place appear in the other immediately.
 */
export function KanbanSettingsPanel({ t, settings, workspaces = EMPTY_WORKSPACE_SOURCE }: KanbanSettingsPanelProps) {
  const snapshot = useSnapshot(settings)
  const workspaceSnapshot = useSnapshot(workspaces)
  const value: KanbanSettings = snapshot.value ?? DEFAULT_SETTINGS
  const workspaceItems = workspaceSnapshot.items
  const hasSelectedWorkspace = value.workspace === ''
    || workspaceItems.some(item => item.workspaceId === value.workspace)

  const set = <K extends keyof KanbanSettings>(field: K, fieldValue: KanbanSettings[K]): void => {
    void settings.set(field, fieldValue).catch(() => {})
  }
  const setThreshold = (raw: string): void => {
    const parsed = Number(raw)
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) return
    if (parsed !== value.contextWarningPercent) set('contextWarningPercent', parsed)
  }

  return <section className="dsk-settings" data-dsk-kanban-settings="true">
    <style>{SETTINGS_CSS}</style>
    <p className="dsk-settings__lead">{t('settings.description')}</p>

    <section className="dsk-settings__group" aria-labelledby="dsk-settings-view">
      <h3 className="dsk-settings__group-title" id="dsk-settings-view">{t('settings.view')}</h3>
      <div className="dsk-settings__grid">
        <label className="dsk-settings__field">
          <span>{t('filters.sort')}</span>
          <select name="sort" value={value.sort} onChange={event => { set('sort', event.target.value as SortOrder) }}>
            {SORT_ORDERS.map(option => <option key={option} value={option}>{t(`sort.${option}`)}</option>)}
          </select>
        </label>
        <label className="dsk-settings__field">
          <span>{t('filters.density')}</span>
          <select name="density" value={value.density} onChange={event => { set('density', event.target.value as Density) }}>
            {DENSITIES.map(option => <option key={option} value={option}>{t(`density.${option}`)}</option>)}
          </select>
        </label>
        <label className="dsk-settings__field">
          <span>{t('filters.time')}</span>
          <select name="timeMode" value={value.timeMode} onChange={event => { set('timeMode', event.target.value as TimeMode) }}>
            {TIME_MODES.map(option => <option key={option} value={option}>{t(`time.${option}`)}</option>)}
          </select>
        </label>
        <label className="dsk-settings__check">
          <input type="checkbox" name="groupByWorkspace" checked={value.groupByWorkspace} onChange={event => { set('groupByWorkspace', event.target.checked) }} />
          <span>{t('filters.groupWorkspace')}</span>
        </label>
      </div>
    </section>

    <section className="dsk-settings__group" aria-labelledby="dsk-settings-filters">
      <h3 className="dsk-settings__group-title" id="dsk-settings-filters">{t('settings.filters')}</h3>
      <div className="dsk-settings__grid">
        <label className="dsk-settings__field">
          <span>{t('filters.workspace')}</span>
          <select name="workspace" value={value.workspace} onChange={event => { set('workspace', event.target.value) }}>
            <option value="">{t('filters.allWorkspaces')}</option>
            {!hasSelectedWorkspace && <option value={value.workspace}>{value.workspace}</option>}
            {workspaceItems.map(item => <option key={item.workspaceId} value={item.workspaceId}>{item.title}</option>)}
          </select>
        </label>
        <label className="dsk-settings__field">
          <span>{t('filters.status')}</span>
          <select name="status" value={value.status} onChange={event => { set('status', event.target.value) }}>
            <option value="">{t('filters.allStatuses')}</option>
            <option value="attention">{t('filters.attention')}</option>
            {BOARD_COLUMNS.map(column => <option key={column} value={column}>{t(`column.${column}`)}</option>)}
          </select>
        </label>
        <label className="dsk-settings__field">
          <span>{t('filters.presetModel')}</span>
          <input type="text" name="presetModel" value={value.presetModel} placeholder={t('filters.allPresetModels')} onChange={event => { set('presetModel', event.target.value) }} />
        </label>
      </div>
      <div className="dsk-settings__checks">
        <label className="dsk-settings__check">
          <input type="checkbox" name="activeOnly" checked={value.activeOnly} onChange={event => { set('activeOnly', event.target.checked) }} />
          <span>{t('filters.activeOnly')}</span>
        </label>
        <label className="dsk-settings__check">
          <input type="checkbox" name="includeArchived" checked={value.includeArchived} onChange={event => { set('includeArchived', event.target.checked) }} />
          <span>{t('filters.includeArchived')}</span>
        </label>
        <label className="dsk-settings__check">
          <input type="checkbox" name="hideBlank" checked={value.hideBlank} onChange={event => { set('hideBlank', event.target.checked) }} />
          <span>{t('filters.hideBlank')}</span>
        </label>
      </div>
    </section>

    <section className="dsk-settings__group" aria-labelledby="dsk-settings-attention">
      <h3 className="dsk-settings__group-title" id="dsk-settings-attention">{t('settings.attention')}</h3>
      <label className="dsk-settings__field">
        <span>{t('settings.threshold')}</span>
        <span className="dsk-settings__threshold">
          <input type="number" name="contextWarningPercent" min={1} max={100} step={1} value={value.contextWarningPercent} onChange={event => { setThreshold(event.target.value) }} />
          <span aria-hidden="true">%</span>
        </span>
      </label>
    </section>

    <p className="dsk-settings__note" role="status">{snapshot.mode === 'memory' ? t('persistence.memory') : t('settings.saved')}</p>
  </section>
}
