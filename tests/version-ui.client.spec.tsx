// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import type { ComponentType } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apply } from '../src/client/index.ts'
import { en, type KanbanKey } from '../src/client/locales.ts'
import { PACKAGE_NAME, VERSION_ENDPOINT } from '../src/manifest.ts'
import { DEFAULT_SETTINGS, SETTINGS_VERSION } from '../src/settings.ts'

const PACKAGE_VERSION = '0.4.7'
const CHECKED_AT = Date.UTC(2027, 0, 1, 14, 2)

function translate(key: KanbanKey | string, params?: Record<string, unknown>): string {
  let message = (en as unknown as Record<string, string>)[key] ?? key
  for (const [name, value] of Object.entries(params ?? {})) {
    message = message.replace(`{${name}}`, String(value))
  }
  return message
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

type SlotComponent = (props?: Record<string, unknown>) => unknown

interface PluginFixture {
  readonly registrations: Map<string, { spec: Record<string, unknown>; component: SlotComponent }>
  dispose(): void
}

function mountPlugin(): PluginFixture {
  const registrations = new Map<string, { spec: Record<string, unknown>; component: SlotComponent }>()
  const disposers: Array<() => void> = []
  const listState = { ids: [], byId: {}, phase: 'ready', projectionsBySession: {} }
  const workspaceSnapshot = {
    phase: 'ready', state: 'idle', error: null,
    items: [],
    archivedSessionIds: [],
    pinnedSessionIds: [],
  }
  const sessions = {
    list: {
      getSnapshot: () => listState,
      subscribe: () => () => {},
    },
    binding: () => undefined,
    refresh: async () => {},
  }
  const connectionGeneration = {
    getSnapshot: () => 1,
    subscribe: () => () => {},
  }
  const services: Record<string, unknown> = {
    sessions,
    workspaces: {
      list: {
        getSnapshot: () => workspaceSnapshot,
        subscribe: () => () => {},
      },
    },
    connection: { generation: connectionGeneration },
    uiWorkspace: { openSession() {} },
  }
  const ctx = {
    get: (name: string) => services[name],
    remote: {
      agentPresets: {
        list: async () => ({ ok: false, error: { code: 'gateway/invocation-unavailable', message: 'unavailable' } }),
      },
    },
    effect: (callback: () => (() => void) | void) => {
      const dispose = callback()
      if (typeof dispose === 'function') disposers.push(dispose)
      return () => {}
    },
    locale: {
      register: () => () => {},
      bind: () => translate,
    },
    slots: {
      inject: (_name: string, factory: () => () => void) => factory(),
      register: (spec: Record<string, unknown>, component: unknown) => {
        registrations.set(String(spec.name), { spec, component: component as SlotComponent })
        return () => {}
      },
    },
  }
  apply(ctx as never)
  return {
    registrations,
    dispose: () => { for (const dispose of disposers.splice(0)) dispose() },
  }
}

function createRail(): { detail: HTMLDivElement; aside: HTMLElement } {
  document.querySelectorAll('[data-plugin-detail]').forEach(element => { element.remove() })
  const detail = document.createElement('div')
  detail.setAttribute('data-plugin-detail', PACKAGE_NAME)
  const aside = document.createElement('section')
  aside.setAttribute('data-package-info', '')
  detail.appendChild(aside)
  document.body.appendChild(detail)
  return { detail, aside }
}

const plugins: PluginFixture[] = []
const originalFetch = globalThis.fetch
const originalStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')

/** Expose the jsdom Storage (or an in-memory equivalent) as the global the scope reads. */
function installStorage(): Storage {
  const jsdomStorage = (() => {
    try {
      return window.localStorage
    } catch {
      return undefined
    }
  })()
  if (jsdomStorage !== undefined && jsdomStorage !== null) return jsdomStorage
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    clear() { values.clear() },
    getItem(key: string) { return values.get(key) ?? null },
    key(index: number) { return [...values.keys()][index] ?? null },
    removeItem(key: string) { values.delete(key) },
    setItem(key: string, value: string) { values.set(key, String(value)) },
  }
}

let storage: Storage = installStorage()

beforeEach(() => {
  storage = installStorage()
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true })
  storage.clear()
})

