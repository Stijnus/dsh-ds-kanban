/** Client-observed turn boundaries: when each Session last stopped working. */
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import { notifySubscribers, type ObservableSnapshot } from '@deepseek-ai/dsh-client-store'

/**
 * Observed turn boundaries for one Session. Both facts are observations of the
 * authoritative list's `running` flag on this client, never durable Host
 * timestamps: a Session that was already running when this client connected has
 * no `startedAt`, and a stop this client never saw has no `finishedAt`.
 */
export interface CompletionEntry {
  /** When this client observed the latest turn start. */
  readonly startedAt?: number
  /** When this client observed the latest turn stop. */
  readonly finishedAt?: number
}

/** Identity-stable observation map keyed by Session id. */
export type CompletionSnapshot = Readonly<Record<string, CompletionEntry>>

/** Observed completions plus the subscription lifecycle the plugin scope owns. */
export interface CompletionSource extends ObservableSnapshot<CompletionSnapshot> {
  /** Remove the list and connection subscriptions. */
  dispose(): void
}

interface TurnState {
  readonly running: boolean
  readonly startedAt?: number
  readonly finishedAt?: number
}

/**
 * Record when agents stop and start, from the Session list's authoritative
 * `running` flag. The Session list is the only source every conversation
 * publishes regardless of which one the operator is reading, so the journal
 * covers sessions that finished while a different conversation was open. It
 * emits nothing for list churn that is not a running-state change.
 *
 * `startedAt` is only recorded for a transition this client actually saw; a
 * Session that is already running at the first observation keeps no start time
 * rather than inventing one. Removed Sessions leave the snapshot, so the map
 * never outlives the list it describes.
 *
 * A connection generation change means the list re-baselines: a turn that
 * started or stopped while the stream was down would otherwise be stamped with
 * the reconnect time. The first reconcile after a generation change therefore
 * rebases state silently and drops that Session's window instead of claiming
 * boundaries the client did not observe.
 *
 * @param list - live Client Session list.
 * @param now - clock; injectable for deterministic tests.
 * @param connection - connection-generation source, when the host provides one.
 * @returns identity-stable completion snapshot source.
 */
export function createCompletionSource(
  list: ObservableSnapshot<SessionListState>,
  now: () => number = Date.now,
  connection?: ObservableSnapshot<unknown>,
  awaitBaseline?: () => Promise<unknown>,
): CompletionSource {
  const listeners = new Set<() => void>()
  const turns = new Map<string, TurnState>()
  let snapshot: CompletionSnapshot = {}
  let disposed = false
  let disconnected = connection !== undefined && connection.getSnapshot() === undefined
  let rebasing = disconnected
  let reconnectToken = 0
  let awaitingBaseline = false

  const reconcile = (): void => {
    if (disposed) return
    const state = list.getSnapshot()
    const ids = new Set<string>(state.ids)
    const silent = disconnected || awaitingBaseline || rebasing
    if (!disconnected && !awaitingBaseline) rebasing = false
    let next: Record<string, CompletionEntry> | undefined
    const dropEntry = (id: string): void => {
      if (snapshot[id] === undefined) return
      next ??= { ...snapshot }
      delete next[id]
    }
    const setEntry = (id: string, entry: CompletionEntry): void => {
      const current = snapshot[id]
      if (current !== undefined
        && current.startedAt === entry.startedAt
        && current.finishedAt === entry.finishedAt) return
      next ??= { ...snapshot }
      next[id] = entry
    }
    for (const id of turns.keys()) {
      if (ids.has(id)) continue
      turns.delete(id)
      dropEntry(id)
    }
    for (const id of state.ids) {
      const row = state.byId[id]
      if (row === undefined) continue
      const running = row.running === true
      const previous = turns.get(id)
      if (previous === undefined) {
        turns.set(id, { running })
        continue
      }
      if (previous.running === running) continue
      if (silent) {
        // Reconnect re-baseline: the boundary happened off-stream, so the
        // window is unknown rather than "now".
        turns.set(id, { running })
        dropEntry(id)
        continue
      }
      if (running) {
        // A new turn supersedes the previous completion: the card is busy again.
        const startedAt = now()
        turns.set(id, { running, startedAt })
        setEntry(id, { startedAt })
        continue
      }
      const finishedAt = now()
      turns.set(id, { ...previous, running, finishedAt })
      setEntry(id, {
        ...(previous.startedAt === undefined ? {} : { startedAt: previous.startedAt }),
        finishedAt,
      })
    }
    if (next === undefined) return
    snapshot = next
    notifySubscribers(listeners, '[ds-kanban/completions]')
  }

  const disposeList = list.subscribe(reconcile)
  const disposeConnection = connection?.subscribe(() => {
    const token = ++reconnectToken
    if (connection.getSnapshot() === undefined) {
      disconnected = true
      awaitingBaseline = false
      rebasing = true
      return
    }
    disconnected = false
    rebasing = true
    if (awaitBaseline === undefined) return
    // SessionController clears projections and notifies the list in a microtask
    // before its async session.list baseline resolves. Hold silent rebasing
    // until that baseline settles so off-stream stops are never stamped "now".
    awaitingBaseline = true
    let baseline: Promise<unknown>
    try {
      baseline = awaitBaseline()
    } catch {
      awaitingBaseline = false
      return
    }
    void Promise.resolve(baseline).catch(() => {}).finally(() => {
      if (disposed || reconnectToken !== token) return
      reconcile()
      awaitingBaseline = false
      rebasing = false
    })
  }) ?? (() => {})
  reconcile()
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      if (disposed) return () => {}
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    dispose() {
      if (disposed) return
      disposed = true
      reconnectToken += 1
      awaitingBaseline = false
      disposeList()
      disposeConnection()
      listeners.clear()
    },
  }
}
