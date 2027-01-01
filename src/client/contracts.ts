/** Slot and injected contracts for DS Kanban's two shell contributions. */
import type { ConnectionGenerationState } from '@deepseek-ai/dsh-client-connection/client'
import type { HostObservable, PropsHooks, PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots'
import type { KanbanSettingsScope } from './local-settings.ts'
import type { SessionStatusSnapshot } from './board.ts'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { KanbanSettings, ManualColumn } from '../settings.ts'
import type { CompletionSnapshot } from './completion.ts'
import type { RuntimeSnapshot } from './board.ts'
import type { NewTaskInput, PresetOption } from './actions.ts'
import type { createKanbanViewStore } from './store.ts'

export type { PresetOption } from './actions.ts'

/** Durable direct-parent browsing address accepted by the DSH 0.2.x UiWorkspace service. */
export interface SubagentAddress {
  readonly parentSessionId: SessionId
  readonly childSessionId: SessionId
  readonly mode: 'one-shot' | 'continuable' | 'unknown'
}

/**
 * Session navigation surface of the installed 0.2.x runtime (`ctx.uiWorkspace`).
 * DSH 0.2.x removed the Session controller's `open`/`openSubagent` verbs; the
 * workspace UI service is the supported way to select a Session or child.
 */
export interface SessionNavigator {
  openSession(target: SessionId | SubagentAddress): void
  archiveSession?: (sessionId: SessionId, options?: { readonly stopActivity?: boolean }) => Promise<void>
}

export type KanbanHooks = {
  runtime: HostObservable<RuntimeSnapshot>
  completions: HostObservable<CompletionSnapshot>
  connectionGeneration: ConnectionGenerationState
  kanbanSettings: KanbanSettingsScope
}

export interface KanbanInjected {
  hooks: KanbanHooks
  openTask: (sessionId: SessionId) => void
  openSubagent: (address: SubagentAddress) => void
  setSubagentCatalogOpen: (sessionId: SessionId, open: boolean) => void
  refreshSubagents: (sessionId: SessionId) => Promise<void>
  refresh: () => Promise<void>
  archiveTask: (sessionId: SessionId, options?: { readonly stopActivity?: boolean }) => Promise<void>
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

/** Sidebar panel-icon props: the icon owner share. */
export type PanelIconProps = {
  readonly size?: number
  readonly active?: boolean
}

/**
 * Sidebar panel-trailing props: the row state plus the hooks, locale, and
 * Session facts the attention count projects. The vendored 0.1.2 typings omit
 * `sidebar.panellist.trailing`, so the root runtime kit comes from the footer
 * slot's structurally compatible standard props.
 */
export type PanelCountProps =
  Pick<PropsRuntime<'sidebar.footer.action'>, 'useSessions' | 'useWorkspaces'>
  & PropsHooks<Pick<KanbanHooks, 'runtime' | 'kanbanSettings'>>
  & PropsLocale<'dsKanban'>
  & { readonly wide?: boolean; readonly active?: boolean }

/** Narrow Workspace form ids without exposing a raw string to Host calls. */
export function workspaceId(value: string): WorkspaceId | undefined {
  return value === '' ? undefined : value as WorkspaceId
}
