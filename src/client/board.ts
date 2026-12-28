/** Pure board projection from authoritative Harness Client snapshots. */
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot, WorkspaceView } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type {} from '@deepseek-ai/dsh-agent-preset-registry/types'
import type {} from '@deepseek-ai/dsh-session-stats/client'
import type {} from '@deepseek-ai/dsh-token-meter/client'
import type { GoalProjection } from '@deepseek-ai/dsh-goal/client'
import type { CompletionSnapshot } from './completion.ts'
import type { KanbanSettings, ManualColumn, SortOrder } from '../settings.ts'

export const BOARD_COLUMNS = ['inbox', 'ready', 'running', 'waiting', 'blocked', 'idle', 'done'] as const
export type BoardColumn = typeof BOARD_COLUMNS[number]

/** Live per-session facts not carried by the list summary. */
export interface RuntimeSessionState {
  readonly running: boolean
  readonly lastAgentError: string | null
  readonly queueLength: number
}

/** Identity-stable snapshot built from Session faces. */
export type RuntimeSnapshot = Readonly<Record<string, RuntimeSessionState>>

/** One card projected for display. Undefined optional facts stay hidden. */
export interface SessionStatusEntry {
  readonly pendingInteraction?: { readonly kind?: string } | undefined
  /**
   * Shell-owned reminder that an agent stopped outside the main conversation
   * view. The shell raises it on the stop and clears it once the operator opens
   * that conversation, so the board never infers "reviewed" itself.
   */
  readonly completionUnread?: boolean | undefined
}

/** Live per-Session status map exposed by the slots' `useSessionStatus` hook. */
export type SessionStatusSnapshot = ReadonlyMap<string, SessionStatusEntry>

const pendingCache = new WeakMap<SessionStatusSnapshot, ReadonlyMap<string, { readonly kind?: string }>>()

/**
 * Keep only Sessions waiting on the user, as the pending-interaction map the
 * agent tree consumes. Cached by immutable snapshot identity so mounted cards
 * share one scan per status update.
 * @param status - live per-Session status map.
 * @returns Session ids mapped to their pending interaction.
 */
export function pendingBySession(status: SessionStatusSnapshot): ReadonlyMap<string, { readonly kind?: string }> {
  if (status === undefined) return new Map()
  const cached = pendingCache.get(status)
  if (cached !== undefined) return cached
  const pending = new Map<string, { readonly kind?: string }>()
  for (const [id, entry] of status) {
    if (entry.pendingInteraction !== undefined) pending.set(id, entry.pendingInteraction)
  }
  pendingCache.set(status, pending)
  return pending
}

export interface BoardCard {
  readonly id: string
  readonly title: string
  readonly workspaceId?: string
  readonly workspace?: string
  readonly cwd?: string
  readonly column: BoardColumn
  readonly archived: boolean
  readonly running: boolean
  readonly waiting: boolean
  /** Owning interaction domain; unknown domains retain a generic attention label. */
  readonly interactionKind?: string
  readonly failure?: string
  /** Durable objective state; does not indicate live continuation eligibility. */
  readonly goal?: GoalProjection
  readonly queueLength?: number
  /** Latest human prompt time on the durable log; not the agent's last work time. */
  readonly updatedAt: number
  readonly blank: boolean
  readonly preset?: string
  readonly provider?: string
  readonly model?: string
  readonly steps?: number
  readonly totalTokens?: number
  readonly contextPercent?: number
  /** Agent stopped outside the main view and the operator has not opened it since. */
  readonly unread?: boolean
  /** Client-observed stop time of the latest turn; absent when this client never saw it. */
  readonly finishedAt?: number
  /** Client-observed start time of that turn, for a duration label. */
  readonly startedAt?: number
  /** Direct subagents the Session's catalog lists, so a card shows delegated work. */
  readonly childCount?: number
}

export type ContextTone = 'ok' | 'warn' | 'critical'

/**
 * Map context-window usage to a progress tone for the card context bar.
 * @param percent - context-window usage as a percentage of capacity.
 * @param warningPercent - user-configured warning threshold from settings.
 * @returns `ok` below the threshold, `warn` at or above it, `critical` at full capacity.
 */
