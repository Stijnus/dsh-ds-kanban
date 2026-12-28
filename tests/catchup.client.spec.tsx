// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { BoardCard } from '../src/client/board.ts'
import { KanbanBoard, TaskCard } from '../src/client/KanbanBoard.tsx'
import type { KanbanBoardProps } from '../src/client/contracts.ts'
import { en, type KanbanKey } from '../src/client/locales.ts'
import { DEFAULT_SETTINGS } from '../src/settings.ts'

afterEach(cleanup)

const HOUR = 3_600_000

const translate = (dictionary: Record<KanbanKey, string>): KanbanBoardProps['t'] => (key, values) => {
  const copy: Record<string, string> = dictionary
  let value = copy[key]
  if (value === undefined) throw new Error(`Missing translation: ${key}`)
  for (const [name, replacement] of Object.entries(values ?? {})) value = value.replaceAll(`{${name}}`, String(replacement))
  return value
}

const row = (id: SessionId, overrides: Partial<SessionSummary> = {}): SessionSummary => ({
  id, displayTitle: String(id), blank: false, running: false, updatedAt: Date.now() - 2 * HOUR, retainedBy: {},
  projectionValues: { agentPreset: 'headless', modelSelection: { lastUsed: null, next: { provider: 'deepseek', model: 'chat' } } },
  ...overrides,
})

const twoSessions: SessionListState = {
  ids: ['older' as SessionId, 'newer' as SessionId],
  byId: {
    ['older' as SessionId]: row('older' as SessionId),
    ['newer' as SessionId]: row('newer' as SessionId),
  } as unknown as SessionListState['byId'],
  phase: 'ready',
  projectionsBySession: {},
}

const workspaces: WorkspaceSnapshot = {
  phase: 'ready', state: 'idle', error: null, pinnedSessionIds: [], archivedSessionIds: [],
  items: [{
    workspaceId: 'repo' as never, title: 'Harness', path: '/repo',
    sessionIds: ['older' as SessionId, 'newer' as SessionId],
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  }],
}

/** Two agents that both stopped outside the main view, newest finish second. */
function unreadBoard(overrides: Record<string, unknown> = {}): KanbanBoardProps {
  const now = Date.now()
  return {
    t: translate(en),
    useStore: (select: (snapshot: { newTaskOpen: boolean; error: undefined }) => unknown) =>
      select({ newTaskOpen: false, error: undefined }),
    useKanbanSettings: (select: (snapshot: { value: unknown; mode: 'memory' }) => unknown) =>
      select({ value: DEFAULT_SETTINGS, mode: 'memory' }),
    useSessions: (select: (snapshot: SessionListState) => unknown) => select(twoSessions),
    useWorkspaces: (select: (snapshot: WorkspaceSnapshot) => unknown) => select(workspaces),
    useSessionStatus: (select: (snapshot: Map<string, unknown>) => unknown) => select(new Map([
      ['older', { completionUnread: true }],
      ['newer', { completionUnread: true }],
    ])),
    useRuntime: (select: (snapshot: Record<string, unknown>) => unknown) => select({}),
    useCompletions: (select: (snapshot: Record<string, unknown>) => unknown) => select({
      older: { startedAt: now - 40 * 60_000, finishedAt: now - 2 * HOUR },
      newer: { startedAt: now - 30 * 60_000, finishedAt: now - 5 * 60_000 },
    }),
    useConnectionGeneration: (select: (snapshot: number) => unknown) => select(1),
    actions: { close: vi.fn(), setNewTaskOpen: vi.fn(), setError: vi.fn() },
    openTask: vi.fn(), refresh: vi.fn(async () => {}), archiveTask: vi.fn(async () => {}),
    cancelTask: vi.fn(async () => {}), copyTaskId: vi.fn(async () => {}),
    createTask: vi.fn(async () => 'created' as SessionId), listPresets: vi.fn(async () => []),
    setSetting: vi.fn(async () => {}), setManual: vi.fn(async () => {}),
    setSubagentCatalogOpen: vi.fn(), refreshSubagents: vi.fn(async () => {}), openSubagent: vi.fn(),
    ...overrides,
  } as unknown as KanbanBoardProps
}

