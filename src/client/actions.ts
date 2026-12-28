/** Safe task-creation coordinator over supported Harness Client services. */
import type { ISessions } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { AgentPresetRoster } from '@deepseek-ai/dsh-agent-preset-registry/types'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

export interface NewTaskInput {
  readonly workspaceId?: WorkspaceId
  readonly preset?: string
  readonly title?: string
  readonly prompt: string
}

/** One healthy preset offered by the new-task form. */
export interface PresetOption {
  readonly id: string
  readonly name?: string
}

/**
 * The agentPresets Remote surface the board reads. The real generated Remote
 * result is structurally assignable; this narrows it to the fields the form uses.
 */
export type AgentPresetsListResult =
  | { readonly ok: true; readonly value: AgentPresetRoster }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } }

/**
 * Read the healthy preset roster for the new-task form.
 * @param remote - the agentPresets Remote method the board uses.
 * @returns selectable presets, treating an unavailable Remote as an empty list.
 */
export async function fetchPresets(remote: { list(): Promise<AgentPresetsListResult> }): Promise<readonly PresetOption[]> {
  const result = await remote.list()
  if (!result.ok) {
    // The 0.2.x gateway prefixes local invocations with 'gateway/'.
    if (result.error.code === 'invocation-unavailable' || result.error.code === 'gateway/invocation-unavailable') return []
    throw new Error(result.error.message)
  }
  return result.value.presets.flatMap(preset => preset.broken === undefined
    ? [{ id: preset.id, ...(preset.name === undefined ? {} : { name: preset.name }) }]
    : [])
}

export interface AgentPresetRemote {
  select(sessionId: SessionId, preset: string): Promise<
    | { ok: true; value: string }
    | { ok: false; error: { message: string } }
  >
}

/** The 0.2.x retain face TaskCreator needs because `create()` no longer retains the new Session. */
interface RetainCapable {
  retain(target: SessionId, options: { source: string }): {
    readonly ready: Promise<{ readonly session: SessionFaceLike }>
    release(): void
  }
}

/** The only Session verbs the create/cancel flows use. */
interface SessionFaceLike {
  rename(title: string): Promise<{ ok: true; value: unknown } | { ok: false; error: { message: string } }>
  prompt(content: { type: 'text'; text: string }[], mode: 'queue'): Promise<{ ok: true; value: unknown } | { ok: false; error: { message: string } }>
  cancel(): Promise<{ ok: true; value: unknown } | { ok: false; error: { message: string } }>
}

/**
 * Stop the active turn for a Session, retaining it temporarily on DSH 0.2.x+
 * when it is not already retained by the open conversation view.
 * @param sessions - Client Sessions service.
 * @param sessionId - Session whose active turn should be cancelled.
 */
export async function cancelSession(sessions: ISessions, sessionId: SessionId): Promise<void> {
  const existing = sessions.binding(sessionId)?.session as SessionFaceLike | undefined
  if (existing !== undefined) {
    const result = await existing.cancel()
    if (!result.ok) throw new Error(result.error.message)
    return
  }
  const retainable = sessions as unknown as Partial<RetainCapable>
  if (typeof retainable.retain !== 'function') {
    throw new Error(`unknown task "${String(sessionId)}"`)
  }
  const reference = retainable.retain.call(sessions, sessionId, { source: 'dsKanban' })
  try {
    const session = (await reference.ready).session as SessionFaceLike | undefined
    if (session === undefined) throw new Error(`unknown task "${String(sessionId)}"`)
    const result = await session.cancel()
    if (!result.ok) throw new Error(result.error.message)
  } finally {
    reference.release()
  }
}

/**
 * Archive a Session through the Workspace UI service when available so an open
 * main conversation is cleared too, falling back to the Workspace controller.
 */
export async function archiveSession(
  uiWorkspace: { archiveSession?: (sessionId: SessionId, options?: { readonly stopActivity?: boolean }) => Promise<void> },
  workspaces: { archiveSession(sessionId: SessionId, options?: { readonly stopActivity?: boolean }): Promise<void> },
  sessionId: SessionId,
  options?: { readonly stopActivity?: boolean },
): Promise<void> {
  if (typeof uiWorkspace.archiveSession === 'function') {
    await uiWorkspace.archiveSession(sessionId, options)
    return
  }
  await workspaces.archiveSession(sessionId, options)
}

/** A single task-creation operation's dependencies. */
export interface TaskCreationDeps {
  readonly sessions: ISessions
  readonly agentPresets: AgentPresetRemote
  /** Select the created Session through the runtime's navigation service. */
  readonly openSession: (target: SessionId) => void
}

/**
 * Coalesce duplicate form submissions while one supported create flow is active.
 * A failed post-create title, preset, or prompt step leaves the real blank task visible for recovery.
 */
export class TaskCreator {
  private inFlight: Promise<SessionId> | undefined

  /** @param deps - existing Session service and preset Remote. */
  constructor(private readonly deps: TaskCreationDeps) {}

  /**
   * Create, configure, prompt, and open one real Harness task.
   * @param input - selected Workspace, optional preset/title, and initial prompt.
   * @returns created Session identity.
   */
  create(input: NewTaskInput): Promise<SessionId> {
    if (this.inFlight !== undefined) return this.inFlight
    const operation = this.perform(input)
    this.inFlight = operation
    void operation.finally(() => {
      if (this.inFlight === operation) this.inFlight = undefined
    }).catch(() => {})
    return operation
  }

  private async perform(input: NewTaskInput): Promise<SessionId> {
    const sessionId = await this.deps.sessions.create(
      input.workspaceId === undefined ? {} : { workspaceId: input.workspaceId },
    )
    // DSH 0.2.x `create()` returns after the Host catalogues the Session but
    // does not retain it, so `binding()` is undefined until the caller holds
    // a reference. Retain when the service exposes that verb (0.2.x); alpha
    // hosts created an addressable binding directly.
    const retainable = this.deps.sessions as unknown as Partial<RetainCapable>
    const reference = typeof retainable.retain === 'function'
      ? retainable.retain.call(this.deps.sessions, sessionId, { source: 'dsKanban' })
      : undefined
    try {
      const session = (reference === undefined
        ? this.deps.sessions.binding(sessionId)?.session
        : (await reference.ready).session) as SessionFaceLike | undefined
      if (session === undefined) throw new Error(`created task "${String(sessionId)}" is not locally addressable`)
      const preset = input.preset?.trim()
      if (preset) {
        const selected = await this.deps.agentPresets.select(sessionId, preset)
        if (!selected.ok) throw new Error(selected.error.message)
      }
      const title = input.title?.trim()
      if (title) {
        const renamed = await session.rename(title)
        if (!renamed.ok) throw new Error(renamed.error.message)
      }
      const prompt = input.prompt.trim()
      if (prompt) {
        const admitted = await session.prompt([{ type: 'text', text: prompt }], 'queue')
        if (!admitted.ok) throw new Error(admitted.error.message)
      }
      this.deps.openSession(sessionId)
      return sessionId
    } finally {
      reference?.release()
    }
  }
}
