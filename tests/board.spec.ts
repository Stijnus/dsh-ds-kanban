import { describe, expect, it } from 'vitest'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { GoalId, GoalProjection, GoalPhase } from '@deepseek-ai/dsh-goal/client'
import type { SessionStatusSnapshot } from '../src/client/board.ts'
import {
  aggregateStats, attentionReason, catchUpCards, contextTone, createCardProjector, dropColumn, filterCards, groupCards, projectCards, staleMinutes, STALE_RUNNING_MINUTES, type BoardCard, type BoardColumn,
} from '../src/client/board.ts'
import { DEFAULT_SETTINGS, type KanbanSettings } from '../src/settings.ts'
import { COLUMN_CARD_PAGE_SIZE, visibleColumnCards } from '../src/client/KanbanBoard.tsx'

const sid = (value: string) => value as SessionId
const goal = (phase: GoalPhase): GoalProjection => ({
  goal: {
    id: 'goal-one' as GoalId, revision: 1, phase, objective: 'Upgrade authentication', maxGoalRounds: 40,
    ...(phase === 'blocked' ? { blockedReason: { code: 'missing-input', message: 'Select an authentication provider' } } : {}),
  },
  roundsStarted: 12, createdAt: 1, updatedAt: 2,
})
const summary = (id: string, overrides: Partial<SessionSummary> = {}): SessionSummary => ({
  id: sid(id), displayTitle: id, running: false, blank: true, updatedAt: 1, retainedBy: {}, ...overrides,
})
const sessions = (
  rows: readonly SessionSummary[],
  projectionsBySession: SessionListState['projectionsBySession'] = {},
): SessionListState => ({
  ids: rows.map(row => row.id),
  byId: Object.fromEntries(rows.map(row => [row.id, row])) as unknown as SessionListState['byId'],
  phase: 'ready',
  projectionsBySession,
})
const workspaces: WorkspaceSnapshot = {
  phase: 'ready', state: 'idle', error: null,
  items: [{
    workspaceId: 'repo' as never,
    title: 'Harness',
    path: '/repo',
    sessionIds: [sid('idle'), sid('run'), sid('wait'), sid('fail'), sid('done'), sid('child')],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }],
  archivedSessionIds: [sid('done')],
  pinnedSessionIds: [],
}
/** Visible card ids for durable settings plus a transient search query. */
const visible = (cards: readonly BoardCard[], overrides: Partial<KanbanSettings> = {}, search = ''): string[] =>
  filterCards(cards, { ...DEFAULT_SETTINGS, ...overrides }, search).map(card => card.id)

