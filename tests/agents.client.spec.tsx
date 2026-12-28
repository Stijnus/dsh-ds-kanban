// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import { AgentTree } from '../src/client/AgentTree.tsx'
import { projectAgentTree } from '../src/client/agent-tree.ts'
import { AgentList } from '../src/client/AgentList.tsx'
import type { KanbanBoardProps } from '../src/client/contracts.ts'
import { en, zh, type KanbanKey } from '../src/client/locales.ts'

afterEach(cleanup)
const parent = 'parent' as SessionId
const child = 'child' as SessionId

/** Host-generation catalog rows used by the legacy parent-addressed map. */
interface LegacyCatalogEntry {
  readonly kind?: 'child' | 'diagnostic' | 'external'
  readonly id: SessionId
  readonly label?: string
  readonly activity?: 'running' | 'inactive'
  readonly hasChildren?: boolean
  readonly mode?: string
  readonly reason?: string
}

interface LegacyCatalog {
  readonly state: 'loading' | 'ready' | 'error'
  readonly error?: { readonly message?: string } | null
  readonly entries: readonly LegacyCatalogEntry[]
}

/**
 * The alpha host generation published parent-addressed catalogs on the list
 * snapshot; 0.2.x moved them onto projection values. The tree still prefers
 * the legacy map when a host supplies it, so the fixtures keep exercising it.
 */
type LegacySessionListState = SessionListState & {
  subagentsByParent: Record<string, LegacyCatalog>
}

function fixture(dictionary: Record<KanbanKey, string> = en) {
  const state: LegacySessionListState = {
    ids: [parent], byId: {} as SessionListState['byId'], phase: 'ready', projectionsBySession: {},
    subagentsByParent: { [parent]: { state: 'ready', error: null, entries: [
      { kind: 'child', id: child, label: 'Research', activity: 'running', hasChildren: false, mode: 'continuable' },
    ] } },
  }
  const props = {
    useSessions: (select: (value: SessionListState) => unknown) => select(state),
    useSessionStatus: (select: (value: Map<string, unknown>) => unknown) => select(new Map()),
    setSubagentCatalogOpen: vi.fn(), openSubagent: vi.fn(), refreshSubagents: vi.fn(async () => {}),
    actions: { setError: vi.fn() },
    t: (key: KanbanKey, values: Record<string, unknown> = {}) => Object.entries(values).reduce<string>(
      (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), dictionary[key],
    ),
  } as unknown as KanbanBoardProps
  return { state, props }
}

