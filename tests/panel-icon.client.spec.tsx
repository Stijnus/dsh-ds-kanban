// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionStatusSnapshot } from '../src/client/board.ts'
import { PanelCount, PanelIcon, type PanelCountProps } from '../src/client/PanelIcon.tsx'
import { DEFAULT_SETTINGS } from '../src/settings.ts'

afterEach(cleanup)

const sid = (value: string) => value as SessionId

const sessions = (rows: readonly SessionSummary[]): SessionListState => ({
  ids: rows.map(row => row.id),
  byId: Object.fromEntries(rows.map(row => [row.id, row])) as unknown as SessionListState['byId'],
  phase: 'ready',
  projectionsBySession: {},
})

const workspaces = (ids: readonly SessionId[]): WorkspaceSnapshot => ({
  phase: 'ready', state: 'idle', error: null,
  items: [{
    workspaceId: 'repo' as never,
    title: 'Harness',
    path: '/repo',
    sessionIds: ids,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }],
  archivedSessionIds: [],
  pinnedSessionIds: [],
})

function countProps(
  list: SessionListState,
  status: SessionStatusSnapshot,
  wide = true,
): PanelCountProps {
  const title = (key: string, params?: Record<string, unknown>) =>
    key === 'sidebar.attention' ? `${String(params?.count)} tasks need attention` : key
  return {
    t: title,
    wide,
    useKanbanSettings: (select: (snapshot: { value: typeof DEFAULT_SETTINGS }) => unknown) =>
      select({ value: DEFAULT_SETTINGS }),
    useRuntime: (select: (snapshot: Record<string, never>) => unknown) => select({}),
    useSessions: (select: (snapshot: SessionListState) => unknown) => select(list),
    useWorkspaces: (select: (snapshot: WorkspaceSnapshot) => unknown) =>
      select(workspaces(list.ids)),
    useSessionStatus: (select: (snapshot: SessionStatusSnapshot) => unknown) => select(status),
  } as unknown as PanelCountProps
}

function waitingProps(wide = true): PanelCountProps {
  const waiting = sid('wait')
  return countProps(
    sessions([{ id: waiting, displayTitle: 'Waiting task', running: true, blank: false, updatedAt: 1, retainedBy: {} }]),
    new Map([[waiting, { pendingInteraction: { kind: 'approval', key: 'approval:1', sessionId: waiting } }]]),
    wide,
  )
}

describe('panel icon', () => {
  it('renders the checklist glyph at the requested size and leaves the count to the trailing slot', () => {
    const view = render(<PanelIcon size={16} />)
    expect(view.container.querySelector('svg')?.getAttribute('width')).toBe('16')
    expect(view.container.querySelector('.dsk-panel-count')).toBeNull()
    expect(view.container.querySelector('.dsk-panel-mark')).toBeNull()
  })
})

describe('panel attention count', () => {
  it('shows the live count at the row end in the expanded sidebar', () => {
    const view = render(<PanelCount {...waitingProps()} />)
    const count = view.container.querySelector('.dsk-panel-count')
    expect(count?.getAttribute('title')).toBe('1 tasks need attention')
    expect(count?.hasAttribute('data-wide')).toBe(true)
    expect(count?.querySelector('[aria-hidden="true"]')?.textContent).toBe('1')
    expect(count?.querySelector('.dsk-panel-sr')?.textContent).toBe('1 tasks need attention')
  })

  it('keeps a compact dot with the accessible description in the collapsed rail', () => {
    const view = render(<PanelCount {...waitingProps(false)} />)
    const count = view.container.querySelector('.dsk-panel-count')
    expect(count?.hasAttribute('data-wide')).toBe(false)
    expect(count?.querySelector('[aria-hidden="true"]')).toBeNull()
    expect(count?.querySelector('.dsk-panel-sr')?.textContent).toBe('1 tasks need attention')
  })

  it('renders nothing when no task needs attention', () => {
    const view = render(<PanelCount {...countProps(sessions([]), new Map())} />)
    expect(view.container.querySelector('.dsk-panel-count')).toBeNull()
  })

  it('excludes archived attention tasks unless includeArchived is enabled', () => {
    const archivedId = sid('archived-wait')
    const base = countProps(
      sessions([{ id: archivedId, displayTitle: 'Archived task', running: false, blank: false, updatedAt: 1, retainedBy: {} }]),
      new Map([[archivedId, { pendingInteraction: { kind: 'approval', key: 'approval:2', sessionId: archivedId } }]]),
    )
    const withArchived = {
      ...base,
      useWorkspaces: (select: (snapshot: WorkspaceSnapshot) => unknown) =>
        select({ ...workspaces([archivedId]), archivedSessionIds: [archivedId] }),
    } as unknown as PanelCountProps
    const hidden = render(<PanelCount {...withArchived} />)
    expect(hidden.container.querySelector('.dsk-panel-count')).toBeNull()
    hidden.unmount()

    const shown = render(<PanelCount {...{
      ...withArchived,
      useKanbanSettings: (select: (snapshot: { value: typeof DEFAULT_SETTINGS }) => unknown) =>
        select({ value: { ...DEFAULT_SETTINGS, includeArchived: true } }),
    } as unknown as PanelCountProps} />)
    expect(shown.container.querySelector('.dsk-panel-count')?.querySelector('[aria-hidden="true"]')?.textContent).toBe('1')
  })
})