afterEach(() => {
  cleanup()
  for (const plugin of plugins.splice(0)) plugin.dispose()
  document.querySelectorAll('[data-plugin-detail]').forEach(element => { element.remove() })
  vi.unstubAllGlobals()
  globalThis.fetch = originalFetch
  if (originalStorageDescriptor !== undefined) {
    Object.defineProperty(globalThis, 'localStorage', originalStorageDescriptor)
  }
})

function versionPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: PACKAGE_NAME,
    current: PACKAGE_VERSION,
    latest: PACKAGE_VERSION,
    status: 'up-to-date',
    registry: 'https://registry.npmjs.org',
    npmUrl: `https://www.npmjs.com/package/${PACKAGE_NAME}`,
    releaseUrl: 'https://github.com/Stijnus/dsh-ds-kanban/releases/latest',
    checkedAt: CHECKED_AT,
    ...overrides,
  }
}

describe('My Plugins bundle slots', () => {
  it('registers the bundle config and version settings slots beside the existing shell entries', () => {
    const plugin = mountPlugin()
    plugins.push(plugin)
    expect([...plugin.registrations.keys()].sort()).toEqual([
      'main', 'plugins.bundle.config', 'plugins.bundle.settings',
      'sidebar.panellist', 'sidebar.panellist.trailing',
    ])
    const config = plugin.registrations.get('plugins.bundle.config')!
    expect(config.spec.name).toBe('plugins.bundle.config')
    expect(config.spec.key).toBe(PACKAGE_NAME)
    const settings = plugin.registrations.get('plugins.bundle.settings')!
    expect(settings.spec.id).toBe('ds-kanban-version')
    expect(settings.spec.order).toBe(60)
    expect((settings.spec.label as () => string)()).toBe(en.versionTitle)
  })

  it('renders a one-line summary for the summary view and the real preferences form for the page view', async () => {
    const plugin = mountPlugin()
    plugins.push(plugin)
    const Config = plugin.registrations.get('plugins.bundle.config')!.component as ComponentType<{ view?: string }>

    const summary = render(<Config view="summary" />)
    expect(summary.container.textContent).toBe(en.settingsSummary)
    summary.unmount()

    const view = render(<Config view="page" />)
    expect(view.container.querySelector('[data-dsk-kanban-settings]')).not.toBeNull()
    expect(view.container.querySelector('select[name="sort"]')).not.toBeNull()
    expect(view.container.querySelector('select[name="density"]')).not.toBeNull()
    expect(view.container.querySelector('select[name="timeMode"]')).not.toBeNull()
    expect(view.container.querySelector('select[name="workspace"]')).not.toBeNull()
    expect(view.container.querySelector('select[name="status"]')).not.toBeNull()
    expect(view.container.querySelector('input[name="presetModel"]')).not.toBeNull()
    expect(view.container.querySelector('input[name="activeOnly"]')).not.toBeNull()
    expect(view.container.querySelector('input[name="includeArchived"]')).not.toBeNull()
    expect(view.container.querySelector('input[name="hideBlank"]')).not.toBeNull()
    expect(view.container.querySelector('input[name="groupByWorkspace"]')).not.toBeNull()
    expect(view.container.querySelector('input[name="contextWarningPercent"]')).not.toBeNull()
    expect(view.container.textContent).toContain(en['settings.description'])
    expect(view.container.textContent).toContain(en['settings.saved'])

    const activeOnly = view.container.querySelector<HTMLInputElement>('input[name="activeOnly"]')!
    expect(activeOnly.checked).toBe(false)
    fireEvent.click(activeOnly)
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('dsh-kanban:settings') ?? '{}') as Record<string, unknown>
      expect(stored.activeOnly).toBe(true)
      expect(stored.version).toBe(SETTINGS_VERSION)
    })
    expect(activeOnly.checked).toBe(true)

    const sort = view.container.querySelector<HTMLSelectElement>('select[name="sort"]')!
    fireEvent.change(sort, { target: { value: 'title' } })
    const density = view.container.querySelector<HTMLSelectElement>('select[name="density"]')!
    fireEvent.change(density, { target: { value: 'compact' } })
    const timeMode = view.container.querySelector<HTMLSelectElement>('select[name="timeMode"]')!
    fireEvent.change(timeMode, { target: { value: 'absolute' } })
    const status = view.container.querySelector<HTMLSelectElement>('select[name="status"]')!
    fireEvent.change(status, { target: { value: 'attention' } })
    const presetModel = view.container.querySelector<HTMLInputElement>('input[name="presetModel"]')!
    fireEvent.change(presetModel, { target: { value: 'deepseek-chat' } })
    const threshold = view.container.querySelector<HTMLInputElement>('input[name="contextWarningPercent"]')!
    fireEvent.change(threshold, { target: { value: '70' } })
    fireEvent.change(threshold, { target: { value: '0' } })

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('dsh-kanban:settings') ?? '{}') as Record<string, unknown>
      expect(stored).toMatchObject({
        version: SETTINGS_VERSION,
        sort: 'title',
        density: 'compact',
        timeMode: 'absolute',
        status: 'attention',
        presetModel: 'deepseek-chat',
        contextWarningPercent: 70,
        activeOnly: true,
      })
    })
    expect(JSON.parse(localStorage.getItem('dsh-kanban:settings') ?? '{}')).toMatchObject({
      manual: DEFAULT_SETTINGS.manual,
      workspace: '',
      includeArchived: false,
      hideBlank: false,
      groupByWorkspace: false,
    })
  })
})