describe('expanded agents', () => {
  it.each([['en', en], ['zh', zh]] as const)('records catalog-only agent presentation in %s', (_locale, dictionary) => {
    const { props } = fixture(dictionary)
    const view = render(<AgentList parentId={parent} props={props} ancestors={[parent]} />)
    expect(view.container.textContent).toMatchSnapshot()
  })

  it('subscribes only while expanded and opens the durable child address', () => {
    const { props } = fixture()
    const view = render(<AgentList parentId={parent} props={props} ancestors={[parent]} />)
    expect(props.setSubagentCatalogOpen).toHaveBeenCalledExactlyOnceWith(parent, true)
    fireEvent.click(screen.getByRole('button', { name: 'Open agent: Research' }))
    expect(props.openSubagent).toHaveBeenCalledWith({ parentSessionId: parent, childSessionId: child, mode: 'continuable' })
    view.unmount()
    expect(props.setSubagentCatalogOpen).toHaveBeenLastCalledWith(parent, false)
  })

  it('updates live activity and labels the next model without inheriting parent model details', () => {
    const { state, props } = fixture()
    const view = render(<AgentList parentId={parent} props={props} ancestors={[parent]} />)
    expect(screen.getByText('Model details unavailable')).toBeDefined()
    state.byId[child] = { id: child, displayTitle: 'Research', running: false, blank: false, updatedAt: 1, retainedBy: {},
      projectionValues: { modelSelection: { next: { provider: 'deepseek', model: 'reasoner' } } } as never }
    state.subagentsByParent = { [parent]: { state: 'ready', error: null, entries: [
      { kind: 'child', id: child, label: 'Research', activity: 'inactive', hasChildren: false, mode: 'continuable' },
    ] } }
    view.rerender(<AgentList parentId={parent} props={props} ancestors={[parent]} />)
    expect(screen.getByText('Inactive')).toBeDefined()
    expect(screen.getByText('Next model: deepseek/reasoner')).toBeDefined()
    expect(screen.queryByText('Model details unavailable')).toBeNull()
  })

  it('expands descendants only on request and releases both catalogs on unmount', () => {
    const { state, props } = fixture()
    const grandchild = 'grandchild' as SessionId
    state.subagentsByParent = {
      [parent]: { state: 'ready', error: null, entries: [
        { kind: 'child', id: child, label: 'Research', activity: 'running', hasChildren: true, mode: 'continuable' },
      ] },
      [child]: { state: 'ready', error: null, entries: [
        { kind: 'child', id: grandchild, label: 'Verify', activity: 'inactive', hasChildren: false, mode: 'one-shot' },
      ] },
    }
    const view = render(<AgentList parentId={parent} props={props} ancestors={[parent]} />)
    expect(screen.queryByRole('button', { name: 'Open agent: Verify' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show agents' }))
    expect(props.setSubagentCatalogOpen).toHaveBeenCalledWith(child, true)
    fireEvent.click(screen.getByRole('button', { name: 'Open agent: Verify' }))
    expect(props.openSubagent).toHaveBeenCalledWith({ parentSessionId: child, childSessionId: grandchild, mode: 'one-shot' })
    view.unmount()
    expect(props.setSubagentCatalogOpen).toHaveBeenCalledWith(child, false)
    expect(props.setSubagentCatalogOpen).toHaveBeenCalledWith(parent, false)
  })

  it('shows catalog diagnostics and reports a rejected refresh', async () => {
    const { state, props } = fixture()
    state.subagentsByParent = { [parent]: { state: 'ready', error: null, entries: [{ kind: 'diagnostic', id: child, reason: 'unavailable' }] } }
    props.refreshSubagents = vi.fn(async () => { throw new Error('Disconnected') })
    render(<AgentList parentId={parent} props={props} ancestors={[parent]} />)
    expect(screen.getByText('Agent unavailable: unavailable')).toBeDefined()
    expect(screen.queryByRole('button', { name: /Open agent:/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Refresh agents' }))
    await waitFor(() => expect(props.actions.setError).toHaveBeenCalledWith('Disconnected'))
  })
})


describe('whole agent tree', () => {
  function nested() {
    const result = fixture()
    const grandchild = 'grandchild' as SessionId
    result.state.subagentsByParent = {
      [parent]: { state: 'ready', error: null, entries: [
        { kind: 'child', id: child, label: 'Research', activity: 'inactive', hasChildren: true, mode: 'continuable' },
      ] },
      [child]: { state: 'ready', error: null, entries: [
        { kind: 'child', id: grandchild, label: 'Verify', activity: 'running', hasChildren: false, mode: 'one-shot' },
      ] },
    }
    return { ...result, grandchild }
  }

  it('counts descendants while collapsed and keeps filtered matches with their ancestors', () => {
    const { state, props, grandchild } = nested()
    const pending = new Map([[grandchild, { kind: 'approval' }]])
    const status = new Map([[grandchild, { pendingInteraction: { kind: 'approval' } }]])
    Object.assign(props as object, { useSessionStatus: (select: (snapshot: unknown) => unknown) => select(status) })
    const tree = projectAgentTree(parent, state.subagentsByParent, pending, 'waiting')
    expect(tree).toMatchObject({ total: 2, running: 1, awaiting: 1, incomplete: false })
    expect([...tree.visible]).toEqual([grandchild, child])
    const view = render(<AgentTree parentId={parent} props={props} />)
    expect(screen.getByText('2 subagents · 1 running')).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Open agent: Verify' })).toBeNull()
    expect(props.setSubagentCatalogOpen).toHaveBeenCalledWith(child, true)
    fireEvent.click(screen.getByRole('button', { name: 'Show agents' }))
    fireEvent.click(screen.getByRole('button', { name: 'Waiting agents' }))
    expect(screen.getByRole('button', { name: 'Open agent: Verify' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Open agent: Research' })).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Running agents' }))
    expect(screen.getByRole('button', { name: 'Open agent: Verify' })).toBeDefined()
    view.unmount()
    expect(props.setSubagentCatalogOpen).toHaveBeenCalledWith(parent, false)
    expect(props.setSubagentCatalogOpen).toHaveBeenCalledWith(child, false)
  })

  it('discovers missing catalogs, flags failures, and stops observing removed descendants', () => {
    const { state, props } = nested()
    state.subagentsByParent = { [parent]: state.subagentsByParent[parent]! }
    const view = render(<AgentTree parentId={parent} props={props} />)
    expect(screen.getByText('At least 1 subagents · 0 running (partial)')).toBeDefined()
    expect(props.setSubagentCatalogOpen).toHaveBeenCalledWith(child, true)
    state.subagentsByParent = { ...state.subagentsByParent, [child]: { state: 'error', entries: [], error: null } }
    view.rerender(<AgentTree parentId={parent} props={props} />)
    expect(screen.getByText('Some agent catalogs are unavailable. Totals are incomplete.')).toBeDefined()
    state.subagentsByParent = { [parent]: { state: 'ready', entries: [], error: null } }
    view.rerender(<AgentTree parentId={parent} props={props} />)
    expect(screen.getByText('0 subagents · 0 running')).toBeDefined()
    expect(props.setSubagentCatalogOpen).toHaveBeenCalledWith(child, false)
  })

  it('counts each descendant once and terminates on cyclic catalog references', () => {
    const { state } = nested()
    state.subagentsByParent = { ...state.subagentsByParent, [child]: { state: 'ready', error: null, entries: [
      { kind: 'child', id: parent, activity: 'running', hasChildren: true, mode: 'one-shot' },
      { kind: 'child', id: child, activity: 'running', hasChildren: true, mode: 'one-shot' },
    ] } }
    expect(projectAgentTree(parent, state.subagentsByParent, new Map())).toMatchObject({ total: 1, running: 0, incomplete: false })
  })

  it('handles 0.2.x+ catalogs from projectionsBySession, ready empty sessions, and unknown modes', () => {
    const emptySession: SessionListState = {
      ids: [parent],
      byId: { [parent]: { id: parent, displayTitle: 'Parent', running: false, blank: true, updatedAt: 1, retainedBy: {} } } as unknown as SessionListState['byId'],
      phase: 'ready',
      projectionsBySession: {},
    }
    const { props } = fixture()
    Object.assign(props as object, {
      useSessions: (select: (value: SessionListState) => unknown) => select(emptySession),
    })
    const emptyView = render(<AgentTree parentId={parent} props={props} />)
    expect(screen.getByText('0 subagents · 0 running')).toBeDefined()
    expect(screen.queryByText('Loading agents…')).toBeNull()
    emptyView.unmount()

    const fromProjection: SessionListState = {
      ids: [parent],
      byId: {
        [parent]: { id: parent, displayTitle: 'Parent', running: false, blank: false, updatedAt: 1, retainedBy: {} },
      } as unknown as SessionListState['byId'],
      phase: 'ready',
      projectionsBySession: {
        [parent]: {
          state: 'ready',
          error: null,
          values: { subagentCatalog: [{ id: child, createdAt: 1, mode: 'unknown', label: 'Mystery' }] },
        } as never,
      },
    }
    Object.assign(props as object, {
      useSessions: (select: (value: SessionListState) => unknown) => select(fromProjection),
    })
    render(<AgentTree parentId={parent} props={props} />)
    expect(screen.getByText('1 subagents · 0 running')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Show agents' }))
    expect(screen.getByText('Unknown')).toBeDefined()
    expect(screen.queryByText('agents.mode.unknown')).toBeNull()
  })
})
