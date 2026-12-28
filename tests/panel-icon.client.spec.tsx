// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionStatusSnapshot } from '../src/client/board.ts'
import { PanelIcon, type PanelIconProps } from '../src/client/PanelIcon.tsx'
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

function panelProps(
  list: SessionListState,
  status: SessionStatusSnapshot,
  size?: number,
): PanelIconProps {
  const title = (key: string, params?: Record<string, unknown>) =>
    key === 'sidebar.attention' ? `${String(params?.count)} tasks need attention` : key
  return {
    t: title,
    useKanbanSettings: (select: (snapshot: { value: typeof DEFAULT_SETTINGS }) => unknown) =>
      select({ value: DEFAULT_SETTINGS }),
    useRuntime: (select: (snapshot: Record<string, never>) => unknown) => select({}),
    useSessions: (select: (snapshot: SessionListState) => unknown) => select(list),
    useWorkspaces: (select: (snapshot: WorkspaceSnapshot) => unknown) =>
      select(workspaces(list.ids)),
    useSessionStatus: (select: (snapshot: SessionStatusSnapshot) => unknown) => select(status),
    size,
  } as unknown as PanelIconProps
}

describe('panel icon attention badge', () => {
  it('overlays the live attention count and keeps the requested glyph size', () => {
    const waiting = sid('wait')
    const view = render(<PanelIcon {...panelProps(
      sessions([{ id: waiting, displayTitle: 'Waiting task', running: true, blank: false, updatedAt: 1, retainedBy: {} }]),
      new Map([[waiting, { pendingInteraction: { kind: 'approval', key: 'approval:1', sessionId: waiting } }]]),
      16,
    )} />)
    const badge = view.container.querySelector('.dsk-panel-badge')
    expect(badge?.textContent).toBe('1')
    expect(badge?.getAttribute('title')).toBe('1 tasks need attention')
    expect(view.container.querySelector('svg')?.getAttribute('width')).toBe('16')
  })

  it('renders only the glyph when no task needs attention', () => {
    const view = render(<PanelIcon {...panelProps(sessions([]), new Map())} />)
    expect(view.container.querySelector('.dsk-panel-badge')).toBeNull()
    expect(view.container.querySelector('svg')).not.toBeNull()
  })

  it('excludes archived attention tasks unless includeArchived is enabled', () => {
    const archivedId = sid('archived-wait')
    const base = panelProps(
      sessions([{ id: archivedId, displayTitle: 'Archived task', running: false, blank: false, updatedAt: 1, retainedBy: {} }]),
      new Map([[archivedId, { pendingInteraction: { kind: 'approval', key: 'approval:2', sessionId: archivedId } }]]),
    )
    const withArchived = {
      ...base,
      useWorkspaces: (select: (snapshot: WorkspaceSnapshot) => unknown) =>
        select({ ...workspaces([archivedId]), archivedSessionIds: [archivedId] }),
    } as unknown as PanelIconProps
    const hidden = render(<PanelIcon {...withArchived} />)
    expect(hidden.container.querySelector('.dsk-panel-badge')).toBeNull()
    hidden.unmount()

    const shown = render(<PanelIcon {...{
      ...withArchived,
      useKanbanSettings: (select: (snapshot: { value: typeof DEFAULT_SETTINGS }) => unknown) =>
        select({ value: { ...DEFAULT_SETTINGS, includeArchived: true } }),
    } as unknown as PanelIconProps} />)
    expect(shown.container.querySelector('.dsk-panel-badge')?.textContent).toBe('1')
  })
})
