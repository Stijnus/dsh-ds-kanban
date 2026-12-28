/** Card-level descendant totals remain live while the hierarchy is collapsed. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionStatusProps } from './contracts.ts'
import type { KanbanBoardProps } from './contracts.ts'
import { AgentList } from './AgentList.tsx'
import { pendingBySession } from './board.ts'
import { subagentCatalogs } from './agent-tree.ts'
import { projectAgentTree, type AgentFilter } from './agent-tree.ts'
import { errorText } from './board.ts'

/** Observe reachable catalogs for this visible task, releasing them when the card unmounts. */
export function AgentTree({ parentId, props }: { readonly parentId: SessionId; readonly props: KanbanBoardProps }) {
  const sessions = props.useSessions(snapshot => snapshot)
  const catalogs = subagentCatalogs(sessions)
  const status = (props as unknown as SessionStatusProps).useSessionStatus(snapshot => snapshot)
  const pending = pendingBySession(status)
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<AgentFilter>('all')
  const tree = useMemo(
    () => projectAgentTree(parentId, catalogs, pending, filter),
    [parentId, catalogs, pending, filter],
  )
  const parentKey = useMemo(() => [...tree.parents].join('\0'), [tree.parents])
  const observed = useRef(new Set<SessionId>())
  const { setSubagentCatalogOpen, t } = props
  useEffect(() => {
    const parents = new Set<SessionId>(parentKey === '' ? [] : parentKey.split('\0') as SessionId[])
    for (const id of observed.current) {
      if (parents.has(id)) continue
      setSubagentCatalogOpen(id, false)
      observed.current.delete(id)
    }
    for (const id of parents) {
      if (observed.current.has(id)) continue
      observed.current.add(id)
      setSubagentCatalogOpen(id, true)
    }
  }, [parentKey, setSubagentCatalogOpen])
  useEffect(() => () => {
    for (const id of observed.current) setSubagentCatalogOpen(id, false)
    observed.current.clear()
  }, [setSubagentCatalogOpen])
  return <div className="dsk-agents" onClick={event => { event.stopPropagation() }}>
    <div className="dsk-agent-summary"><strong>{t(tree.incomplete ? 'agents.totalPartial' : 'agents.total', { total: tree.total, running: tree.running })}</strong>
    <button type="button" aria-expanded={open} onClick={() => { setOpen(value => !value) }}>{t(open ? 'agents.hide' : 'agents.show')}</button></div>
    {tree.incomplete && <span role="status">{t(tree.failed ? 'agents.partialError' : 'agents.loading')}</span>}
    {open && <>
      <div className="dsk-agent-filters">
        {(['all', 'running', 'waiting'] as const).map(value => <button type="button" key={value} aria-pressed={filter === value} onClick={() => { setFilter(value) }}>{t(`agents.filter.${value}`)}</button>)}
      </div>
      {filter !== 'all' && tree.visible.size === 0 && <span>{t('agents.noMatches')}</span>}
      <div className="dsk-agent-scroll" role="region" aria-label={t('agents.hierarchy')} tabIndex={0}><AgentList parentId={parentId} props={props} ancestors={[parentId]} managed visibleIds={filter === 'all' ? undefined : tree.visible} /></div>
      <button type="button" onClick={() => { void Promise.all([...tree.parents].map(id => props.refreshSubagents(id))).catch(cause => {
        props.actions.setError(errorText(cause))
      }) }}>{t('agents.refreshTree')}</button>
    </>}
  </div>
}
