/**
 * Version check for a locally linked plugin.
 *
 * The Plugins page's own version rail only lists versions for bundles the
 * profile installed from the registry. This helper asks the npm registry for
 * the latest published version of a package so a linked development copy can
 * still tell its user whether it matches the latest release.
 */

/** Registries asked in order; the second is npm's mainland mirror. */
export const DEFAULT_REGISTRIES: readonly string[] = Object.freeze([
  'https://registry.npmjs.org',
  'https://registry.npmmirror.com',
])

const VERSION_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/

interface ParsedVersion {
  readonly parts: readonly [number, number, number]
  readonly prerelease: readonly string[] | null
}

function parseVersion(version: unknown): ParsedVersion | null {
  if (typeof version !== 'string') return null
  const match = VERSION_PATTERN.exec(version.trim())
  if (match === null) return null
  return {
    parts: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4] === undefined ? null : match[4].split('.'),
  }
}

/**
 * Compare two semantic versions.
 * @param left - one semantic version.
 * @param right - the other semantic version.
 * @returns -1, 0, or 1, or null when either side is not a semantic version.
 */
export function compareVersions(left: unknown, right: unknown): -1 | 0 | 1 | null {
  const a = parseVersion(left)
  const b = parseVersion(right)
  if (a === null || b === null) return null
  for (const index of [0, 1, 2] as const) {
    const leftPart = a.parts[index]
    const rightPart = b.parts[index]
    if (leftPart !== rightPart) return leftPart < rightPart ? -1 : 1
  }
  if (a.prerelease === null || b.prerelease === null) {
    if (a.prerelease === b.prerelease) return 0
    return a.prerelease === null ? 1 : -1
  }
  const length = Math.max(a.prerelease.length, b.prerelease.length)
  for (let index = 0; index < length; index += 1) {
    const x = a.prerelease[index]
    const y = b.prerelease[index]
    if (x === undefined) return -1
    if (y === undefined) return 1
    if (x === y) continue
    const numericX = /^\d+$/.test(x)
    const numericY = /^\d+$/.test(y)
    if (numericX && numericY) return Number(x) < Number(y) ? -1 : 1
    if (numericX !== numericY) return numericX ? -1 : 1
    return x < y ? -1 : 1
  }
  return 0
}

/** The check status for an installed and a published version. */
export function versionStatus(current: unknown, latest: unknown): 'unknown' | 'up-to-date' | 'update-available' | 'ahead' {
  const order = compareVersions(current, latest)
  if (order === null) return 'unknown'
  if (order === 0) return 'up-to-date'
  return order < 0 ? 'update-available' : 'ahead'
}

function packagePath(name: string): string {
  return name.startsWith('@') ? name.replace('/', '%2F') : encodeURIComponent(name)
}

function timeoutSignal(timeoutMs: number): AbortSignal {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(timeoutMs)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs) as ReturnType<typeof setTimeout> & { unref?: () => void }
  if (typeof timer.unref === 'function') timer.unref()
  return controller.signal
}

/** Result of asking the registries for the latest dist-tag. */
export type LatestVersionResult =
  | { readonly status: 'ok'; readonly latest: string; readonly registry: string }
  | { readonly status: 'unpublished' }
  | { readonly status: 'unreachable' }

/** Test seams and registry configuration for one lookup. */
export interface FetchLatestOptions {
  readonly registries?: readonly string[]
  readonly fetchImpl?: typeof fetch
  readonly timeoutMs?: number
}

/**
 * Read the `latest` dist-tag from the first registry that answers.
 * @param name - npm package name.
 * @param options - optional registries, fetch implementation, and timeout.
 * @returns `{ status: 'ok', latest, registry }`, `{ status: 'unpublished' }`, or `{ status: 'unreachable' }`.
 */
