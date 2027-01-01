/** Host half of DS Kanban: register the settings namespace and the version check route. */
import { readFileSync } from 'node:fs'
import type { Context } from '@deepseek-ai/cordis'
// Type-only: loads the Context.settings declaration merging from the Service Definition.
import type {} from '@deepseek-ai/dsh-settings'
import { PACKAGE_NAME, REPOSITORY_URL, VERSION_ENDPOINT } from './manifest.ts'
import { KanbanSettingsSchema } from './settings-schema.ts'
import { SETTINGS_NAMESPACE } from './settings.ts'
import { createVersionProbe, type VersionProbe } from './version-check.ts'

/** Cordis plugin name. */
export const name = 'ds-kanban'
/** The settings provider and Web server are optional so the board can run in reduced deployments. */
export const inject: string[] = []

interface PackageIdentity {
  readonly name?: unknown
  readonly version?: unknown
}

/** Read this package's own manifest next to the source and built Host entry. */
function readPackageIdentity(): { name: string; version: string } {
  try {
    const raw = readFileSync(new URL('../package.json', import.meta.url), 'utf8')
    const parsed = JSON.parse(raw) as PackageIdentity
    const name = typeof parsed.name === 'string' && parsed.name !== '' ? parsed.name : PACKAGE_NAME
    const version = typeof parsed.version === 'string' && parsed.version !== '' ? parsed.version : '0.0.0'
    return { name, version }
  } catch {
    return { name: PACKAGE_NAME, version: '0.0.0' }
  }
}

/** Minimal Node request/response surface used by the version route and its tests. */
interface VersionRequest {
  readonly method?: string
  readonly url?: string
  readonly headers?: Record<string, string | string[] | undefined>
}

interface VersionResponse {
  readonly writableEnded?: boolean
  readonly headersSent?: boolean
  writeHead?: (status: number, headers: Record<string, string>) => unknown
  setHeader?: (name: string, value: string) => unknown
  end?: (chunk?: string) => unknown
}

interface PeerLike {
  readonly principal?: { readonly kind?: string }
}

type AdmissionLike =
  | { readonly peer?: PeerLike }
  | { readonly rejection: number }

interface VersionWebContext {
  readonly webServer: {
    register(route: {
      readonly kind: 'exact'
      readonly path: string
      readonly handler: (request: VersionRequest, response: VersionResponse, peer?: PeerLike) => void | Promise<void>
    }): (() => void) | void
  }
  readonly connection?: {
    admit(request: VersionRequest): AdmissionLike
  }
  readonly effect?: (callback: () => (() => void) | void, label?: string) => unknown
}

/**
 * Register the versioned DS Kanban preferences with the existing atomic settings provider.
 * @param ctx - Host context that may acquire the settings service.
 */
export function apply(ctx: Context): void {
  ctx.inject(['settings'], (settingsCtx) => {
    // DSH 0.2.x replaced the atomic `register(namespace, schema)` provider with
    // SettingsForms (describe/update/replace/mutate) over profile entries. The
    // board persists its preferences in the browser, so registration stays
    // optional and only the 0.1.x provider surface performs it.
    const settings = settingsCtx.settings as unknown as {
      register?: (namespace: string, schema: unknown) => (() => void) | void
    }
    if (typeof settings.register !== 'function') return
    const register = (): (() => void) => {
      const dispose = settings.register!.call(settings, SETTINGS_NAMESPACE, KanbanSettingsSchema)
      return typeof dispose === 'function' ? dispose : () => {}
    }
    if (typeof settingsCtx.effect === 'function') {
      settingsCtx.effect(register, 'ds-kanban: settings schema')
    } else {
      register()
    }
  })

  // Version information for a linked local copy: the plugin page's native
  // rail only lists versions for registry-installed bundles. The route is
  // owner-only and GET-only, caches a successful answer for five minutes, and
  // accepts `?refresh=1` for the card's Check again button.
  ctx.inject(['webServer', 'connection', 'connection:authentication'], (webCtx) => {
    const identity = readPackageIdentity()
    const probe = createVersionProbe({
      name: identity.name,
      current: () => readPackageIdentity().version,
      repository: REPOSITORY_URL,
    })
    const register = (): (() => void) => {
      const dispose = (webCtx as unknown as VersionWebContext).webServer.register({
        kind: 'exact',
        path: VERSION_ENDPOINT,
        handler: (request, response, peer) => serveVersion(webCtx as unknown as VersionWebContext, probe, request, response, peer),
      })
      return typeof dispose === 'function' ? dispose : () => {}
    }
    if (typeof webCtx.effect === 'function') {
      webCtx.effect(register, 'ds-kanban: version route')
    } else {
      register()
    }
  })
}

function respond(response: VersionResponse, status: number, payload: unknown): void {
  if (response.writableEnded === true || response.headersSent === true) return
  response.writeHead?.(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  response.end?.(JSON.stringify(payload))
}

/**
 * Admit the caller the same way the other owner-only plugin routes do.
 * DSH 0.4 WebServer already admitted the request and passes the Peer as the
 * handler's third argument; older hosts fall back to Connection.admit.
 */
function ownerRejection(ctx: VersionWebContext, request: VersionRequest, peer?: PeerLike): { status: number; error: string } | null {
  let admission: AdmissionLike
  if (peer !== undefined) {
    admission = { peer }
  } else if (ctx.connection !== undefined) {
    admission = ctx.connection.admit(request)
  } else {
    return { status: 403, error: 'forbidden' }
  }
  if ('rejection' in admission) {
    return { status: admission.rejection, error: admission.rejection === 401 ? 'unauthorized' : 'forbidden' }
  }
  if (admission.peer?.principal?.kind !== 'owner') return { status: 403, error: 'forbidden' }
  return null
}

/**
 * Report the latest npm release beside the running version for a linked copy.
 * The probe caches a successful answer for five minutes; `?refresh=1`
 * (Check again) asks the registry again. Registry failures become a status
 * value so the Plugins page can show a retryable message instead of an HTTP
 * error.
 */
async function serveVersion(
  ctx: VersionWebContext,
  probe: VersionProbe,
  request: VersionRequest,
  response: VersionResponse,
  peer?: PeerLike,
): Promise<void> {
  const rejection = ownerRejection(ctx, request, peer)
  if (rejection !== null) {
    respond(response, rejection.status, { reason: rejection.error })
    return
  }
  if (request.method !== 'GET') {
    response.setHeader?.('allow', 'GET')
    respond(response, 405, { reason: 'method-not-allowed' })
    return
  }
  let url: URL
  try {
    url = new URL(typeof request.url === 'string' ? request.url : VERSION_ENDPOINT, 'http://localhost')
  } catch {
    respond(response, 400, { reason: 'invalid-url' })
    return
  }
  try {
    respond(response, 200, await probe(url.searchParams.get('refresh') === '1'))
  } catch {
    respond(response, 200, {
      name: PACKAGE_NAME,
      current: readPackageIdentity().version,
      latest: null,
      status: 'unreachable',
      registry: null,
      npmUrl: `https://www.npmjs.com/package/${PACKAGE_NAME}`,
      releaseUrl: `${REPOSITORY_URL}/releases/latest`,
      checkedAt: Date.now(),
    })
  }
}

export {
  DEFAULT_SETTINGS,
  DENSITIES,
  MANUAL_COLUMNS,
  SETTINGS_NAMESPACE,
  SETTINGS_VERSION,
  SORT_ORDERS,
  TIME_MODES,
  decodeSettings,
  type Density,
  type KanbanSettings,
  type ManualColumn,
  type SortOrder,
  type TimeMode,
} from './settings.ts'