describe('catch-up rail', () => {
  it('lists unreviewed finishes newest first with the agent that worked each one', () => {
    const view = render(<KanbanBoard {...unreadBoard()} />)
    const rail = screen.getByRole('region', { name: 'Catch up on finished agents' })
    const items = [...rail.querySelectorAll<HTMLElement>('.dsk-catchup-card')]
    expect(items.map(item => item.dataset.catchupId)).toEqual(['newer', 'older'])
    expect(items[0]?.textContent).toContain('Harness · headless · deepseek/chat')
    expect(within(rail).getByText('Unreviewed: 2')).toBeTruthy()
    // Arrivals are announced from a live region that always exists on the board.
    expect(view.container.querySelector('.dsk-sr-only')?.textContent).toBe('Unreviewed: 2')
    // The button name is the visible row, so time, agent and counts reach a screen reader.
    const name = screen.getByRole('button', { name: /newer.*Harness · headless · deepseek\/chat.*Finished/ })
    expect(name).toBeTruthy()
  })

  it('opens the conversation behind a row, which is what clears the reminder', () => {
    const board = unreadBoard()
    render(<KanbanBoard {...board} />)
    fireEvent.click(document.querySelector<HTMLElement>('[data-catchup-id="older"]')!)
    expect(board.openTask).toHaveBeenCalledWith('older')
  })

  it('shows the prompt time when no stop was observed instead of a blank timestamp', () => {
    render(<KanbanBoard {...unreadBoard({ useCompletions: (select: (snapshot: Record<string, unknown>) => unknown) => select({}) })} />)
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]?.textContent).toContain('Last prompt')
  })

  it('collapses on request and reports rows beyond the rendered page', () => {
    render(<KanbanBoard {...unreadBoard({
      useSessions: (select: (snapshot: SessionListState) => unknown) => select({
        ...twoSessions,
        ids: Array.from({ length: 11 }, (_, index) => `task-${index}` as SessionId),
        byId: Object.fromEntries(Array.from({ length: 11 }, (_, index) => [
          `task-${index}`, row(`task-${index}` as SessionId),
        ])) as unknown as SessionListState['byId'],
      }),
      useSessionStatus: (select: (snapshot: Map<string, unknown>) => unknown) => select(new Map(
        Array.from({ length: 11 }, (_, index) => [`task-${index}`, { completionUnread: true }]),
      )),
      useCompletions: (select: (snapshot: Record<string, unknown>) => unknown) => select(
        Object.fromEntries(Array.from({ length: 11 }, (_, index) => [
          `task-${index}`, { finishedAt: Date.now() - index * 60_000 },
        ])),
      ),
    })} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(8)
    fireEvent.click(screen.getByRole('button', { name: 'Show all 11' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(11)
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Show' }).getAttribute('aria-expanded')).toBe('false')
  })

  it('stays expanded after clicking Show all when new finished agents arrive', () => {
    const makeBoard = (count: number) => unreadBoard({
      useSessions: (select: (snapshot: SessionListState) => unknown) => select({
        ...twoSessions,
        ids: Array.from({ length: count }, (_, index) => `task-${index}` as SessionId),
        byId: Object.fromEntries(Array.from({ length: count }, (_, index) => [
          `task-${index}`, row(`task-${index}` as SessionId),
        ])) as unknown as SessionListState['byId'],
      }),
      useSessionStatus: (select: (snapshot: Map<string, unknown>) => unknown) => select(new Map(
        Array.from({ length: count }, (_, index) => [`task-${index}`, { completionUnread: true }]),
      )),
      useCompletions: (select: (snapshot: Record<string, unknown>) => unknown) => select(
        Object.fromEntries(Array.from({ length: count }, (_, index) => [
          `task-${index}`, { finishedAt: Date.now() - index * 60_000 },
        ])),
      ),
    })
    const view = render(<KanbanBoard {...makeBoard(10)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Show all 10' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(10)
    view.rerender(<KanbanBoard {...makeBoard(11)} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(11)
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull()
  })
})

describe('card completion copy', () => {
  const card = (overrides: Partial<BoardCard> = {}): BoardCard => ({
    id: 'one', title: 'Upgrade authentication', column: 'idle', archived: false,
    running: false, waiting: false, updatedAt: Date.now() - 26 * HOUR, blank: false,
    ...overrides,
  })
  const props = unreadBoard()

  it('distinguishes a watched finish from the last human prompt', () => {
    const finished = render(<TaskCard
      card={card({ unread: true, startedAt: Date.now() - 40 * 60_000, finishedAt: Date.now() - 3.5 * HOUR })}
      settings={DEFAULT_SETTINGS}
      props={props}
    />)
    expect(finished.container.textContent).toContain('Unreviewed')
    expect(finished.container.textContent).toContain('Finished 3h ago')
    expect(finished.container.textContent).not.toContain('Last prompt')
    finished.unmount()

    const prompted = render(<TaskCard card={card()} settings={DEFAULT_SETTINGS} props={props} />)
    expect(prompted.container.textContent).toContain('Last prompt 1d ago')
    prompted.unmount()

    const working = render(<TaskCard card={card({ column: 'running', running: true })} settings={DEFAULT_SETTINGS} props={props} />)
    expect(working.container.textContent).toContain('Working now')
  })

  it('shows the observed turn duration when both bounds are known', () => {
    const view = render(<TaskCard
      card={card({ startedAt: 1_000, finishedAt: 1_000 + 6 * 60_000 })}
      settings={DEFAULT_SETTINGS}
      props={props}
    />)
    expect(view.container.textContent).toContain('ran 6m')
  })
})