describe('board projection', () => {
  it('bounds each column DOM page without changing the authoritative card set', () => {
    const cards = Array.from({ length: 125 }, (_, index) => ({ id: String(index) })) as BoardCard[]
    expect(visibleColumnCards(cards, COLUMN_CARD_PAGE_SIZE)).toHaveLength(60)
    expect(visibleColumnCards(cards, COLUMN_CARD_PAGE_SIZE * 2)).toHaveLength(120)
    expect(cards).toHaveLength(125)
  })

  it('maps authoritative state with precedence over manual placement', () => {
    const pending: SessionStatusSnapshot = new Map([[sid('wait'), { pendingInteraction: { kind: 'approval', key: 'approval:1', sessionId: sid('wait') } }]])
    const rows = [
      summary('idle'),
      summary('run', { running: true }),
      summary('wait', { running: true }),
      summary('fail'),
      summary('done', { blank: false }),
      summary('child', { origin: 'subagent', parentId: sid('idle') }),
    ]
    const cards = projectCards(sessions(rows), workspaces, pending, {
      fail: { running: false, lastAgentError: 'provider unavailable', queueLength: 0 },
    }, { idle: 'ready', run: 'inbox', wait: 'inbox', fail: 'ready', done: 'ready' })
    expect(cards.map(card => [card.id, card.column])).toEqual([
      ['idle', 'ready'], ['run', 'running'], ['wait', 'waiting'], ['fail', 'blocked'], ['done', 'idle'],
    ])
    expect(cards.at(-1)?.archived).toBe(true)
  })

  it('keeps stopped, cancelled, and unread finished sessions idle without a completed objective', () => {
    const rows = ['stopped', 'cancelled', 'unread'].map(id => summary(id, { blank: false }))
    const cards = projectCards(sessions(rows), workspaces, new Map(), {}, {})
    expect(cards.map(card => card.column)).toEqual(['idle', 'idle', 'idle'])
    expect(aggregateStats(cards).completed).toBe(0)
  })

  it('uses durable goal phases without treating an active goal as a running agent', () => {
    const phases = ['active', 'paused', 'blocked', 'complete'] as const
    const rows = phases.map(phase => summary(phase, { blank: false, projectionValues: { goal: goal(phase) } }))
    const cards = projectCards(sessions(rows), workspaces, new Map(), {}, { active: 'ready' })
    expect(cards.map(card => card.column)).toEqual(['idle', 'idle', 'blocked', 'done'])
    expect(cards[0]).toMatchObject({ running: false, goal: { roundsStarted: 12, goal: { maxGoalRounds: 40 } } })
    expect(cards[2]?.goal?.goal.blockedReason?.message).toBe('Select an authentication provider')
    expect(aggregateStats(cards).completed).toBe(1)
  })

  it('lets current execution, failures, pending input, and queued work override completed goals', () => {
    const row = summary('task', { blank: false, projectionValues: { goal: goal('complete') } })
    const project = (running: boolean, lastAgentError: string | null, queueLength: number, pending = new Map()) =>
      projectCards(sessions([row]), workspaces, pending, { task: { running, lastAgentError, queueLength } }, {})[0]!
    expect(project(true, null, 0).column).toBe('running')
    expect(project(false, 'Failed', 0).column).toBe('blocked')
    expect(project(false, null, 1)).toMatchObject({ column: 'idle', queueLength: 1 })
    expect(project(true, null, 0, new Map([[sid('task'), { pendingInteraction: { key: 'q1', kind: 'question', sessionId: sid('task') } }]])).column).toBe('waiting')
  })

  it('clears removed goal and failure fields while retaining unrelated card identities', () => {
    const project = createCardProjector()
    const first = sessions([
      summary('one', { blank: false, projectionValues: { goal: goal('blocked') } }), summary('two'),
    ])
    const before = project(first, workspaces, new Map(), { one: { running: false, lastAgentError: 'failure', queueLength: 0 } }, {})
    const after = project(sessions([summary('one', { blank: false, projectionValues: { goal: null } }), first.byId[sid('two')]!]), workspaces, new Map(), {}, {})
    expect(after[0]).not.toBe(before[0])
    expect(after[0]).not.toHaveProperty('goal')
    expect(after[0]).not.toHaveProperty('failure')
    expect(after[0]?.column).toBe('idle')
    expect(after[1]).toBe(before[1])
  })

  it('recomputes attention when an interaction is replaced or cleared', () => {
    const row = summary('one', { running: true })
    const reason = (kind?: string) => {
      const pending: SessionStatusSnapshot = new Map(kind === undefined ? [] : [[sid('one'), { pendingInteraction: { key: kind, kind, sessionId: sid('one') } }]])
      return attentionReason(projectCards(sessions([row]), workspaces, pending, {}, {})[0]!, 80)
    }
    expect(reason('approval')).toBe('approval')
    expect(reason('question')).toBe('question')
    expect(reason('external-domain')).toBe('interaction')
    expect(reason()).toBeUndefined()
  })

  it('projects model, token, step, and context facts without inventing missing metrics', () => {
    const cards = projectCards(sessions([summary('metrics', {
      projectionValues: {
        modelSelection: { lastUsed: null, next: { provider: 'deepseek', model: 'chat' } },
        agentPreset: 'headless',
        tokenUsage: { uncachedInputTokens: 10, cacheReadTokens: 4, cacheWriteTokens: 2, outputTokens: 5 } as never,
      },
    })], {
      [sid('metrics')]: {
        values: {
          sessionStats: { steps: 3 },
          contextPressure: { projectedTokens: 50, pressureTokens: 40, contextWindow: 100 },
        },
      } as never,
    }), { ...workspaces, items: [], archivedSessionIds: [] }, new Map(), {}, {})
    expect(cards[0]).toMatchObject({
      provider: 'deepseek', model: 'chat', preset: 'headless', steps: 3,
      totalTokens: 21, contextPercent: 50,
    })
    expect(cards[0]).not.toHaveProperty('cost')
    expect(cards[0]).not.toHaveProperty('toolCalls')
  })

  it('filters archived and attention cards, searches, groups, sorts, and aggregates', () => {
    const cards: BoardCard[] = [
      { id: 'a', title: 'Alpha', workspaceId: 'one', workspace: 'One', column: 'waiting', archived: false, running: false, waiting: true, updatedAt: 10, blank: false, totalTokens: 20, contextPercent: 20 },
      { id: 'b', title: 'Beta', workspaceId: 'two', workspace: 'Two', column: 'done', archived: true, running: false, waiting: false, updatedAt: 30, blank: false, totalTokens: 5, contextPercent: 90 },
      { id: 'c', title: 'Gamma', workspaceId: 'one', workspace: 'One', column: 'running', archived: false, running: true, waiting: false, updatedAt: 20, blank: false, model: 'reasoner' },
    ]
    expect(visible(cards)).toEqual(['c', 'a'])
    expect(visible(cards, { includeArchived: true, status: 'attention' })).toEqual(['b', 'a'])
    expect(visible(cards, {}, 'reasoner')).toEqual(['c'])
    expect(visible(cards, { sort: 'tokens' })).toEqual(['a', 'c'])
    expect(visible(cards, { includeArchived: true, sort: 'risk' })).toEqual(['b', 'a', 'c'])
    expect([...groupCards(cards).keys()]).toEqual(['One', 'Two'])
    expect(aggregateStats(cards)).toMatchObject({ visible: 3, running: 1, waiting: 1, completed: 1, tokens: 25, averageContext: 55, workspaces: 2 })
  })

  it('filters by workspace, status, preset/model/provider, and active-only', () => {
    const cards: BoardCard[] = [
      { id: 'a', title: 'A', workspaceId: 'one', column: 'running', archived: false, running: true, waiting: false, updatedAt: 10, blank: false, preset: 'headless', model: 'reasoner' },
      { id: 'b', title: 'B', workspaceId: 'two', column: 'waiting', archived: false, running: false, waiting: true, updatedAt: 20, blank: false, model: 'chat' },
      { id: 'c', title: 'C', workspaceId: 'one', column: 'done', archived: false, running: false, waiting: false, updatedAt: 30, blank: false, provider: 'deepseek' },
    ]
    expect(visible(cards, { workspace: 'one' })).toEqual(['c', 'a'])
    expect(visible(cards, { status: 'waiting' })).toEqual(['b'])
    expect(visible(cards, { presetModel: 'headless' })).toEqual(['a'])
    expect(visible(cards, { presetModel: 'reasoner' })).toEqual(['a'])
    expect(visible(cards, { presetModel: 'deepseek' })).toEqual(['c'])
    expect(visible(cards, { activeOnly: true })).toEqual(['b', 'a'])
  })

  it('keeps never-started cards by default and hides them on request', () => {
    const cards: BoardCard[] = [
      { id: 'never', title: 'Never', workspaceId: 'one', column: 'inbox', archived: false, running: false, waiting: false, updatedAt: 10, blank: true },
      { id: 'started', title: 'Started', workspaceId: 'one', column: 'idle', archived: false, running: false, waiting: false, updatedAt: 20, blank: false },
    ]
    expect(visible(cards)).toEqual(['started', 'never'])
    expect(visible(cards, { hideBlank: true })).toEqual(['started'])
    expect(visible(cards, { hideBlank: true, status: 'inbox' })).toEqual([])
  })
})

