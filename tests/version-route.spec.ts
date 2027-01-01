import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { apply } from '../src/index.ts'

const PACKAGE_VERSION = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version
const OWNER_PEER = { principal: { kind: 'owner' } }

type RouteHandler = (request: IncomingMessage, response: ServerResponse, peer?: { readonly principal?: { readonly kind?: string } }) => void | Promise<void>

interface LoadedRoute {
  readonly handler: RouteHandler
  readonly webRegister: ReturnType<typeof vi.fn>
}

function loadRoute(options: { admit?: () => unknown } = {}): LoadedRoute {
  let handler: RouteHandler | undefined
  const webRegister = vi.fn((route: { path: string; handler: RouteHandler }) => {
    handler = route.handler
    return () => {}
  })
  const inject = (services: string[], callback: (ctx: unknown) => void): void => {
    if (services.includes('settings')) callback({ settings: { register: vi.fn(() => vi.fn()) } })
    if (services.includes('webServer')) {
      callback({
        webServer: { register: webRegister },
        connection: {
          admit: options.admit ?? (() => ({ peer: OWNER_PEER })),
        },
      })
    }
  }
  apply({ inject } as unknown as Context)
  if (handler === undefined) throw new Error('version route was not registered')
  return { handler, webRegister }
}

const servers: Array<() => Promise<void>> = []
afterEach(async () => {
  await Promise.all(servers.splice(0).map(close => close()))
  vi.unstubAllGlobals()
})

async function startRoute(handler: RouteHandler, peer?: { readonly principal?: { readonly kind?: string } }): Promise<string> {
  const server = createServer((request, response) => {
    void Promise.resolve(handler(request, response, peer)).catch(() => {
      if (!response.headersSent) {
        response.statusCode = 500
        response.end()
      }
    })
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address() as AddressInfo
  servers.push(() => new Promise<void>((resolve, reject) => {
    server.closeAllConnections()
    server.close(error => { if (error) reject(error); else resolve() })
  }))
  return `http://127.0.0.1:${address.port}`
}

const realFetch = globalThis.fetch
function stubRegistry(answer: (url: string) => Promise<Response> | Response): { registryCalls: string[] } {
  const registryCalls: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('https://registry.')) {
      registryCalls.push(url)
      return answer(url)
    }
    return realFetch(input, init)
  }))
  return { registryCalls }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

describe('GET /ds-kanban/version', () => {
  it('serves the owner check payload, caches the answer, and refreshes on ?refresh=1', async () => {
    const { handler } = loadRoute()
    const base = await startRoute(handler, OWNER_PEER)
    let latest = '99.0.0'
    const { registryCalls } = stubRegistry(() => json(200, { version: latest }))

    const first = await realFetch(`${base}/ds-kanban/version`)
    expect(first.status).toBe(200)
    expect(first.headers.get('content-type')).toContain('application/json')
    expect(first.headers.get('cache-control')).toBe('no-store')
    const body = await first.json() as Record<string, unknown>
    expect(body).toMatchObject({
      name: 'dsh-ds-kanban',
      current: PACKAGE_VERSION,
      latest: '99.0.0',
      status: 'update-available',
      registry: 'https://registry.npmjs.org',
      npmUrl: 'https://www.npmjs.com/package/dsh-ds-kanban',
      releaseUrl: 'https://github.com/Stijnus/dsh-ds-kanban/releases/tag/v99.0.0',
    })
    expect(typeof body.checkedAt).toBe('number')
    expect(registryCalls).toHaveLength(1)

    latest = '99.0.1'
    const cached = await (await realFetch(`${base}/ds-kanban/version`)).json() as Record<string, unknown>
    expect(cached.latest).toBe('99.0.0')
    expect(registryCalls).toHaveLength(1)

    const refreshed = await (await realFetch(`${base}/ds-kanban/version?refresh=1`)).json() as Record<string, unknown>
    expect(refreshed.latest).toBe('99.0.1')
    expect(registryCalls).toHaveLength(2)
  })

  it('reports up to date, not published, and unreachable registry states as 200 payloads', async () => {
    const upToDate = loadRoute()
    const upBase = await startRoute(upToDate.handler, OWNER_PEER)
    stubRegistry(() => json(200, { version: PACKAGE_VERSION }))
    const up = await (await realFetch(`${upBase}/ds-kanban/version`)).json() as Record<string, unknown>
    expect(up).toMatchObject({ status: 'up-to-date', latest: PACKAGE_VERSION })

    const unpublished = loadRoute()
    const missingBase = await startRoute(unpublished.handler, OWNER_PEER)
    stubRegistry(() => json(404, { error: 'not found' }))
    const missing = await (await realFetch(`${missingBase}/ds-kanban/version`)).json() as Record<string, unknown>
    expect(missing).toMatchObject({ status: 'unpublished', latest: null, registry: null })

    const unreachable = loadRoute()
    const offlineBase = await startRoute(unreachable.handler, OWNER_PEER)
    stubRegistry(() => { throw new Error('offline') })
    const offline = await (await realFetch(`${offlineBase}/ds-kanban/version`)).json() as Record<string, unknown>
    expect(offline).toMatchObject({ status: 'unreachable', latest: null, registry: null })
  })

  it('admits only the owner through the WebServer peer or Connection.admit fallback', async () => {
    const guest = loadRoute()
    const guestBase = await startRoute(guest.handler, { principal: { kind: 'guest' } })
    const { registryCalls } = stubRegistry(() => json(200, { version: PACKAGE_VERSION }))
    const forbidden = await realFetch(`${guestBase}/ds-kanban/version`)
    expect(forbidden.status).toBe(403)
    expect(await forbidden.json()).toEqual({ reason: 'forbidden' })

    const denied = loadRoute({ admit: () => ({ rejection: 401 }) })
    const deniedBase = await startRoute(denied.handler)
    const unauthorized = await realFetch(`${deniedBase}/ds-kanban/version`)
    expect(unauthorized.status).toBe(401)
    expect(await unauthorized.json()).toEqual({ reason: 'unauthorized' })

    const fallback = loadRoute({ admit: () => ({ peer: OWNER_PEER }) })
    const fallbackBase = await startRoute(fallback.handler)
    const admitted = await realFetch(`${fallbackBase}/ds-kanban/version`)
    expect(admitted.status).toBe(200)
    expect(await admitted.json()).toMatchObject({ name: 'dsh-ds-kanban', current: PACKAGE_VERSION })
    expect(registryCalls.length).toBeGreaterThan(0)
  })

  it('rejects non-GET methods with 405 and an Allow header', async () => {
    const { handler } = loadRoute()
    const base = await startRoute(handler, OWNER_PEER)
    const { registryCalls } = stubRegistry(() => json(200, { version: PACKAGE_VERSION }))
    const response = await realFetch(`${base}/ds-kanban/version`, { method: 'POST' })
    expect(response.status).toBe(405)
    expect(response.headers.get('allow')).toBe('GET')
    expect(await response.json()).toEqual({ reason: 'method-not-allowed' })
    expect(registryCalls).toHaveLength(0)
  })
})
