// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BoardCard } from '../src/client/board.ts'
import type { KanbanBoardProps } from '../src/client/contracts.ts'
import { KanbanBoard, TaskCard } from '../src/client/KanbanBoard.tsx'
import { DEFAULT_SETTINGS } from '../src/settings.ts'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const card = (id: string, column: 'inbox' | 'ready'): BoardCard => ({
  id, title: id, column, archived: false, running: false, waiting: false,
  updatedAt: Date.now(), blank: true,
})

describe('card keyboard navigation', () => {
  it('opens with Enter and moves focus across columns with arrows', () => {
    const openTask = vi.fn()
    const props = boardProps({}, {}, { openTask })
    const view = render(<>
      <TaskCard card={card('one', 'inbox')} settings={DEFAULT_SETTINGS} props={props} />
      <TaskCard card={card('two', 'ready')} settings={DEFAULT_SETTINGS} props={props} />
    </>)
    const first = view.container.querySelector<HTMLElement>('[data-card-id="one"]')!
    const second = view.container.querySelector<HTMLElement>('[data-card-id="two"]')!
    first.focus()
    fireEvent.keyDown(first, { key: 'Enter' })
    expect(openTask).toHaveBeenCalledWith('one')
    fireEvent.keyDown(first, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(second)
  })
})

interface ViewSnapshot { newTaskOpen: boolean; error: string | undefined }

function boardProps(
  state: Partial<ViewSnapshot>,
  actions: Record<string, ReturnType<typeof vi.fn>>,
  injected: Record<string, unknown> = {},
): KanbanBoardProps {
  return {
    t: (key: string) => key,
    useStore: (select: (snapshot: ViewSnapshot) => unknown) => select({
      newTaskOpen: false, error: undefined, ...state,
    }),
    useKanbanSettings: (select: (snapshot: { value: unknown; mode: 'host' | 'memory' }) => unknown) =>
      select({ value: DEFAULT_SETTINGS, mode: 'memory' }),
    useSessions: (select: (snapshot: { phase: string; ids: string[]; byId: Record<string, unknown>; subagentsByParent: Record<string, unknown> }) => unknown) =>
      select({ phase: 'ready', ids: [], byId: {}, subagentsByParent: {} }),
    useWorkspaces: (select: (snapshot: { items: unknown[]; archivedSessionIds: string[] }) => unknown) =>
      select({ items: [], archivedSessionIds: [] }),
    useSessionStatus: (select: (snapshot: Map<string, unknown>) => unknown) => select(new Map()),
    useRuntime: (select: (snapshot: Record<string, unknown>) => unknown) => select({}),
    useCompletions: (select: (snapshot: Record<string, unknown>) => unknown) => select({}),
    useConnectionGeneration: (select: (snapshot: number) => unknown) => select(1),
    actions: {
      close: vi.fn(), setNewTaskOpen: vi.fn(),
      setError: vi.fn(), ...actions,
    },
    openTask: vi.fn(), refresh: vi.fn(async () => {}), archiveTask: vi.fn(async () => {}),
    cancelTask: vi.fn(async () => {}), copyTaskId: vi.fn(async () => {}),
    createTask: vi.fn(async () => 'created'), listPresets: vi.fn(async () => []),
    setSetting: vi.fn(async () => {}), setManual: vi.fn(async () => {}),
    // TaskCard renders its own agent tree, so the card surface needs the catalog seats too.
    setSubagentCatalogOpen: vi.fn(), refreshSubagents: vi.fn(async () => {}), openSubagent: vi.fn(),
    ...injected,
  } as unknown as KanbanBoardProps
}

describe('card context progress bar', () => {
  const cardWithContext = (id: string, contextPercent?: number): BoardCard => ({
    id, title: id, column: 'running', archived: false, running: true, waiting: false,
    updatedAt: Date.now(), blank: false,
    ...(contextPercent === undefined ? {} : { contextPercent }),
  })
  const props = boardProps({}, {})

  it('renders a color-tone bar from context usage with screen-reader progress values', () => {
    const view = render(<TaskCard card={cardWithContext('low', 40)} settings={DEFAULT_SETTINGS} props={props} />)
    const bar = view.getByRole('progressbar')
    expect(bar.getAttribute('aria-valuenow')).toBe('40')
    expect(bar.getAttribute('aria-valuemax')).toBe('100')
    expect(bar.querySelector('span')?.getAttribute('data-tone')).toBe('ok')
  })

  it('escalates the bar tone at and beyond the configured warning threshold', () => {
    const warn = render(<TaskCard card={cardWithContext('warn', DEFAULT_SETTINGS.contextWarningPercent)} settings={DEFAULT_SETTINGS} props={props} />)
    expect(within(warn.container).getByRole('progressbar').querySelector('span')?.getAttribute('data-tone')).toBe('warn')
    const critical = render(<TaskCard card={cardWithContext('full', 100)} settings={DEFAULT_SETTINGS} props={props} />)
    expect(within(critical.container).getByRole('progressbar').querySelector('span')?.getAttribute('data-tone')).toBe('critical')
  })

  it('omits the bar when the card has no context projection', () => {
    const view = render(<TaskCard card={cardWithContext('none')} settings={DEFAULT_SETTINGS} props={props} />)
    expect(view.queryByRole('progressbar')).toBeNull()
  })

  it('flags only a running card that stopped reporting', () => {
    const stale = { ...cardWithContext('stale', 10), updatedAt: Date.now() - 30 * 60_000 }
    const fresh = { ...cardWithContext('fresh', 10), updatedAt: Date.now() }
    const staleView = render(<TaskCard card={stale} settings={DEFAULT_SETTINGS} props={props} />)
    expect(within(staleView.container).queryByText('card.stale')).not.toBeNull()
    const freshView = render(<TaskCard card={fresh} settings={DEFAULT_SETTINGS} props={props} />)
    expect(within(freshView.container).queryByText('card.stale')).toBeNull()
  })
})

describe('board page and dialog behaviour', () => {
  it('renders as a panel page: inline, no back control, and Escape leaves it alone', () => {
    const close = vi.fn()
    const view = render(<KanbanBoard {...boardProps({}, { close })} />)
    // A page renders in the slot site instead of portalling over the shell.
    expect(view.container.contains(view.container.querySelector('.dsk-root'))).toBe(true)
    expect(view.queryByRole('button', { name: 'back' })).toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(close).not.toHaveBeenCalled()
  })

  it('closes the new-task dialog with Escape when the board is a page', () => {
    const close = vi.fn()
    const setNewTaskOpen = vi.fn()
    render(<KanbanBoard {...boardProps({ newTaskOpen: true }, { close, setNewTaskOpen })} />)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(setNewTaskOpen).toHaveBeenCalledWith(false)
    expect(close).not.toHaveBeenCalled()
  })

  it('creates a task from the dialog and closes only the dialog', async () => {
    const close = vi.fn()
    const setNewTaskOpen = vi.fn()
    const createTask = vi.fn(async () => 'created')
    render(<KanbanBoard {...boardProps({ newTaskOpen: true }, { close, setNewTaskOpen }, { createTask })} />)
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('new.prompt'), { target: { value: 'Do the work' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'new.create' }))
    await waitFor(() => expect(createTask).toHaveBeenCalledWith({ prompt: 'Do the work' }))
    expect(setNewTaskOpen).toHaveBeenCalledWith(false)
    expect(close).not.toHaveBeenCalled()
  })

  it('surfaces a failed creation inside the dialog', async () => {
    const createTask = vi.fn(async () => { throw new Error('boom') })
    render(<KanbanBoard {...boardProps({ newTaskOpen: true }, {}, { createTask })} />)
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('new.prompt'), { target: { value: 'Do it' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'new.create' }))
    expect((await screen.findByRole('alert')).textContent).toContain('new.error')
  })

  it('surfaces a failed card archive in the board error banner', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    const archiveTask = vi.fn(async () => { throw new Error('archive failed') })
    const setError = vi.fn()
    const props = boardProps({}, { setError }, { archiveTask })
    render(<TaskCard card={card('one', 'ready')} settings={DEFAULT_SETTINGS} props={props} />)
    fireEvent.click(screen.getByRole('button', { name: 'card.archive' }))
    await waitFor(() => expect(setError).toHaveBeenCalledWith('archive failed'))
  })
})


