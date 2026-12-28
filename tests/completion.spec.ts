import { describe, expect, it, vi } from 'vitest'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { createCompletionSource } from '../src/client/completion.ts'

const sid = (value: string) => value as SessionId

/** Mutable list observable: rows change, then `emit` publishes one snapshot. */
function listHarness(rows: Record<string, boolean>) {
  const listeners = new Set<() => void>()
  const state = (): SessionListState => {
    const ids = Object.keys(rows).map(sid)
    return {
      ids,
      byId: Object.fromEntries(ids.map(id => [sid(String(id)), {
        id, displayTitle: String(id), running: rows[String(id)]!, blank: false, updatedAt: 0, retainedBy: {},
      }])) as unknown as SessionListState['byId'],
      phase: 'ready',
      projectionsBySession: {},
    }
  }
  return {
    list: {
      getSnapshot: state,
      subscribe(listener: () => void) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    set(id: string, running: boolean) { rows[id] = running },
    remove(id: string) { delete rows[id] },
    emit() { for (const listener of listeners) listener() },
    listeners,
  }
}

describe('completion journal', () => {
  it('records observed turn boundaries from running-state changes', () => {
    const harness = listHarness({ one: false, two: false })
    let clock = 1_000
    const source = createCompletionSource(harness.list, () => clock)
    expect(source.getSnapshot()).toEqual({})
    clock = 2_000
    harness.set('one', true)
    harness.emit()
    expect(source.getSnapshot()).toEqual({ one: { startedAt: 2_000 } })
    clock = 8_000
    harness.set('one', false)
    harness.emit()
    expect(source.getSnapshot().one).toEqual({ startedAt: 2_000, finishedAt: 8_000 })
    expect(source.getSnapshot().two).toBeUndefined()
    source.dispose()
  })

  it('never invents a start time for a turn already in flight when observation begins', () => {
    const harness = listHarness({ mid: true })
    let clock = 5_000
    const source = createCompletionSource(harness.list, () => clock)
    clock = 6_000
    harness.set('mid', false)
    harness.emit()
    expect(source.getSnapshot().mid).toEqual({ finishedAt: 6_000 })
    source.dispose()
  })

  it('replaces the previous completion when a new turn starts', () => {
    const harness = listHarness({ one: true })
    let clock = 1_000
    const source = createCompletionSource(harness.list, () => clock)
    harness.set('one', false)
    harness.emit()
    expect(source.getSnapshot().one).toEqual({ finishedAt: 1_000 })
    clock = 2_000
    harness.set('one', true)
    harness.emit()
    // The card is busy again, so it must not keep advertising the old finish.
    expect(source.getSnapshot().one).toEqual({ startedAt: 2_000 })
    source.dispose()
  })

  it('republishes only real changes and forgets removed Sessions', () => {
    const harness = listHarness({ one: true, gone: false })
    const source = createCompletionSource(harness.list, () => 100)
    const before = source.getSnapshot()
    const changed = vi.fn()
    source.subscribe(changed)
    harness.emit()
    expect(source.getSnapshot()).toBe(before)
    expect(changed).not.toHaveBeenCalled()

    harness.set('one', false)
    harness.emit()
    expect(changed).toHaveBeenCalledTimes(1)
    const finished = source.getSnapshot()
    expect(finished.one).toEqual({ finishedAt: 100 })

    harness.remove('one')
    harness.emit()
    expect(source.getSnapshot()).toEqual({})
    expect(changed).toHaveBeenCalledTimes(2)
    source.dispose()
  })

  it('treats a reconnect re-baseline as unknown rather than stamping it "now"', () => {
    const harness = listHarness({ one: true })
    const connectionListeners = new Set<() => void>()
    let generation = 1
    const connection = {
      getSnapshot: () => generation,
      subscribe(listener: () => void) {
        connectionListeners.add(listener)
        return () => { connectionListeners.delete(listener) }
      },
    }
    let clock = 1_000
    const source = createCompletionSource(harness.list, () => clock, connection)
    clock = 2_000
    harness.emit()
    expect(source.getSnapshot()).toEqual({})

    generation = 2
    for (const listener of connectionListeners) listener()
    clock = 90_000
    harness.set('one', false)
    harness.emit()
    // The stop happened while the stream was down, so no finish time is claimed.
    expect(source.getSnapshot()).toEqual({})

    clock = 100_000
    harness.set('one', true)
    harness.emit()
    clock = 190_000
    harness.set('one', false)
    harness.emit()
    expect(source.getSnapshot().one).toEqual({ startedAt: 100_000, finishedAt: 190_000 })
    source.dispose()
    expect(connectionListeners.size).toBe(0)
  })

  it('holds silent rebasing across pre-RPC list flushes until the reconnect baseline settles', async () => {
    const harness = listHarness({ one: true })
    const connectionListeners = new Set<() => void>()
    let generation: number | undefined = 1
    const connection = {
      getSnapshot: () => generation,
      subscribe(listener: () => void) {
        connectionListeners.add(listener)
        return () => { connectionListeners.delete(listener) }
      },
    }
    let resolveBaseline: (() => void) | undefined
    const awaitBaseline = vi.fn(() => new Promise<void>(resolve => { resolveBaseline = resolve }))
    let clock = 1_000
    const source = createCompletionSource(harness.list, () => clock, connection, awaitBaseline)

    // Disconnect: local churn while disconnected must not clear rebasing.
    generation = undefined
    for (const listener of connectionListeners) listener()
    clock = 50_000
    harness.emit()
    expect(source.getSnapshot()).toEqual({})

    // Reconnect: SessionManager emits a pre-RPC flush with stale running=true
    // before the async session.list RPC returns with running=false.
    generation = 2
    for (const listener of connectionListeners) listener()
    expect(awaitBaseline).toHaveBeenCalledTimes(1)
    clock = 90_000
    harness.emit() // pre-RPC microtask flush (running is still true)
    expect(source.getSnapshot()).toEqual({})

    // RPC resolves with the off-stream stop: must still be rebased silently.
    harness.set('one', false)
    harness.emit()
    resolveBaseline?.()
    await Promise.resolve()
    await Promise.resolve()
    expect(source.getSnapshot()).toEqual({})

    // Subsequent live turn is recorded normally.
    clock = 100_000
    harness.set('one', true)
    harness.emit()
    clock = 120_000
    harness.set('one', false)
    harness.emit()
    expect(source.getSnapshot().one).toEqual({ startedAt: 100_000, finishedAt: 120_000 })
    source.dispose()
  })

  it('stops publishing after disposal and detaches its list subscription', () => {
    const harness = listHarness({ one: true })
    const source = createCompletionSource(harness.list)
    const changed = vi.fn()
    source.subscribe(changed)
    source.dispose()
    source.dispose()
    harness.set('one', false)
    harness.emit()
    expect(harness.listeners.size).toBe(0)
    expect(changed).not.toHaveBeenCalled()
    expect(source.getSnapshot()).toEqual({})
  })
})
