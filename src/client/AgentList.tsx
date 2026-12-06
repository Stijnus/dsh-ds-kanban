/** On-demand direct-child catalogs; opening a row uses Harness subagent navigation. */
import { useEffect, useState } from 'react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { KanbanKey } from './locales.ts'
import type { SessionStatusProps } from './contracts.ts'
import type { KanbanBoardProps } from './contracts.ts'
import { errorText, pendingBySession } from './board.ts'
import { subagentCatalogs } from './agent-tree.ts'

interface AgentListProps {
  readonly parentId: SessionId
  readonly props: KanbanBoardProps
  readonly managed?: boolean
  readonly visibleIds?: ReadonlySet<SessionId> | undefined
  readonly ancestors: readonly string[]
}

/**
 * Read one projection value, preferring the list row's summary block and
 * falling back to the per-Session projection snapshot DSH 0.2.x keeps for
 * summary-excluded keys (contextPressure, sessionStats).
 */
function projectionValue<T>(sessions: SessionListState, summary: SessionSummary | undefined, key: string): T | undefined {
  const summaryValues = summary?.projectionValues as Readonly<Record<string, unknown>> | undefined
  const direct = summaryValues?.[key]
  if (direct !== undefined) return direct as T
  const snapshot = (sessions as unknown as {
    projectionsBySession?: Readonly<Record<string, { values?: Readonly<Record<string, unknown>> }>>
  }).projectionsBySession?.[summary?.id ?? '']
  return snapshot?.values?.[key] as T | undefined
}

/** 0.1.x hosts published `subagentsByParent`; 0.2.x removed it from the list snapshot. */
function legacyCatalogEntries(
  sessions: SessionListState,
  parentId: string,
): readonly { readonly id: string }[] {
  const legacy = (sessions as unknown as {
    subagentsByParent?: Readonly<Record<string, { entries?: readonly { id: string }[] }>>
  }).subagentsByParent
  return legacy?.[parentId]?.entries ?? []
}

/** Observe catalog membership while expanded, without opening child transcripts. */
export function AgentList({ parentId, props, ancestors, managed = false, visibleIds }: AgentListProps) {
  const sessions = props.useSessions(snapshot => snapshot)
  const status = (props as unknown as SessionStatusProps).useSessionStatus(snapshot => snapshot)
  const pending = pendingBySession(status)
  const catalogs = subagentCatalogs(sessions)
  const catalog = catalogs[parentId]
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const { t, setSubagentCatalogOpen } = props
  useEffect(() => {
    if (managed) return
    setSubagentCatalogOpen(parentId, true)
    return () => { setSubagentCatalogOpen(parentId, false) }
  }, [parentId, setSubagentCatalogOpen, managed])
  const children = catalog?.entries.filter(entry => entry.kind === 'child') ?? []
  return <div className="dsk-agent-list">
    {catalog === undefined || catalog.state === 'loading'
      ? <span role="status">{t('agents.loading')}</span>
      : catalog.state === 'error'
        ? <p role="alert">{catalog.error?.message ?? t('unavailable')}</p>
        : <span>{t('agents.scope', { running: children.filter(child => child.activity === 'running').length, total: children.length })}</span>}
    {catalog?.state === 'ready' && catalog.entries.length === 0 && <span>{t('agents.empty')}</span>}
    {catalog?.entries.map(entry => {
      if (entry.kind === 'diagnostic') return <p key={entry.id}>{t('agents.diagnostic', { reason: entry.reason })}</p>
      if (visibleIds !== undefined && !visibleIds.has(entry.id)) return null
      const summary = sessions.byId[entry.id]
      const model = summary?.projectionValues?.modelSelection?.next
      const preset = summary?.projectionValues?.agentPreset
      const usage = summary?.projectionValues?.tokenUsage
      const steps = projectionValue<{ steps?: number }>(sessions, summary, 'sessionStats')?.steps
      const pressure = projectionValue<{ projectedTokens?: number; pressureTokens?: number; contextWindow?: number }>(sessions, summary, 'contextPressure')
      const used = pressure?.projectedTokens ?? pressure?.pressureTokens
      const goal = summary?.projectionValues?.goal?.goal
      const title = entry.label ?? summary?.displayTitle ?? entry.id
      const open = visibleIds !== undefined || expanded.has(entry.id)
      return <div className="dsk-agent-row" data-activity={pending.has(entry.id) ? "waiting" : entry.activity} key={entry.id}>
        <button className="dsk-agent-name" type="button" aria-label={t('agents.open', { name: title })} onClick={() => {
          const mode = entry.mode === 'one-shot' || entry.mode === 'continuable' ? entry.mode : 'unknown'
          props.openSubagent({ parentSessionId: parentId, childSessionId: entry.id, mode })
        }}>{title}</button>
        <strong>{t(pending.has(entry.id) ? 'agents.waiting' : entry.activity === 'running' ? 'agents.running' : 'agents.inactive')}</strong>
        <span className="dsk-agent-mode">{t(`agents.mode.${entry.mode}` as KanbanKey)}</span>
        <details className="dsk-agent-details"><summary>{t('agents.details')}</summary><div>
        <span>{model?.model === undefined ? t('agents.noModel') : t('agents.nextModel', { model: [model.provider, model.model].filter(Boolean).join('/') })}</span>
        {usage !== undefined && <span>{t('card.tokens', { count: String(usage.uncachedInputTokens + usage.cacheReadTokens + usage.cacheWriteTokens + usage.outputTokens) })}</span>}
        {steps !== undefined && <span>{t('card.steps', { count: steps })}</span>}
        {used !== undefined && pressure?.contextWindow !== undefined && pressure.contextWindow > 0 && <span>{t('card.context', { percent: Math.round(Math.min(100, used / pressure.contextWindow * 100)) })}</span>}
        {typeof preset === 'string' && <span>{t('agents.preset', { preset })}</span>}
        {goal !== undefined && <p>{t('agents.goal', { objective: goal.objective })} · {t(`goal.${goal.phase}` as KanbanKey)}</p>}
        {goal?.blockedReason !== undefined && <p className="dsk-failure">{goal.blockedReason.message}</p>}
        </div></details>
        {entry.hasChildren && !ancestors.includes(entry.id)
          && (visibleIds === undefined || legacyCatalogEntries(sessions, entry.id).some(child => visibleIds.has(child.id as SessionId))) && <>
          {visibleIds === undefined && <button type="button" aria-expanded={open} onClick={() => { setExpanded(previous => {
            const next = new Set(previous)
            if (next.has(entry.id)) next.delete(entry.id)
            else next.add(entry.id)
            return next
          }) }}>{t(open ? 'agents.hide' : 'agents.show')}</button>}
          {open && <AgentList parentId={entry.id} props={props} ancestors={[...ancestors, entry.id]} managed={managed} visibleIds={visibleIds} />}
        </>}
      </div>
    })}
    {!managed && <button type="button" onClick={() => { void props.refreshSubagents(parentId).catch(cause => {
      props.actions.setError(errorText(cause))
    }) }}>{t('agents.retry')}</button>}
  </div>
}
