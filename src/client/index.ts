/** Browser half of DS Kanban: shell contributions over existing Client services. */
import { createElement as h } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ISessions } from '@deepseek-ai/dsh-api-session-controller/client'
import type { IWorkspaces } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { ConnectionHandle } from '@deepseek-ai/dsh-client-connection/client'
import type { BoundActions } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import { TaskCreator, archiveSession, cancelSession, fetchPresets } from './actions.ts'
import type { KanbanInjected, PresetOption, SessionNavigator } from './contracts.ts'
import { KanbanBoard } from './KanbanBoard.tsx'
import { PanelCount, PanelIcon } from './PanelIcon.tsx'
import { en, zh, type KanbanKey } from './locales.ts'
import { createRuntimeSource } from './runtime.ts'
import { createCompletionSource } from './completion.ts'
import { createKanbanViewStore } from './store.ts'
import { createKanbanSettingsScope } from './local-settings.ts'
import { KanbanSettingsPanel } from './settings-panel.tsx'
import { styles } from './styles.ts'
import { VersionRail } from './version-info.tsx'
import { PACKAGE_NAME } from '../manifest.ts'
import { DEFAULT_SETTINGS, type ManualColumn } from '../settings.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** DS Kanban board and action copy. */
    dsKanban: KanbanKey
  }
}

/** Services the browser plugin consumes. */
export const inject = [
  'slots', 'sessions', 'workspaces', 'locale', 'connection', 'remote',
  'remote:agentPresets', 'uiWorkspace',
]

/**
 * Register the board page, its panel-list icon, dictionaries, styles, and live sources.
 * @param ctx - Client root Context.
 */