describe('finished-agent catch-up', () => {
  const reviewedNone: SessionStatusSnapshot = new Map()

  it('projects the shell reminder, the observed finish, and delegated children', () => {
    const rows = [
      summary('agent-a', {
        blank: false,
        projectionValues: {
          agentPreset: 'headless',
          subagentCatalog: [{ id: 'child-one' }, { id: 'child-two' }],
        } as never,
      }),
      summary('agent-b', { blank: false }),
    ]
    const status: SessionStatusSnapshot = new Map([[sid('agent-a'), { completionUnread: true }]])
    const cards = projectCards(
      sessions(rows), { ...workspaces, items: [], archivedSessionIds: [] }, status, {},
      {}, { 'agent-a': { startedAt: 1_000, finishedAt: 61_000 } },
    )
    expect(cards[0]).toMatchObject({
      id: 'agent-a', unread: true, startedAt: 1_000, finishedAt: 61_000, childCount: 2, preset: 'headless',
    })
    expect(cards[1]).not.toHaveProperty('unread')
    expect(cards[1]).not.toHaveProperty('finishedAt')
    expect(cards[1]).not.toHaveProperty('childCount')
  })

  it('does not advertise a catch-up for a session that started working again', () => {
    const status: SessionStatusSnapshot = new Map([[sid('busy'), { completionUnread: true }]])
    const cards = projectCards(
      sessions([summary('busy', { blank: false, running: true })]),
      { ...workspaces, items: [], archivedSessionIds: [] }, status, {}, {},
    )
    expect(cards[0]?.column).toBe('running')
    expect(cards[0]).not.toHaveProperty('unread')
  })

  it('counts only children the agent tree can open', () => {
    const cards = projectCards(sessions([summary('one', {
      blank: false,
      projectionValues: {
        subagentCatalog: [
          { id: 'child-one', mode: 'continuable' },
          { id: 'child-two', mode: 'external' },
        ],
      } as never,
    })]), { ...workspaces, items: [], archivedSessionIds: [] }, new Map(), {}, {})
    expect(cards[0]?.childCount).toBe(1)

    const externalOnly = projectCards(sessions([summary('two', {
      blank: false,
      projectionValues: { subagentCatalog: [{ id: 'outside', mode: 'external' }] } as never,
    })]), { ...workspaces, items: [], archivedSessionIds: [] }, new Map(), {}, {})
    expect(externalOnly[0]).not.toHaveProperty('childCount')
  })

  it('orders the rail by observed finish, then prompt time, and bounds the rows', () => {
    const cards: BoardCard[] = [
      { id: 'old-finish', title: 'Old', column: 'idle', archived: false, running: false, waiting: false, updatedAt: 90, blank: false, unread: true, finishedAt: 10 },
      { id: 'new-finish', title: 'New', column: 'idle', archived: false, running: false, waiting: false, updatedAt: 20, blank: false, unread: true, finishedAt: 80 },
      { id: 'unobserved', title: 'Unobserved', column: 'idle', archived: false, running: false, waiting: false, updatedAt: 70, blank: false, unread: true },
      { id: 'reviewed', title: 'Reviewed', column: 'idle', archived: false, running: false, waiting: false, updatedAt: 99, blank: false, finishedAt: 99 },
      { id: 'archived', title: 'Archived', column: 'idle', archived: true, running: false, waiting: false, updatedAt: 99, blank: false, unread: true, finishedAt: 99 },
    ]
    expect(catchUpCards(cards, 8).map(card => card.id)).toEqual(['new-finish', 'unobserved', 'old-finish'])
    expect(catchUpCards(cards, 1).map(card => card.id)).toEqual(['new-finish'])
    expect(catchUpCards(cards, cards.length)).toHaveLength(3)
  })

  it('treats an observed finish as recent activity', () => {
    const cards: BoardCard[] = [
      { id: 'prompted-now', title: 'A', column: 'idle', archived: false, running: false, waiting: false, updatedAt: 900, blank: false },
      { id: 'finished-now', title: 'B', column: 'idle', archived: false, running: false, waiting: false, updatedAt: 10, blank: false, finishedAt: 950 },
      { id: 'running-now', title: 'C', column: 'running', archived: false, running: true, waiting: false, updatedAt: 10, blank: false, startedAt: 940 },
    ]
    expect(visible(cards, { sort: 'recent' })).toEqual(['finished-now', 'running-now', 'prompted-now'])
    expect(visible(cards, { sort: 'oldest' })).toEqual(['prompted-now', 'running-now', 'finished-now'])
  })

  it('sorts by observed finish with the prompt time as the fallback', () => {
    const cards: BoardCard[] = [
      { id: 'prompted', title: 'A', column: 'idle', archived: false, running: false, waiting: false, updatedAt: 500, blank: false },
      { id: 'finished-earlier', title: 'B', column: 'idle', archived: false, running: false, waiting: false, updatedAt: 10, blank: false, finishedAt: 100 },
      { id: 'finished-later', title: 'C', column: 'idle', archived: false, running: false, waiting: false, updatedAt: 10, blank: false, finishedAt: 900 },
    ]
    expect(visible(cards, { sort: 'finished' })).toEqual(['finished-later', 'prompted', 'finished-earlier'])
  })

  it('keeps a watched finish idle and out of the stale-running warning', () => {
    const cards = projectCards(
      sessions([summary('stopped', { blank: false })]),
      { ...workspaces, items: [], archivedSessionIds: [] },
      reviewedNone, {}, {}, { stopped: { finishedAt: 5 } },
    )
    expect(cards[0]?.column).toBe('idle')
    expect(staleMinutes(cards[0]!)).toBeUndefined()
  })
})