describe('board controls', () => {
  it('keeps informational totals out of the button tab order', () => {
    render(<KanbanBoard {...boardProps({}, {})} />)
    for (const name of ['stats.tokens', 'stats.context', 'stats.workspaces']) {
      expect(screen.queryByRole('button', { name: new RegExp(name) })).toBeNull()
      expect(screen.getByText(name)).toBeDefined()
    }
    expect(screen.getByRole('button', { name: /stats.visible/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it('reports failed refreshes and filter writes', async () => {
    const setError = vi.fn()
    const props = boardProps({}, { setError }, {
      refresh: vi.fn(async () => { throw new Error('refresh disconnected') }),
      setSetting: vi.fn(async () => { throw new Error('settings disconnected') }),
    })
    render(<KanbanBoard {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'refresh' }))
    await waitFor(() => expect(setError).toHaveBeenCalledWith('refresh disconnected'))
    fireEvent.click(screen.getByRole('button', { name: /stats.waiting/ }))
    await waitFor(() => expect(setError).toHaveBeenCalledWith('settings disconnected'))
  })
})

describe('never-started filter', () => {
  const twoSessions = {
    phase: 'ready',
    ids: ['blank', 'real'],
    byId: {
      blank: { id: 'blank', displayTitle: 'Blank task', blank: true, running: false, updatedAt: 1, retainedBy: {} },
      real: { id: 'real', displayTitle: 'Real task', blank: false, running: false, updatedAt: 2, retainedBy: {} },
    },
    projectionsBySession: {},
  }
  const withSessions = (hideBlank: boolean, setSetting = vi.fn(async () => {})) => boardProps({}, {}, {
    setSetting,
    useSessions: (select: (value: unknown) => unknown) => select(twoSessions),
    useKanbanSettings: (select: (value: unknown) => unknown) =>
      select({ value: { ...DEFAULT_SETTINGS, hideBlank }, mode: 'memory' }),
  })

  it('keeps never-started cards by default', () => {
    render(<KanbanBoard {...withSessions(false)} />)
    expect(screen.getByText('Blank task')).toBeDefined()
    expect((screen.getByLabelText('filters.hideBlank') as HTMLInputElement).checked).toBe(false)
  })

  it('hides never-started cards when enabled and writes the preference', async () => {
    const setSetting = vi.fn(async () => {})
    render(<KanbanBoard {...withSessions(true, setSetting)} />)
    expect(screen.queryByText('Blank task')).toBeNull()
    expect(screen.getByText('Real task')).toBeDefined()
    fireEvent.click(screen.getByLabelText('filters.hideBlank'))
    await waitFor(() => expect(setSetting).toHaveBeenCalledWith('hideBlank', false))
  })
})


describe('focused board layout', () => {
  it('renders only the selected status column and keeps view options collapsed', () => {
    const props = boardProps({}, {}, {
      useKanbanSettings: (select: (value: unknown) => unknown) => select({ value: { ...DEFAULT_SETTINGS, status: 'running' }, mode: 'memory' }),
      useSessions: (select: (value: unknown) => unknown) => select({ phase: 'ready', ids: ['run'], byId: { run: { id: 'run', displayTitle: 'Running task', blank: false, running: true, updatedAt: 1 } }, subagentsByParent: {} }),
      setSubagentCatalogOpen: vi.fn(),
    })
    render(<KanbanBoard {...props} />)
    expect(document.querySelectorAll('.dsk-column')).toHaveLength(1)
    expect(document.querySelector('.dsk-column')?.getAttribute('data-column')).toBe('running')
    expect(document.querySelector('.dsk-view-options')?.hasAttribute('open')).toBe(false)
  })

  it('keeps stale workspace and preset/model filters visible so they can be cleared', () => {
    const setSetting = vi.fn(async () => {})
    const props = boardProps({}, {}, {
      setSetting,
      useKanbanSettings: (select: (value: unknown) => unknown) => select({
        value: { ...DEFAULT_SETTINGS, workspace: 'deleted-ws', presetModel: 'retired-model' },
        mode: 'host',
      }),
    })
    render(<KanbanBoard {...props} />)
    const workspaceSelect = screen.getByLabelText('filters.workspace') as HTMLSelectElement
    const presetSelect = screen.getByLabelText('filters.presetModel') as HTMLSelectElement
    expect(workspaceSelect.value).toBe('deleted-ws')
    expect(presetSelect.value).toBe('retired-model')
    fireEvent.change(workspaceSelect, { target: { value: '' } })
    expect(setSetting).toHaveBeenCalledWith('workspace', '')
  })

  it('asks for stopActivity confirmation when archiving a running task', async () => {
    const confirm = vi.fn(() => true)
    vi.stubGlobal('confirm', confirm)
    const archiveTask = vi.fn(async () => {})
    const props = boardProps({}, {}, { archiveTask })
    const runningCard: BoardCard = {
      id: 'run-1', title: 'Running', column: 'running', archived: false,
      running: true, waiting: false, updatedAt: Date.now(), blank: false,
    }
    render(<TaskCard card={runningCard} settings={DEFAULT_SETTINGS} props={props} />)
    fireEvent.click(screen.getByRole('button', { name: 'card.archive' }))
    expect(confirm).toHaveBeenCalledWith('card.confirmArchiveRunning')
    await waitFor(() => expect(archiveTask).toHaveBeenCalledWith('run-1', { stopActivity: true }))
  })

  it('does not steal focus with / while the new-task modal is open', () => {
    render(<KanbanBoard {...boardProps({ newTaskOpen: true }, {})} />)
    const dialog = screen.getByRole('dialog')
    const cancelBtn = within(dialog).getByRole('button', { name: 'new.cancel' })
    cancelBtn.focus()
    fireEvent.keyDown(cancelBtn, { key: '/' })
    expect(document.activeElement).toBe(cancelBtn)
  })

  it('scopes ArrowRight card navigation to the current workspace group', () => {
    const props = boardProps({}, {})
    const view = render(<>
      <div className="dsk-columns">
        <TaskCard card={card('g1-inbox', 'inbox')} settings={DEFAULT_SETTINGS} props={props} />
        <TaskCard card={card('g1-ready', 'ready')} settings={DEFAULT_SETTINGS} props={props} />
      </div>
      <div className="dsk-columns">
        <TaskCard card={card('g2-inbox', 'inbox')} settings={DEFAULT_SETTINGS} props={props} />
        <TaskCard card={card('g2-ready', 'ready')} settings={DEFAULT_SETTINGS} props={props} />
      </div>
    </>)
    const g2Inbox = view.container.querySelector<HTMLElement>('[data-card-id="g2-inbox"]')!
    const g2Ready = view.container.querySelector<HTMLElement>('[data-card-id="g2-ready"]')!
    g2Inbox.focus()
    fireEvent.keyDown(g2Inbox, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(g2Ready)
  })
})
