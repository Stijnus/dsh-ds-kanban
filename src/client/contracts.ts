/** Slot and injected contracts for DS Kanban's two shell contributions. */
import type { ConnectionGenerationState } from '@deepseek-ai/dsh-client-connection/client'
import type { HostObservable, PropsHooks, PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots'
import type { KanbanSettingsScope } from './local-settings.ts'
import type { SessionStatusSnapshot } from './board.ts'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { ISessions } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { KanbanSettings, ManualColumn } from '../settings.ts'
import type { RuntimeSnapshot } from './board.ts'
import type { NewTaskInput, PresetOption } from './actions.ts'
import type { createKanbanViewStore } from './store.ts'

export type { PresetOption } from './actions.ts'

export type KanbanHooks = {
  runtime: HostObservable<RuntimeSnapshot>
  connectionGeneration: ConnectionGenerationState
  kanbanSettings: KanbanSettingsScope
}

export interface KanbanInjected {
  hooks: KanbanHooks
  openTask: (sessionId: SessionId) => void
  openSubagent: ISessions['openSubagent']
  setSubagentCatalogOpen: ISessions['setSubagentCatalogOpen']
  refreshSubagents: ISessions['refreshSubagents']
  refresh: () => Promise<void>
  archiveTask: (sessionId: SessionId) => Promise<void>
  cancelTask: (sessionId: SessionId) => Promise<void>
  copyTaskId: (sessionId: SessionId) => Promise<void>
  createTask: (input: NewTaskInput) => Promise<SessionId>
  listPresets: () => Promise<readonly PresetOption[]>
  setSetting: <K extends keyof KanbanSettings>(field: K, value: KanbanSettings[K]) => Promise<void>
  setManual: (sessionId: SessionId, column: ManualColumn) => Promise<void>
}

/**
 * Harness 0.2.x replaced the alpha `useSessionPendingInteraction` prop with
 * `useSessionStatus`, whose per-Session rows carry `pendingInteraction`. The
 * vendored alpha typings still declare only the old prop, so components reach
 * the live one through this cast rather than forking the slot prop type.
 */
export interface SessionStatusProps {
  useSessionStatus: <T>(select: (snapshot: SessionStatusSnapshot) => T) => T
}

/**
 * The board's composed props. The vendored 0.1.2 typings do not declare the
 * 0.2.x `main` slot, so the root runtime share comes from the shell overlay,
 * whose standard props are the same.
 */
export type KanbanBoardProps = PropsRuntime<'shell.overlay'>
  & PropsStore<ReturnType<typeof createKanbanViewStore>>
  & PropsHooks<KanbanHooks>
  & Omit<KanbanInjected, 'hooks'>
  & PropsLocale<'dsKanban'>

/**
 * Sidebar panel-icon props: the icon owner share plus the hooks, locale, and
 * Session facts the attention badge projects. The vendored 0.1.2 typings omit
 * `sidebar.panellist`, so the root runtime kit comes from the footer slot's
 * structurally compatible standard props.
 */
export type PanelIconProps =
  Pick<PropsRuntime<'sidebar.footer.action'>, 'useSessions' | 'useWorkspaces'>
  & PropsHooks<Pick<KanbanHooks, 'runtime' | 'kanbanSettings'>>
  & PropsLocale<'dsKanban'>
  & { readonly size?: number; readonly active?: boolean }

/** Narrow Workspace form ids without exposing a raw string to Host calls. */
export function workspaceId(value: string): WorkspaceId | undefined {
  return value === '' ? undefined : value as WorkspaceId
}