export function contextTone(percent: number, warningPercent: number): ContextTone {
  if (percent >= 100) return 'critical'
  if (percent >= warningPercent) return 'warn'
  return 'ok'
}

/** Render an unknown thrown value as the single-line message the board shows. */
export function errorText(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export interface BoardStats {
  readonly visible: number
  readonly running: number
  readonly waiting: number
  readonly blocked: number
  readonly completed: number
  readonly tokens: number
  readonly averageContext?: number
  readonly workspaces: number
}

function workspaceIndex(workspaces: readonly WorkspaceView[]): Map<string, WorkspaceView> {
  const result = new Map<string, WorkspaceView>()
  for (const workspace of workspaces) {
    for (const sessionId of workspace.sessionIds) result.set(sessionId, workspace)
  }
  return result
}

/**
 * Read one projection value, preferring the list row's summary block and
 * falling back to the per-Session projection snapshot DSH 0.2.x keeps for
 * summary-excluded or refreshed keys (contextPressure, sessionStats, subagentCatalog).
 */
export function projectionValue<T>(
  sessions: SessionListState,
  summary: SessionSummary | undefined,
  key: string,
): T | undefined {
  const summaryValues = summary?.projectionValues as Readonly<Record<string, unknown>> | undefined
  const direct = summaryValues?.[key]
  if (direct !== undefined) return direct as T
  if (summary === undefined) return undefined
  const snapshot = (sessions as unknown as {
    projectionsBySession?: Readonly<Record<string, { values?: Readonly<Record<string, unknown>> }>>
  }).projectionsBySession?.[summary.id]
  return snapshot?.values?.[key] as T | undefined
}

/**
 * Count catalog rows a participant can actually open. External executions and
 * malformed rows are filtered out of the agent tree, so counting them here
 * would promise rows the card cannot expand.
 * @param catalog - raw `subagentCatalog` projection value.
 * @returns the number of openable direct children.
 */
function openableChildren(catalog: readonly unknown[]): number {
  let count = 0
  for (const entry of catalog) {
    if (typeof entry !== 'object' || entry === null) continue
    const candidate = entry as { id?: unknown; mode?: unknown }
    if (typeof candidate.id !== 'string' || candidate.mode === 'external') continue
    count += 1
  }
  return count
}

function contextPercent(sessions: SessionListState, summary: SessionSummary): number | undefined {
  const pressure = projectionValue<{
    projectedTokens?: number
    pressureTokens?: number
    contextWindow?: number
  }>(sessions, summary, 'contextPressure')
  const used = pressure?.projectedTokens ?? pressure?.pressureTokens
  const capacity = pressure?.contextWindow
  if (used === undefined || capacity === undefined || capacity <= 0) return undefined
  return Math.min(100, Math.max(0, used / capacity * 100))
}

function cardColumn(
  summary: SessionSummary,
  goalProjection: GoalProjection | null | undefined,
  runtime: RuntimeSessionState | undefined,
  waiting: boolean,
  manual: ManualColumn | undefined,
): BoardColumn {
  if (waiting) return 'waiting'
  if (summary.running || runtime?.running === true) return 'running'
  if (runtime?.lastAgentError) return 'blocked'
  const goal = goalProjection?.goal
  if (goal?.phase === 'blocked') return 'blocked'
  if ((runtime?.queueLength ?? 0) > 0) return 'idle'
  if (goal?.phase === 'complete') return 'done'
  if (goal !== undefined || !summary.blank) return 'idle'
  return manual ?? 'inbox'
}

/**
 * Project every authoritative Session list row into a board card.
 * @param sessions - live Client Session list.
 * @param workspaces - live Workspace and archive projection.
 * @param status - effective user interaction per Session.
 * @param runtime - live Session-face facts unavailable on list summaries.
 * @param manual - plugin-owned Inbox/Ready placement for otherwise blank Sessions.
 * @param completions - client-observed turn boundaries, empty when none were observed.
 * @returns cards in Session list order.
 */
export function projectCards(
  sessions: SessionListState,
  workspaces: WorkspaceSnapshot,
  status: SessionStatusSnapshot,
  runtime: RuntimeSnapshot,
  manual: Readonly<Record<string, ManualColumn>>,
  completions: CompletionSnapshot = {},
): BoardCard[] {
  const bySession = workspaceIndex(workspaces.items)
  const archived = new Set<string>(workspaces.archivedSessionIds)
  return sessions.ids.flatMap((id) => {
    const summary = sessions.byId[id]
    if (summary === undefined || summary.origin === 'subagent') return []
    const run = runtime[id]
    const workspace = bySession.get(id)
    const usage = summary.projectionValues?.tokenUsage
    const selection = summary.projectionValues?.modelSelection?.next
    const stats = projectionValue<{ steps?: number }>(sessions, summary, 'sessionStats')
    const goal = projectionValue<GoalProjection | null>(sessions, summary, 'goal')
    const totalTokens = usage === undefined
      ? undefined
      : usage.uncachedInputTokens + usage.cacheReadTokens + usage.cacheWriteTokens + usage.outputTokens
    const context = contextPercent(sessions, summary)
    const entry = status.get(id)
    const interaction = entry?.pendingInteraction
    const isWaiting = interaction !== undefined
    const isRunning = summary.running || run?.running === true
    const completion = completions[id]
    // 0.2.x carries direct children as a catalog array on the summary or
    // per-session projection snapshot; external rows cannot be opened locally.
    const catalog = projectionValue<unknown>(sessions, summary, 'subagentCatalog')
    const childCount = Array.isArray(catalog) ? openableChildren(catalog) : undefined
    return [{
      id,
      title: summary.displayTitle,
      ...(workspace === undefined ? {} : { workspaceId: workspace.workspaceId, workspace: workspace.title }),
      ...(summary.cwd === undefined ? {} : { cwd: summary.cwd }),
      column: cardColumn(summary, goal, run, isWaiting, manual[id]),
      archived: archived.has(id),
      running: isRunning,
      waiting: isWaiting,
      ...(interaction?.kind === undefined ? {} : { interactionKind: interaction.kind }),
      ...(run?.lastAgentError ? { failure: run.lastAgentError } : {}),
      ...(goal == null ? {} : { goal }),
      ...(run === undefined ? {} : { queueLength: run.queueLength }),
      updatedAt: summary.updatedAt,
      blank: summary.blank,
      ...(typeof summary.projectionValues?.agentPreset === 'string'
        ? { preset: summary.projectionValues.agentPreset } : {}),
      ...(selection?.provider === undefined ? {} : { provider: selection.provider }),
      ...(selection?.model === undefined ? {} : { model: selection.model }),
      ...(stats === undefined ? {} : { steps: stats.steps }),
      ...(totalTokens === undefined ? {} : { totalTokens }),
      ...(context === undefined ? {} : { contextPercent: context }),
      // A Session that is working again has nothing to catch up on, whatever
      // order the reminder and the running flag arrived in.
      ...(entry?.completionUnread === true && !isRunning ? { unread: true } : {}),
      ...(completion?.finishedAt === undefined ? {} : { finishedAt: completion.finishedAt }),
      ...(completion?.startedAt === undefined ? {} : { startedAt: completion.startedAt }),
      ...(childCount === undefined || childCount === 0 ? {} : { childCount }),
    }]
  })
}

/**
 * Create a projection cache retaining unchanged cards for memoized renderers.
 * @returns a projector whose cache contains only the latest card set.
 */
export function createCardProjector(): typeof projectCards {
  let previous = new Map<string, BoardCard>()
  return (...args) => {
    const cards = projectCards(...args).map(card => {
      const cached = previous.get(card.id)
      if (cached === undefined) return card
      const keys = Object.keys(card) as (keyof BoardCard)[]
      return keys.length === Object.keys(cached).length
        && keys.every(key => card[key] === cached[key]) ? cached : card
    })
    previous = new Map(cards.map(card => [card.id, card]))
    return cards
  }
}

function searchable(card: BoardCard): string {
  return [
    card.id, card.title, card.workspace, card.cwd, card.preset, card.provider, card.model,
  ].filter((value): value is string => value !== undefined).join('\n').toLocaleLowerCase()
}

export type AttentionReason = 'approval' | 'question' | 'interaction' | 'failure' | 'blocked' | 'context'

/**
 * Choose the first actionable reason, with human interactions before diagnostics.
 * @param card - current card projection.
 * @param contextWarningPercent - configured context usage warning threshold.
 * @returns the reason to open the session, or undefined when no attention is needed.
 */
export function attentionReason(card: BoardCard, contextWarningPercent: number): AttentionReason | undefined {
  if (card.waiting || card.column === 'waiting') {
    switch (card.interactionKind) {
      case 'approval': return 'approval'
      case 'question': return 'question'
      // Interaction domains are extensible; their owning UI supplies the controls.
      default: return 'interaction'
    }
  }
  if (card.failure !== undefined) return 'failure'
  if (card.column === 'blocked' || card.goal?.goal.phase === 'blocked') return 'blocked'
  if ((card.contextPercent ?? 0) >= contextWarningPercent) return 'context'
  return undefined
}

/** A card needing operator attention under the configured context threshold. */
export function isAttention(card: BoardCard, contextWarningPercent: number): boolean {
  return attentionReason(card, contextWarningPercent) !== undefined
}

/** Unreviewed completions the catch-up rail renders at once. */
export const CATCH_UP_LIMIT = 8

/** A finished agent whose conversation the operator has not opened since. */
export function isCatchUp(card: BoardCard): boolean {
  return card.unread === true && !card.archived
}

/**
 * Order unreviewed completions for the catch-up rail, newest finish first.
 * The ordering prefers an observed stop time and falls back to the prompt time
 * for a Session whose stop this client did not see.
 * @param cards - cards in the operator's workspace scope.
 * @param limit - maximum rows the rail renders.
 * @returns the bounded rail rows, most recently finished first.
 */
export function catchUpCards(cards: readonly BoardCard[], limit: number = CATCH_UP_LIMIT): BoardCard[] {
  return cards
    .filter(isCatchUp)
    .sort((a, b) => (b.finishedAt ?? b.updatedAt) - (a.finishedAt ?? a.updatedAt)
      || b.updatedAt - a.updatedAt || a.id.localeCompare(b.id))
    .slice(0, Math.max(0, limit))
}

/** Minutes a card in the Running column may go without activity before it looks stalled. */
export const STALE_RUNNING_MINUTES = 10

/**
 * Inactivity on a running card, or undefined while it is still reporting.
 * Waiting cards are excluded: the operator, not the agent, is the blocker there.
 * The reference point is the latest activity the board knows about, so a turn
 * that started after the last prompt is measured from its start rather than
 * inheriting an older prompt time.
 * @param card - current card projection.
 * @param now - current time; injectable for deterministic tests.
 * @returns whole minutes of inactivity once past the stale threshold.
 */
export function staleMinutes(card: BoardCard, now: number = Date.now()): number | undefined {
  if (card.column !== 'running') return undefined
  const minutes = Math.floor((now - lastActivity(card)) / 60_000)
  return minutes >= STALE_RUNNING_MINUTES ? minutes : undefined
}

/**
 * Latest event the board knows about for a card. A turn start and an observed
 * stop are both activity, so a session is not "old" merely because nobody typed
 * after it started working.
 */
export function lastActivity(card: BoardCard): number {
  return Math.max(
    card.updatedAt,
    card.startedAt ?? Number.NEGATIVE_INFINITY,
    card.finishedAt ?? Number.NEGATIVE_INFINITY,
  )
}

/**
 * Resolve a drag onto an Inbox/Ready column into manual placement.
 * @param id - the dragged card id read from the data transfer.
 * @param column - the column receiving the drop.
 * @param cards - all cards in the displayed board or workspace group.
 * @returns the manual column to store, or undefined when the drop must be ignored.
 */
export function dropColumn(
  id: string,
  column: BoardColumn,
  cards: readonly BoardCard[],
): ManualColumn | undefined {
  if (column !== 'inbox' && column !== 'ready') return undefined
  if (id === '') return undefined
  const card = cards.find(candidate => candidate.id === id)
  if (card === undefined || !card.blank || (card.column !== 'inbox' && card.column !== 'ready')) return undefined
  return column
}

function compareCards(a: BoardCard, b: BoardCard, sort: SortOrder): number {
  switch (sort) {
    case 'oldest': return lastActivity(a) - lastActivity(b) || a.id.localeCompare(b.id)
    case 'title': return a.title.localeCompare(b.title) || a.id.localeCompare(b.id)
    case 'tokens': return (b.totalTokens ?? -1) - (a.totalTokens ?? -1) || b.updatedAt - a.updatedAt || a.id.localeCompare(b.id)
    case 'risk': return (b.contextPercent ?? -1) - (a.contextPercent ?? -1) || a.updatedAt - b.updatedAt || a.id.localeCompare(b.id)
    // Activity covers both directions: a session can be recent because the
    // operator prompted it or because its agent just stopped.
    case 'recent': return lastActivity(b) - lastActivity(a) || a.id.localeCompare(b.id)
    // Observed finishes first; a Session this client never saw stop falls back
    // to its prompt time instead of posing as a recent finish.
    case 'finished':
      return (b.finishedAt ?? b.updatedAt) - (a.finishedAt ?? a.updatedAt)
        || b.updatedAt - a.updatedAt || a.id.localeCompare(b.id)
    default: return assertNever(sort)
  }
}

/** Apply durable settings, a transient search query, and stable sorting without mutating the projection. */
export function filterCards(cards: readonly BoardCard[], settings: KanbanSettings, search: string): BoardCard[] {
  const query = search.trim().toLocaleLowerCase()
  return cards.filter(card =>
    (settings.includeArchived || !card.archived)
    && (query === '' || searchable(card).includes(query))
    && (settings.workspace === '' || card.workspaceId === settings.workspace)
    && (settings.status === ''
      || card.column === settings.status
      || (settings.status === 'attention' && isAttention(card, settings.contextWarningPercent)))
    && (settings.presetModel === ''
      || card.preset === settings.presetModel
      || card.model === settings.presetModel
      || card.provider === settings.presetModel)
    && (!settings.activeOnly || ['running', 'waiting', 'blocked'].includes(card.column))
    && (!settings.hideBlank || !card.blank),
  ).sort((a, b) => compareCards(a, b, settings.sort))
}

/** Aggregate only metrics exposed by the current authoritative projections. */
export function aggregateStats(cards: readonly BoardCard[]): BoardStats {
  const contexts = cards.flatMap(card => card.contextPercent === undefined ? [] : [card.contextPercent])
  return {
    visible: cards.length,
    running: cards.filter(card => card.column === 'running').length,
    waiting: cards.filter(card => card.column === 'waiting').length,
    blocked: cards.filter(card => card.column === 'blocked').length,
    completed: cards.filter(card => card.column === 'done').length,
    tokens: cards.reduce((total, card) => total + (card.totalTokens ?? 0), 0),
    ...(contexts.length === 0
      ? {}
      : { averageContext: contexts.reduce((total, value) => total + value, 0) / contexts.length }),
    workspaces: new Set(cards.flatMap(card => card.workspaceId === undefined ? [] : [card.workspaceId])).size,
  }
}

/**
 * Group cards by Workspace while keeping distinct workspace ids separate when
 * titles collide and retaining Ungrouped (`''`) as a stable final key.
 */
export function groupCards(cards: readonly BoardCard[]): ReadonlyMap<string, readonly BoardCard[]> {
  const byWorkspace = new Map<string, { label: string; cards: BoardCard[] }>()
  const ungrouped: BoardCard[] = []
  for (const card of cards) {
    const label = card.workspace?.trim() || card.workspaceId || ''
    if (label === '') {
      ungrouped.push(card)
      continue
    }
    const idKey = card.workspaceId !== undefined ? `id:${card.workspaceId}` : `title:${label}`
    const existing = byWorkspace.get(idKey)
    if (existing !== undefined) {
      existing.cards.push(card)
    } else {
      byWorkspace.set(idKey, { label, cards: [card] })
    }
  }
  const labelCounts = new Map<string, number>()
  for (const { label } of byWorkspace.values()) {
    labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1)
  }
  const groups = new Map<string, BoardCard[]>()
  for (const [idKey, entry] of byWorkspace) {
    const key = (labelCounts.get(entry.label) ?? 0) > 1 && idKey.startsWith('id:')
      ? `${entry.label} (${idKey.slice(3)})`
      : entry.label
    groups.set(key, entry.cards)
  }
  if (ungrouped.length > 0) groups.set('', ungrouped)
  return groups
}

function assertNever(value: never): never {
  throw new Error(`unknown sort order: ${String(value)}`)
}