describe('drop placement', () => {
  const card = (id: string, column: BoardColumn, blank = true): BoardCard => ({
    id, title: id, column, archived: false, running: false, waiting: false, updatedAt: 1, blank,
  })
  it('lands known blank Inbox/Ready cards and ignores every other drop', () => {
    const cards = [card('blank', 'inbox'), card('worked', 'done', false), card('run', 'running', false)]
    expect(dropColumn('blank', 'ready', cards)).toBe('ready')
    expect(dropColumn('new', 'inbox', cards)).toBeUndefined()
    expect(dropColumn('worked', 'inbox', cards)).toBeUndefined()
    expect(dropColumn('run', 'ready', cards)).toBeUndefined()
    expect(dropColumn('', 'ready', cards)).toBeUndefined()
    expect(dropColumn('blank', 'running', cards)).toBeUndefined()
    expect(dropColumn('blank', 'waiting', cards)).toBeUndefined()
    expect(dropColumn('blank', 'blocked', cards)).toBeUndefined()
    expect(dropColumn('blank', 'done', cards)).toBeUndefined()
  })
})

describe('stale running cards', () => {
  const card = (overrides: Partial<BoardCard> = {}): BoardCard => ({
    id: 'x', title: 'x', column: 'running', archived: false, running: true, waiting: false,
    updatedAt: 0, blank: false, ...overrides,
  })
  const now = STALE_RUNNING_MINUTES * 60_000

  it('measures inactivity from the latest known activity, including a turn start', () => {
    const staleFromStart = card({ updatedAt: now - 60 * 60_000, startedAt: now - 20 * 60_000 })
    expect(staleMinutes(staleFromStart, now)).toBe(20)
    const freshStart = card({ updatedAt: now - 60 * 60_000, startedAt: now - 60_000 })
    expect(staleMinutes(freshStart, now)).toBeUndefined()
  })

  it('reports inactivity only for running cards that stopped reporting', () => {
    expect(staleMinutes(card(), now)).toBe(STALE_RUNNING_MINUTES)
    expect(staleMinutes(card({ updatedAt: now - 60_000 }), now)).toBeUndefined()
    expect(staleMinutes(card(), now - 1)).toBeUndefined()
    expect(staleMinutes(card({ column: 'idle', running: false }), now)).toBeUndefined()
    expect(staleMinutes(card({ column: 'waiting', waiting: true }), now)).toBeUndefined()
  })
})

