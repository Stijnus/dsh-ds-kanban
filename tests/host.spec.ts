import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { apply } from '../src/index.ts'
import { SETTINGS_NAMESPACE } from '../src/settings.ts'

describe('Host surface', () => {
  it('registers the validated settings namespace and the owner-only version GET route', () => {
    const register = vi.fn((_namespace: unknown, _schema: unknown) => vi.fn())
    const webRegister = vi.fn((_route: { kind: string; path: string; handler: unknown }) => vi.fn())
    const inject = vi.fn((services: string[], callback: (ctx: unknown) => void) => {
      if (services.includes('settings')) callback({ settings: { register } })
      if (services.includes('webServer')) {
        callback({
          webServer: { register: webRegister },
          connection: { admit: () => ({ peer: { principal: { kind: 'owner' } } }) },
        })
      }
    })
    apply({ inject } as unknown as Context)
    expect(inject).toHaveBeenCalledWith(['settings'], expect.any(Function))
    expect(inject).toHaveBeenCalledWith(['webServer', 'connection', 'connection:authentication'], expect.any(Function))
    expect(register).toHaveBeenCalledTimes(1)
    expect(String(register.mock.calls[0]?.[0])).toContain(SETTINGS_NAMESPACE)
    expect(webRegister).toHaveBeenCalledTimes(1)
    const route = webRegister.mock.calls[0]?.[0]
    if (route === undefined) throw new Error('version route was not registered')
    expect(route.kind).toBe('exact')
    expect(route.path).toBe('/ds-kanban/version')
    expect(typeof route.handler).toBe('function')
    expect(inject).not.toHaveBeenCalledWith(expect.arrayContaining(['server', 'router']), expect.anything())
  })

  it('registers the settings disposer with ctx.effect when available', () => {
    const dispose = vi.fn()
    const register = vi.fn(() => dispose)
    const effect = vi.fn((callback: () => () => void) => callback())
    const webRegister = vi.fn((_route: { kind: string; path: string; handler: unknown }) => vi.fn())
    const inject = vi.fn((services: string[], callback: (ctx: unknown) => void) => {
      if (services.includes('settings')) callback({ settings: { register }, effect })
      if (services.includes('webServer')) {
        callback({
          webServer: { register: webRegister },
          connection: { admit: () => ({ peer: { principal: { kind: 'owner' } } }) },
        })
      }
    })
    apply({ inject } as unknown as Context)
    expect(effect).toHaveBeenCalledTimes(1)
    expect(register).toHaveBeenCalledTimes(1)
    expect(effect.mock.results[0]?.value).toBe(dispose)
    expect(webRegister).toHaveBeenCalledTimes(1)
  })
})