export async function fetchLatestVersion(name: string, options: FetchLatestOptions = {}): Promise<LatestVersionResult> {
  const registries = options.registries ?? DEFAULT_REGISTRIES
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? 8_000
  let sawNotFound = false
  for (const registry of registries) {
    const base = registry.replace(/\/+$/, '')
    try {
      const response = await fetchImpl(`${base}/${packagePath(name)}/latest`, {
        headers: { accept: 'application/json' },
        redirect: 'follow',
        signal: timeoutSignal(timeoutMs),
      })
      if (response.status === 404) {
        sawNotFound = true
        continue
      }
      if (!response.ok) continue
      const body: unknown = await response.json()
      if (body === null || typeof body !== 'object') continue
      const version = (body as { version?: unknown }).version
      if (typeof version !== 'string' || version.trim() === '') continue
      return { status: 'ok', latest: version.trim(), registry: base }
    } catch {
      // An unreachable registry falls through to the next one.
    }
  }
  return sawNotFound ? { status: 'unpublished' } : { status: 'unreachable' }
}

/** Options for the cached per-package version probe. */
export interface VersionProbeOptions extends FetchLatestOptions {
  readonly name: string
  readonly current: string | (() => string)
  readonly repository?: string | null
  readonly cacheTtlMs?: number
  readonly now?: () => number
}

/** Payload returned to the plugin page version card. */
export interface VersionPayload {
  readonly name: string
  readonly current: string
  readonly latest: string | null
  readonly status: 'unknown' | 'up-to-date' | 'update-available' | 'ahead' | 'unpublished' | 'unreachable'
  readonly registry: string | null
  readonly npmUrl: string
  readonly releaseUrl: string | null
  readonly checkedAt: number
}

/** A cached version probe; `refresh` bypasses the cached answer. */
export type VersionProbe = (refresh?: boolean) => Promise<VersionPayload>

/**
 * Build a cached probe for one package. `refresh` bypasses the cached answer.
 * Concurrent callers share one in-flight registry read.
 * @param options - package name, installed version, repository URL, and test seams.
 * @returns `(refresh?: boolean) => Promise<object>` returning the check payload.
 */
export function createVersionProbe(options: VersionProbeOptions): VersionProbe {
  const { name, repository, cacheTtlMs = 5 * 60_000, now = () => Date.now() } = options
  // A linked checkout can bump its manifest while the Host runs; read on each payload.
  const readCurrent: () => string = typeof options.current === 'function'
    ? options.current
    : () => options.current as string
  let cached: { at: number; result: LatestVersionResult; checkedAt: number; payload: VersionPayload } | null = null
  let inflight: Promise<VersionPayload> | null = null
  const npmUrl = `https://www.npmjs.com/package/${name}`
  const baseRepository = typeof repository === 'string' ? repository.replace(/\/+$/, '') : null
  const payload = (result: LatestVersionResult, checkedAt: number): VersionPayload => {
    const current = readCurrent()
    const latest = result.status === 'ok' ? result.latest : null
    const status = result.status === 'ok' ? versionStatus(current, latest) : result.status
    return {
      name,
      current,
      latest,
      status,
      registry: result.status === 'ok' ? result.registry : null,
      npmUrl,
      releaseUrl: baseRepository === null
        ? null
        : status === 'update-available' ? `${baseRepository}/releases/tag/v${latest}` : `${baseRepository}/releases/latest`,
      checkedAt,
    }
  }
  return async function probe(refresh = false) {
    if (!refresh && cached !== null && now() - cached.at < cacheTtlMs) {
      return readCurrent() === cached.payload.current ? cached.payload : payload(cached.result, cached.checkedAt)
    }
    if (inflight === null) {
      inflight = fetchLatestVersion(name, options).then((result) => {
        const checkedAt = now()
        const next = payload(result, checkedAt)
        if (result.status === 'ok') cached = { at: checkedAt, result, checkedAt, payload: next }
        return next
      }).finally(() => { inflight = null })
    }
    return inflight
  }
}