describe('right-rail version card', () => {
  async function mountRail(options: {
    payload?: Record<string, unknown>
    failFirst?: boolean
    refreshPayload?: Record<string, unknown>
  } = {}) {
    const plugin = mountPlugin()
    plugins.push(plugin)
    const { aside, detail } = createRail()
    const requests: string[] = []
    let call = 0
    const fetchMock = vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      requests.push(url)
      call += 1
      if (options.failFirst === true && call === 1) throw new Error('offline')
      return jsonResponse(call === 1 || options.refreshPayload === undefined
        ? (options.payload ?? versionPayload())
        : options.refreshPayload)
    })
    vi.stubGlobal('fetch', fetchMock)
    const Slot = plugin.registrations.get('plugins.bundle.settings')!.component as ComponentType<{ subject?: unknown }>
    const view = render(<Slot subject={{ kind: 'bundle', pkg: { name: PACKAGE_NAME } }} />)
    await waitFor(() => {
      expect(aside.querySelector('[data-plugin-version-rail]')).not.toBeNull()
    })
    await waitFor(() => {
      expect(requests.length).toBeGreaterThanOrEqual(1)
    })
    return { plugin, aside, detail, requests, view, fetchMock, Slot }
  }

  it('portals the card below the native facts and shows Latest version, Check again, and last checked time', async () => {
    const { aside, detail, requests, view, fetchMock } = await mountRail()
    const railContainer = aside.querySelector<HTMLElement>('[data-plugin-version-rail]')!
    expect(railContainer.className).toBe('dsk-version-rail')
    expect(aside.lastElementChild).toBe(railContainer)

    await waitFor(() => {
      expect(aside.textContent).toContain(en.versionUpToDate)
    })
    const text = aside.textContent ?? ''
    expect(text).toContain(en.versionRailTitle)
    expect(text).toContain(en.versionLatest)
    expect(text).toContain(PACKAGE_VERSION)
    expect(text).toContain('Last checked at')
    expect(text).not.toContain(en.versionCurrent)
    expect(text).not.toContain(en.versionTitle)
    const card = aside.querySelector<HTMLElement>('.dsk-version')
    expect(card?.getAttribute('data-plugin-version-check')).toBe('up-to-date')
    expect(card?.classList.contains('dsk-version--rail')).toBe(true)
    expect(requests).toEqual([VERSION_ENDPOINT])
    // The slot's in-place output is null: the card exists only in the rail.
    expect(view.container.querySelector('.dsk-version')).toBeNull()
    expect(detail.querySelector('.dsk-version')).not.toBeNull()
    expect(detail.querySelectorAll('.dsk-version')).toHaveLength(1)

    const button = aside.querySelector<HTMLButtonElement>('.dsk-version__check')!
    expect(button.textContent).toContain(en.versionCheck)
    expect(button.disabled).toBe(false)
    await act(async () => { fireEvent.click(button) })
    await waitFor(() => {
      expect(requests).toEqual([VERSION_ENDPOINT, `${VERSION_ENDPOINT}?refresh=1`])
    })
    await waitFor(() => {
      expect(aside.querySelector<HTMLButtonElement>('.dsk-version__check')?.disabled).toBe(false)
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('offers the release link and linked-copy note when an update is available', async () => {
    const update = versionPayload({
      latest: '9.9.9',
      status: 'update-available',
      releaseUrl: 'https://github.com/Stijnus/dsh-ds-kanban/releases/tag/v9.9.9',
    })
    const { aside } = await mountRail({ payload: update })
    await waitFor(() => {
      expect(aside.textContent).toContain('Update available: 9.9.9')
    })
    expect(aside.textContent).toContain(en.versionLatest)
    expect(aside.textContent).toContain('9.9.9')
    expect(aside.textContent).toContain(en.versionLinkedNote)
    expect(aside.querySelector('.dsk-version')?.getAttribute('data-plugin-version-check')).toBe('update-available')
    const link = aside.querySelector<HTMLAnchorElement>('a.dsk-version__link')!
    expect(link.href).toBe(String(update.releaseUrl))
    expect(link.textContent).toBe(en.versionRelease)
    expect(link.target).toBe('_blank')
  })

  it('shows ahead, not published, unknown, and unreachable states', async () => {
    const ahead = await mountRail({ payload: versionPayload({ current: '0.5.0', latest: '0.4.7', status: 'ahead' }) })
    await waitFor(() => {
      expect(ahead.aside.textContent).toContain(en.versionAhead)
    })
    expect(ahead.aside.textContent).toContain('0.5.0')
    expect(ahead.aside.textContent).toContain('0.4.7')
    ahead.view.unmount()

    const unpublished = await mountRail({ payload: versionPayload({ latest: null, status: 'unpublished' }) })
    await waitFor(() => {
      expect(unpublished.aside.textContent).toContain(en.versionUnpublished)
    })
    expect(unpublished.aside.textContent).toContain(en.versionUnpublishedDetail)
    expect(unpublished.aside.querySelector('.dsk-version__facts')).toBeNull()
    unpublished.view.unmount()

    const unknown = await mountRail({ payload: versionPayload({ current: 'dev', status: 'unknown' }) })
    await waitFor(() => {
      expect(unknown.aside.textContent).toContain(en.versionUnknown)
    })
    expect(unknown.aside.textContent).toContain('dev')
    unknown.view.unmount()

    const unreachable = await mountRail({ payload: versionPayload({ latest: null, status: 'unreachable' }) })
    await waitFor(() => {
      expect(unreachable.aside.textContent).toContain(en.versionUnreachable)
    })
    expect(unreachable.aside.textContent).toContain(en.versionUnreachableDetail)
    unreachable.view.unmount()
  })

  it('reports a failed check with a retryable Check again button', async () => {
    const { aside, requests } = await mountRail({ failFirst: true })
    await waitFor(() => {
      expect(aside.textContent).toContain(en.versionUnreachable)
    })
    expect(aside.textContent).toContain(en.versionUnreachableDetail)
    expect(aside.querySelector('.dsk-version')?.getAttribute('data-plugin-version-check')).toBe('error')
    const button = aside.querySelector<HTMLButtonElement>('.dsk-version__check')!
    expect(button.disabled).toBe(false)
    await act(async () => { fireEvent.click(button) })
    await waitFor(() => {
      expect(requests).toEqual([VERSION_ENDPOINT, `${VERSION_ENDPOINT}?refresh=1`])
    })
    await waitFor(() => {
      expect(aside.textContent).toContain(en.versionUpToDate)
    })
  })

  it('renders nothing for another bundle and removes the rail container on unmount', async () => {
    const plugin = mountPlugin()
    plugins.push(plugin)
    const { aside } = createRail()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const Slot = plugin.registrations.get('plugins.bundle.settings')!.component as ComponentType<{ subject?: unknown }>
    const other = render(<Slot subject={{ kind: 'bundle', pkg: { name: 'other-plugin' } }} />)
    expect(other.container.innerHTML).toBe('')
    expect(aside.children).toHaveLength(0)
    expect(fetchMock).not.toHaveBeenCalled()
    other.unmount()

    const own = await mountRail()
    expect(own.aside.querySelector('[data-plugin-version-rail]')).not.toBeNull()
    own.view.unmount()
    expect(own.aside.querySelector('[data-plugin-version-rail]')).toBeNull()
  })
})