export function apply(ctx: Context): void {
  const sessions = ctx.get('sessions') as ISessions
  const workspaces = ctx.get('workspaces') as IWorkspaces
  const connection = ctx.get('connection') as ConnectionHandle
  // DSH 0.2.x moved Session selection out of the Session controller; the
  // workspace UI service owns opening a Session or a subagent child.
  const uiWorkspace = ctx.get('uiWorkspace') as unknown as SessionNavigator
  const settings = createKanbanSettingsScope()
  const remote = ctx.remote
  const runtime = createRuntimeSource(sessions)
  const completions = createCompletionSource(sessions.list, Date.now, connection.generation, () => sessions.refresh())
  const viewStore = createKanbanViewStore()
  type ViewActions = BoundActions<typeof viewStore>
  const creator = new TaskCreator({ sessions, agentPresets: remote.agentPresets, openSession: target => uiWorkspace.openSession(target) })

  ctx.effect(() => () => { runtime.dispose() }, 'ds-kanban: runtime subscriptions')
  ctx.effect(() => () => { completions.dispose() }, 'ds-kanban: completion journal')
  ctx.effect(() => ctx.locale.register('dsKanban', { en, zh }), 'ds-kanban: dictionaries')
  const t = ctx.locale.bind('dsKanban')
  ctx.effect(() => {
    const tag = document.createElement('style')
    tag.dataset.plugin = 'ds-kanban'
    tag.textContent = styles
    document.head.appendChild(tag)
    return () => { tag.remove() }
  }, 'ds-kanban: styles')

  const setSetting: KanbanInjected['setSetting'] = async (field, value) => {
    await settings.set(field, value)
  }
  const setManual = async (sessionId: Parameters<KanbanInjected['setManual']>[0], column: ManualColumn): Promise<void> => {
    const current = settings.getSnapshot().value ?? DEFAULT_SETTINGS
    const list = sessions.list.getSnapshot()
    const base: Record<string, ManualColumn> = list.phase === 'ready'
      ? Object.fromEntries(Object.entries(current.manual).filter(([id]) => list.byId[id as typeof sessionId] !== undefined))
      : { ...current.manual }
    await settings.set('manual', { ...base, [sessionId]: column })
  }
  const listPresets = (): Promise<readonly PresetOption[]> => fetchPresets(remote.agentPresets)

  const injected = (viewActions: ViewActions): KanbanInjected => {
    return {
      hooks: {
        runtime,
        completions,
        connectionGeneration: connection.generation,
        kanbanSettings: settings,
      },
      openTask: (sessionId) => {
        uiWorkspace.openSession(sessionId)
        viewActions.close()
      },
      // Harness 0.2.x selects a child through the workspace navigator; the
      // Session controller no longer exposes an open verb.
      openSubagent: address => {
        uiWorkspace.openSession(address)
        viewActions.close()
      },
      // 0.2.x already publishes each Session's subagent catalog through its
      // projections, so there is no catalog to open and nothing to release.
      setSubagentCatalogOpen: () => {},
      // Refresh per-Session projections (including subagentCatalog) on 0.2.x+,
      // falling back to a full list refresh on older hosts.
      refreshSubagents: async (sessionId) => {
        const refreshable = sessions as unknown as {
          refreshProjections?: (id: typeof sessionId) => Promise<void>
        }
        if (typeof refreshable.refreshProjections === 'function') {
          await refreshable.refreshProjections.call(sessions, sessionId)
          return
        }
        await sessions.refresh()
      },
      refresh: () => sessions.refresh(),
      archiveTask: async (sessionId, options) => {
        await archiveSession(uiWorkspace, workspaces, sessionId, options)
      },
      cancelTask: async (sessionId) => {
        await cancelSession(sessions, sessionId)
      },
      copyTaskId: async (sessionId) => { await navigator.clipboard.writeText(sessionId) },
      createTask: async (input) => {
        const sessionId = await creator.create(input)
        viewActions.close()
        return sessionId
      },
      listPresets,
      setSetting,
      setManual,
    }
  }

  // Harness 0.2.x exposes a `main` page slot that the vendored 0.1.2-alpha
  // typings do not declare. Its composed prop kit (store, injected face,
  // hooks, locale and slot hooks) matches what root-scope slots receive, so
  // register through a narrow cast instead of forking the component contract.
  type UnlistedSlot = {
    inject(name: string, factory: () => () => void): void
    register(meta: Record<string, unknown>, component: unknown): () => void
  }
  const unlisted = ctx.slots as unknown as UnlistedSlot

  unlisted.inject('main', () => unlisted.register({
    name: 'main',
    key: 'ds-kanban',
    store: viewStore,
    locale: 'dsKanban',
    inject: injected,
  }, KanbanBoard))

  unlisted.inject('sidebar.panellist', () => unlisted.register({
    name: 'sidebar.panellist',
    id: 'ds-kanban',
    order: 25,
    label: () => t('title'),
    locale: 'dsKanban',
  }, PanelIcon))

  // The count belongs in the row's trailing slot, as the sidebar's slot
  // contract prescribes for counts; an icon overlay would cover the glyph.
  unlisted.inject('sidebar.panellist.trailing', () => unlisted.register({
    name: 'sidebar.panellist.trailing',
    id: 'ds-kanban',
    locale: 'dsKanban',
    inject: () => ({ hooks: { runtime, kanbanSettings: settings } }),
  }, PanelCount))

  // My Plugins -> DS Kanban -> Settings: reuse the browser-local preferences
  // the board edits instead of keeping a second record.
  unlisted.inject('plugins.bundle.config', () => unlisted.register({
    name: 'plugins.bundle.config',
    key: PACKAGE_NAME,
  }, (props: { view?: string } | undefined) => props?.view === 'summary'
    ? h('span', null, t('settingsSummary'))
    : h(KanbanSettingsPanel, { t, settings, workspaces: workspaces.list })))

  // The plugin page owns the right-hand version rail but declares no slot
  // inside it; VersionRail appends the release card below the native facts.
  unlisted.inject('plugins.bundle.settings', () => unlisted.register({
    name: 'plugins.bundle.settings',
    id: 'ds-kanban-version',
    order: 60,
    label: () => t('versionTitle'),
  }, (props: { subject?: { pkg?: { name?: string } } } | undefined) => (
    props?.subject?.pkg?.name === PACKAGE_NAME ? h(VersionRail, { t }) : null
  )))
}
