/** Aggregate unique descendants from the Harness parent-addressed catalogs. */
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

export type AgentFilter = 'all' | 'running' | 'waiting'

/**
 * Rebuild the parent-addressed catalogs the tree walks. Harness 0.1.2-alpha
 * exposed `SessionListState.subagentsByParent`; 0.2.x carries the same rows on
 * each Session's `projectionValues.subagentCatalog`. Direct children only —
 * the 0.2.x row does not expose the depth the alpha catalog encoded, so
 * `hasChildren` stays false and the tree does not claim deeper ancestry.
 * @param sessions - live Client Session list.
 * @returns parent-id keyed catalogs in the shape the projection expects.
 */
export function subagentCatalogs(sessions: SessionListState): SessionListState['subagentsByParent'] {
  // A 0.1.2-alpha Host still publishes the whole map; prefer it when populated.
  const legacy = (sessions as unknown as { subagentsByParent?: Record<string, unknown> }).subagentsByParent
  if (legacy !== undefined && Object.keys(legacy).length > 0) return legacy as SessionListState['subagentsByParent']
  const catalogs: Record<string, { state: 'ready'; entries: { id: string; hasChildren: boolean }[] }> = {}
  for (const id of Array.isArray(sessions?.ids) ? sessions.ids : []) {
    const values = (sessions?.byId?.[id]?.projectionValues) as unknown as { subagentCatalog?: unknown } | undefined
    const catalog = values?.subagentCatalog
    if (!Array.isArray(catalog)) continue
    const entries = catalog.flatMap(entry => {
      const candidate = entry as { id?: unknown }
      return typeof candidate.id === 'string' ? [{ id: candidate.id, hasChildren: false }] : []
    })
    catalogs[id] = { state: 'ready', entries }
  }
  return catalogs as unknown as SessionListState['subagentsByParent']
}

/** Collect reachable catalogs and retain ancestors of matching descendants for filtered trees. */
export function projectAgentTree(
  root: SessionId,
  catalogs: SessionListState['subagentsByParent'],
  waiting: ReadonlyMap<string, unknown>,
  filter: AgentFilter = 'all',
) {
  const parents = new Set<SessionId>()
  const seen = new Set<SessionId>([root])
  const lineage = new Map<SessionId, SessionId>()
  const matches = new Set<SessionId>()
  const queue = [root]
  let total = 0
  let running = 0
  let awaiting = 0
  let incomplete = false
  let failed = false
  for (let index = 0; index < queue.length; index++) {
    const parent = queue[index]!
    parents.add(parent)
    const catalog = catalogs[parent]
    if (catalog?.state !== 'ready') incomplete = true
    if (catalog?.state === 'error') failed = true
    for (const entry of catalog?.entries ?? []) {
      if (entry.kind === 'diagnostic') { incomplete = true; failed = true; continue }
      if (seen.has(entry.id)) continue
      seen.add(entry.id)
      lineage.set(entry.id, parent)
      total++
      if (entry.activity === 'running') running++
      if (waiting.has(entry.id)) awaiting++
      if (filter === 'all' || (filter === 'running' ? entry.activity === 'running' : waiting.has(entry.id))) matches.add(entry.id)
      if (entry.hasChildren) queue.push(entry.id)
    }
  }
  const visible = new Set(matches)
  for (const id of matches) {
    let parent = lineage.get(id)
    while (parent !== undefined && parent !== root && !visible.has(parent)) {
      visible.add(parent)
      parent = lineage.get(parent)
    }
  }
  return { parents, total, running, awaiting, incomplete, failed, visible }
}