describe('context progress tone', () => {
  it('stays ok below the warning threshold and escalates at and above it', () => {
    expect(contextTone(0, 80)).toBe('ok')
    expect(contextTone(79, 80)).toBe('ok')
    expect(contextTone(80, 80)).toBe('warn')
    expect(contextTone(95, 80)).toBe('warn')
    expect(contextTone(99, 80)).toBe('warn')
  })

  it('treats full capacity as critical regardless of the threshold', () => {
    expect(contextTone(100, 80)).toBe('critical')
    expect(contextTone(100, 100)).toBe('critical')
  })
})

describe('workspace grouping and projection fallbacks', () => {
  const card = (id: string, overrides: Partial<BoardCard> = {}): BoardCard => ({
    id, title: id, column: 'idle', archived: false, running: false, waiting: false,
    updatedAt: 1, blank: false, ...overrides,
  })

  it('keeps Ungrouped last and separates distinct workspace ids with duplicate titles', () => {
    const grouped = groupCards([
      card('loose'),
      card('a', { workspaceId: 'ws-1', workspace: 'App' }),
      card('b', { workspaceId: 'ws-2', workspace: 'App' }),
      card('c', { workspaceId: 'ws-1', workspace: 'App' }),
    ])
    expect([...grouped.keys()]).toEqual(['App (ws-1)', 'App (ws-2)', ''])
    expect(grouped.get('App (ws-1)')?.map(item => item.id)).toEqual(['a', 'c'])
    expect(grouped.get('App (ws-2)')?.map(item => item.id)).toEqual(['b'])
    expect(grouped.get('')?.map(item => item.id)).toEqual(['loose'])
  })

  it('reads subagentCatalog from projectionsBySession and ignores malformed entries', () => {
    const cards = projectCards(sessions([summary('one', { blank: false })], {
      [sid('one')]: {
        values: {
          subagentCatalog: [null, {}, { id: 'ext', mode: 'external' }, { id: 'child-1', mode: 'continuable' }],
        },
      } as never,
    }), { ...workspaces, items: [], archivedSessionIds: [] }, new Map(), {}, {})
    expect(cards[0]?.childCount).toBe(1)
  })
})
