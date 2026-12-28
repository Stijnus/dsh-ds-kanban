/** Aggregate unique descendants from the Harness parent-addressed catalogs. */
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

export type AgentFilter = 'all' | 'running' | 'waiting'

/** One direct child as the tree/rendering layer consumes it (0.2.2 lacks activity/hasChildren/kind). */
export interface SubagentCatalogEntry {
  readonly id: SessionId
  readonly kind: 'child' | 'diagnostic' | 'external'
  readonly hasChildren: boolean
  readonly activity: 'running' | 'inactive'
  readonly mode?: 'one-shot' | 'continuable' | 'unknown' | 'external'
  readonly label?: string
  readonly reason?: string
}

/** One parent-addressed direct-child catalog. */
export interface SubagentCatalogSnapshot {
  readonly state: 'loading' | 'ready' | 'error'
  readonly entries: readonly SubagentCatalogEntry[]
  readonly error?: { readonly message: string } | null
}

/** Parent-id keyed catalogs the tree walks. */
export type SubagentCatalogMap = Readonly<Record<string, SubagentCatalogSnapshot>>

/** Structural variants accepted from 0.1.x snapshots (diagnostics omit activity/depth). */
export interface SubagentCatalogEntryLike {
  readonly id: SessionId | string
  readonly kind?: 'child' | 'diagnostic' | 'external'
  readonly hasChildren?: boolean
  readonly activity?: 'running' | 'inactive'
  readonly mode?: string
  readonly label?: string
  readonly reason?: string
}

/** Catalog snapshot as either host generation publishes it. */
export interface SubagentCatalogLike {
  readonly state: 'loading' | 'ready' | 'error'
  readonly entries: readonly SubagentCatalogEntryLike[]
  readonly error?: { readonly message?: string } | null
}

/** Loosely typed catalog map accepted by the projection (both host generations). */
export type SubagentCatalogMapLike = Readonly<Record<string, SubagentCatalogLike>>

const catalogCache = new WeakMap<SessionListState, SubagentCatalogMap>()

/**
 * Rebuild the parent-addressed catalogs the tree walks. Harness 0.1.2-alpha
 * exposed `SessionListState.subagentsByParent`; 0.2.x carries the same rows on
 * each Session's `projectionValues.subagentCatalog` (or `projectionsBySession`
 * after an explicit refresh). Cached per immutable list snapshot so mounted
 * cards share one projection pass.
 * @param sessions - live Client Session list.
 * @returns parent-id keyed catalogs in the shape the projection expects.
 */
export function subagentCatalogs(sessions: SessionListState): SubagentCatalogMap {
  // A 0.1.2-alpha Host still publishes the whole map; prefer it when populated.
  const legacy = (sessions as unknown as { subagentsByParent?: Record<string, unknown> })?.subagentsByParent
  if (legacy !== undefined && Object.keys(legacy).length > 0) return legacy as unknown as SubagentCatalogMap
  if (typeof sessions === 'object' && sessions !== null) {
    const cached = catalogCache.get(sessions)
    if (cached !== undefined) return cached
  }
  const projectionsBySession = (sessions as unknown as {
    projectionsBySession?: Readonly<Record<string, {
      state?: string
      values?: Readonly<Record<string, unknown>>
      error?: { readonly message?: string } | null
    }>>
  })?.projectionsBySession
  const catalogs: Record<string, SubagentCatalogSnapshot> = {}
  for (const id of Array.isArray(sessions?.ids) ? sessions.ids : []) {
    const summaryValues = (sessions?.byId?.[id]?.projectionValues) as unknown as { subagentCatalog?: unknown } | undefined
    const projection = projectionsBySession?.[id]
    const catalog = summaryValues?.subagentCatalog ?? projection?.values?.subagentCatalog
    if (Array.isArray(catalog)) {
      const entries = (catalog as readonly unknown[]).flatMap(entry => {
        if (typeof entry !== 'object' || entry === null) return []
        const candidate = entry as { id?: unknown; label?: unknown; name?: unknown; mode?: unknown }
        if (typeof candidate.id !== 'string') return []
        // 0.2.x catalog rows are {id, createdAt, mode, label?, name?} and carry no
        // activity flag, kind, or depth. Keep the catalog facts the tree and list
        // render, and read live activity from the child's authoritative list row
        // (the same snapshot the board projects) instead of defaulting to 0.
        if (candidate.mode === 'external') return [] // external executions have no local Session to open
        const child = sessions?.byId?.[candidate.id as SessionId]
        const mode = candidate.mode === 'one-shot' || candidate.mode === 'continuable'
          || candidate.mode === 'unknown' || candidate.mode === 'external'
          ? candidate.mode
          : undefined
        return [{
          id: candidate.id as SessionId,
          kind: 'child' as const,
          hasChildren: false,
          activity: child?.running === true ? 'running' as const : 'inactive' as const,
          ...(mode === undefined ? {} : { mode: mode as NonNullable<SubagentCatalogEntry['mode']> }),
          ...(typeof candidate.label === 'string'
            ? { label: candidate.label }
            : typeof candidate.name === 'string' ? { label: candidate.name } : {}),
        }]
      })
      catalogs[id] = { state: 'ready', entries }
      continue
    }
    if (projection?.state === 'loading') {
      catalogs[id] = { state: 'loading', entries: [] }
      continue
    }
    if (projection?.state === 'error') {
      catalogs[id] = {
        state: 'error',
        entries: [],
        error: projection.error?.message !== undefined ? { message: projection.error.message } : null,
      }
      continue
    }
    // On 0.2.x+, a ready session row without a subagentCatalog array (such as a
    // brand-new blank or cold session with no subagents) has no catalog stream
    // to open; treat it as an empty ready catalog rather than permanently
    // advertising "Loading agents… (partial)".
    if (sessions?.phase === 'ready' && sessions?.byId?.[id] !== undefined) {
      catalogs[id] = { state: 'ready', entries: [] }
    }
  }
  if (typeof sessions === 'object' && sessions !== null) catalogCache.set(sessions, catalogs)
  return catalogs
}

/** Collect reachable catalogs and retain ancestors of matching descendants for filtered trees. */
export function projectAgentTree(
  root: SessionId,
  catalogs: SubagentCatalogMapLike,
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
      if (seen.has(entry.id as SessionId)) continue
      seen.add(entry.id as SessionId)
      lineage.set(entry.id as SessionId, parent)
      total++
      if (entry.activity === 'running') running++
      if (waiting.has(entry.id)) awaiting++
      if (filter === 'all' || (filter === 'running' ? entry.activity === 'running' : waiting.has(entry.id))) matches.add(entry.id as SessionId)
      if (entry.hasChildren === true) queue.push(entry.id as SessionId)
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
