import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_REGISTRIES, compareVersions, createVersionProbe, fetchLatestVersion, versionStatus,
} from '../lib/version-check.js'

function jsonResponse(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('version comparison', () => {
  it('orders semantic versions including prereleases', () => {
    expect(compareVersions('1.2.3', '1.2.3')).toBe(0)
    expect(compareVersions('1.2.4', '1.2.3')).toBe(1)
    expect(compareVersions('1.3.0', '1.2.9')).toBe(1)
    expect(compareVersions('2.0.0', '1.99.99')).toBe(1)
    expect(compareVersions('0.4.7', '0.4.8')).toBe(-1)
    expect(compareVersions('v1.2.3', '1.2.3')).toBe(0)
    expect(compareVersions('1.2.3-beta.1', '1.2.3')).toBe(-1)
    expect(compareVersions('1.2.3', '1.2.3-beta.1')).toBe(1)
    expect(compareVersions('1.2.3-beta.2', '1.2.3-beta.10')).toBe(-1)
    expect(compareVersions('1.2.3-alpha.1', '1.2.3-beta.1')).toBe(-1)
    expect(compareVersions('not-a-version', '1.2.3')).toBeNull()
    expect(compareVersions('1.2', '1.2.3')).toBeNull()
    expect(compareVersions(null, '1.2.3')).toBeNull()
  })

  it('classifies installed against latest', () => {
    expect(versionStatus('0.4.7', '0.4.7')).toBe('up-to-date')
    expect(versionStatus('0.4.7', '0.4.8')).toBe('update-available')
    expect(versionStatus('0.5.0', '0.4.8')).toBe('ahead')
    expect(versionStatus('0.4.7', 'latest')).toBe('unknown')
  })
})

describe('registry lookup', () => {
  it('returns the first registry answer', async () => {
    const fetchImpl = vi.fn(async (_url: string) => jsonResponse(200, { version: ' 1.2.3 ' }))
    const result = await fetchLatestVersion('dsh-ds-kanban', { fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(result).toEqual({ status: 'ok', latest: '1.2.3', registry: 'https://registry.npmjs.org' })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(fetchImpl.mock.calls[0]?.[0]).toBe('https://registry.npmjs.org/dsh-ds-kanban/latest')
  })

  it('falls back to the mirror and encodes a scoped package name', async () => {
    const fetchImpl = vi.fn(async (url: string) => url.startsWith(DEFAULT_REGISTRIES[0] ?? '')
      ? jsonResponse(404)
      : jsonResponse(200, { version: '2.0.0' }))
    const result = await fetchLatestVersion('@scope/pkg', { fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(result).toEqual({ status: 'ok', latest: '2.0.0', registry: 'https://registry.npmmirror.com' })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(fetchImpl.mock.calls[0]?.[0]).toBe('https://registry.npmjs.org/@scope%2Fpkg/latest')
    expect(fetchImpl.mock.calls[1]?.[0]).toBe('https://registry.npmmirror.com/@scope%2Fpkg/latest')
  })

  it('reports unpublished only after every registry answers 404', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(404))
    await expect(fetchLatestVersion('missing', { fetchImpl: fetchImpl as unknown as typeof fetch }))
      .resolves.toEqual({ status: 'unpublished' })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('keeps trying past error and malformed answers, then reports unreachable', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(jsonResponse(500))
      .mockResolvedValueOnce(jsonResponse(200, { version: '   ' }))
    await expect(fetchLatestVersion('pkg', { fetchImpl: fetchImpl as unknown as typeof fetch }))
      .resolves.toEqual({ status: 'unreachable' })

    const offline = vi.fn(async () => { throw new Error('offline') })
    await expect(fetchLatestVersion('pkg', { fetchImpl: offline as unknown as typeof fetch }))
      .resolves.toEqual({ status: 'unreachable' })
  })
})

describe('cached version probe', () => {
  const base = {
    name: 'dsh-ds-kanban',
    current: '0.4.7',
    repository: 'https://github.com/Stijnus/dsh-ds-kanban',
  }

  it('reports update available with a release tag link and checked time', async () => {
    const probe = createVersionProbe({
      ...base,
      now: () => 1_700_000_000_000,
      fetchImpl: vi.fn(async () => jsonResponse(200, { version: '0.4.8' })) as unknown as typeof fetch,
    })
    await expect(probe()).resolves.toEqual({
      name: 'dsh-ds-kanban',
      current: '0.4.7',
      latest: '0.4.8',
      status: 'update-available',
      registry: 'https://registry.npmjs.org',
      npmUrl: 'https://www.npmjs.com/package/dsh-ds-kanban',
      releaseUrl: 'https://github.com/Stijnus/dsh-ds-kanban/releases/tag/v0.4.8',
      checkedAt: 1_700_000_000_000,
    })
  })

  it('reports up to date, ahead, unpublished, unknown, and no release link without a repository', async () => {
    const upToDate = createVersionProbe({
      ...base,
      fetchImpl: vi.fn(async () => jsonResponse(200, { version: '0.4.7' })) as unknown as typeof fetch,
    })
    await expect(upToDate()).resolves.toMatchObject({ status: 'up-to-date', latest: '0.4.7' })
    await expect(upToDate()).resolves.toMatchObject({ releaseUrl: 'https://github.com/Stijnus/dsh-ds-kanban/releases/latest' })

    const ahead = createVersionProbe({
      ...base,
      current: '0.5.0',
      fetchImpl: vi.fn(async () => jsonResponse(200, { version: '0.4.7' })) as unknown as typeof fetch,
    })
    await expect(ahead()).resolves.toMatchObject({ status: 'ahead', latest: '0.4.7' })

    const unpublished = createVersionProbe({
      ...base,
      repository: null,
      fetchImpl: vi.fn(async () => jsonResponse(404)) as unknown as typeof fetch,
    })
    await expect(unpublished()).resolves.toMatchObject({
      status: 'unpublished', latest: null, registry: null, releaseUrl: null,
    })

    const unknown = createVersionProbe({
      ...base,
      current: 'dev',
      fetchImpl: vi.fn(async () => jsonResponse(200, { version: '0.4.7' })) as unknown as typeof fetch,
    })
    await expect(unknown()).resolves.toMatchObject({ status: 'unknown', latest: '0.4.7' })
  })

  it('caches successful answers for five minutes, shares inflight reads, and lets refresh bypass the cache', async () => {
    let clock = 1_000
    let version = '0.4.7'
    const fetchImpl = vi.fn(async () => jsonResponse(200, { version }))
    const probe = createVersionProbe({
      ...base,
      now: () => clock,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    const first = await probe()
    version = '0.4.8'
    clock += 60_000
    const cached = await probe()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(cached).toBe(first)

    const refreshed = await probe(true)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(refreshed.latest).toBe('0.4.8')

    clock += 5 * 60_000
    version = '0.4.9'
    const expired = await probe()
    expect(fetchImpl).toHaveBeenCalledTimes(3)
    expect(expired.latest).toBe('0.4.9')

    // Two concurrent callers share one registry read.
    let resolveFetch: ((value: Response) => void) | undefined
    const pending = new Promise<Response>((resolve) => { resolveFetch = resolve })
    const sharedFetch = vi.fn(async () => pending)
    const shared = createVersionProbe({
      ...base,
      now: () => clock,
      fetchImpl: sharedFetch as unknown as typeof fetch,
    })
    const a = shared()
    const b = shared()
    expect(sharedFetch).toHaveBeenCalledTimes(1)
    resolveFetch?.(jsonResponse(200, { version: '0.5.0' }))
    const [left, right] = await Promise.all([a, b])
    expect(left.latest).toBe('0.5.0')
    expect(right).toBe(left)
  })

  it('does not cache registry failures', async () => {
    const fetchImpl = vi.fn(async (_url: string) => jsonResponse(500))
    fetchImpl
      .mockResolvedValueOnce(jsonResponse(500))
      .mockResolvedValueOnce(jsonResponse(200, { version: '0.4.7' }))
    const probe = createVersionProbe({
      ...base,
      registries: ['https://registry.npmjs.org'],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    await expect(probe()).resolves.toMatchObject({ status: 'unreachable', latest: null })
    await expect(probe()).resolves.toMatchObject({ status: 'up-to-date', latest: '0.4.7' })
    expect(fetchImpl).toHaveBeenCalled()
  })

  it('re-reads the installed version on a cached registry answer', async () => {
    let current = '0.4.7'
    const fetchImpl = vi.fn(async () => jsonResponse(200, { version: '0.4.8' }))
    const probe = createVersionProbe({
      ...base,
      current: () => current,
      now: () => 1_000,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    const first = await probe()
    expect(first.current).toBe('0.4.7')
    expect(first.status).toBe('update-available')
    current = '0.4.8'
    const second = await probe()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(second.current).toBe('0.4.8')
    expect(second.latest).toBe('0.4.8')
    expect(second.status).toBe('up-to-date')
    expect(second.checkedAt).toBe(first.checkedAt)
  })
})
