import { describe, expect, it, vi } from 'vitest'
import type { ISessions } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { TaskCreator, archiveSession, cancelSession, fetchPresets } from '../src/client/actions.ts'

const sid = 'created' as SessionId

describe('task creation', () => {
  it('coalesces duplicate submissions and uses the existing Session flow once', async () => {
    let release: ((value: SessionId) => void) | undefined
    const create = vi.fn(() => new Promise<SessionId>(resolve => { release = resolve }))
    const rename = vi.fn(async () => ({ ok: true as const, value: undefined }))
    const prompt = vi.fn(async () => ({ ok: true as const, value: undefined }))
    const openSession = vi.fn()
    const sessions = {
      create,
      binding: () => ({ session: { rename, prompt } }),
    } as unknown as ISessions
    const select = vi.fn(async () => ({ ok: true as const, value: 'preset' }))
    const creator = new TaskCreator({ sessions, agentPresets: { select }, openSession })
    const input = { prompt: 'Do the work', title: 'Work', preset: 'headless' }
    const first = creator.create(input)
    const duplicate = creator.create(input)
    expect(first).toBe(duplicate)
    release?.(sid)
    await expect(first).resolves.toBe(sid)
    expect(create).toHaveBeenCalledTimes(1)
    expect(select).toHaveBeenCalledWith(sid, 'headless')
    expect(rename).toHaveBeenCalledWith('Work')
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(openSession).toHaveBeenCalledWith(sid)
  })
})

describe('task creation failures', () => {
  it('rejects when the created session is not locally addressable', async () => {
    const sessions = {
      create: vi.fn(async () => sid),
      binding: () => undefined,
    } as unknown as ISessions
    const creator = new TaskCreator({ sessions, agentPresets: { select: vi.fn() }, openSession: vi.fn() })
    await expect(creator.create({ prompt: 'Do it' })).rejects.toThrow('not locally addressable')
  })

  it('rejects a failed preset, rename, or prompt step and never opens the session', async () => {
    const openSession = vi.fn()
    const make = (rename: ReturnType<typeof vi.fn>, prompt: ReturnType<typeof vi.fn>) => ({
      create: vi.fn(async () => sid),
      binding: () => ({ session: { rename, prompt } }),
    }) as unknown as ISessions
    const okRename = vi.fn(async () => ({ ok: true as const, value: undefined }))
    const okPrompt = vi.fn(async () => ({ ok: true as const, value: undefined }))
    const okSelect = vi.fn(async () => ({ ok: true as const, value: '' }))

    const presetFail = new TaskCreator({
      sessions: make(okRename, okPrompt),
      agentPresets: { select: vi.fn(async () => ({ ok: false as const, error: { message: 'preset broken' } })) },
      openSession,
    })
    await expect(presetFail.create({ prompt: 'x', preset: 'headless' })).rejects.toThrow('preset broken')

    const renameFail = new TaskCreator({
      sessions: make(vi.fn(async () => ({ ok: false as const, error: { message: 'rename denied' } })), okPrompt),
      agentPresets: { select: okSelect },
      openSession,
    })
    await expect(renameFail.create({ prompt: 'x', title: 'T' })).rejects.toThrow('rename denied')

    const promptFail = new TaskCreator({
      sessions: make(okRename, vi.fn(async () => ({ ok: false as const, error: { message: 'prompt rejected' } }))),
      agentPresets: { select: okSelect },
      openSession,
    })
    await expect(promptFail.create({ prompt: 'x' })).rejects.toThrow('prompt rejected')

    expect(openSession).not.toHaveBeenCalled()
  })
})

describe('preset fetching', () => {
  it('returns healthy presets and treats an unavailable Remote as empty', async () => {
    const healthy = fetchPresets({ list: async () => ({ ok: true as const, value: {
      presets: [
        { id: 'headless', name: 'Headless', trust: 'root' as never, isDefault: false },
        { id: 'broken', broken: 'missing root', trust: 'root' as never, isDefault: false },
        { id: 'bare', trust: 'root' as never, isDefault: false },
      ],
      authorable: false,
    } }) })
    await expect(healthy).resolves.toEqual([
      { id: 'headless', name: 'Headless' }, { id: 'bare' },
    ])

    const unavailable = fetchPresets({
      list: async () => ({ ok: false as const, error: { code: 'invocation-unavailable', message: 'offline' } }),
    })
    await expect(unavailable).resolves.toEqual([])
  })

  it('throws the Remote message for other failures', async () => {
    await expect(fetchPresets({
      list: async () => ({ ok: false as const, error: { code: 'agent-preset-invalid', message: 'nope' } }),
    })).rejects.toThrow('nope')
  })
})

describe('cancelSession', () => {
  it('cancels an already-retained session directly without retaining again', async () => {
    const cancel = vi.fn(async () => ({ ok: true as const, value: { accepted: true } }))
    const retain = vi.fn()
    const sessions = {
      binding: () => ({ session: { cancel } }),
      retain,
    } as unknown as ISessions
    await expect(cancelSession(sessions, sid)).resolves.toBeUndefined()
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(retain).not.toHaveBeenCalled()
  })

  it('temporarily retains and releases an unretained 0.2.x+ session even on failure', async () => {
    const cancelOk = vi.fn(async () => ({ ok: true as const, value: { accepted: true } }))
    const releaseOk = vi.fn()
    const retainOk = vi.fn(() => ({ ready: Promise.resolve({ session: { cancel: cancelOk } }), release: releaseOk }))
    await expect(cancelSession({ binding: () => undefined, retain: retainOk } as unknown as ISessions, sid)).resolves.toBeUndefined()
    expect(retainOk).toHaveBeenCalledWith(sid, { source: 'dsKanban' })
    expect(cancelOk).toHaveBeenCalledTimes(1)
    expect(releaseOk).toHaveBeenCalledTimes(1)

    const cancelFail = vi.fn(async () => ({ ok: false as const, error: { message: 'cancel refused' } }))
    const releaseFail = vi.fn()
    const retainFail = vi.fn(() => ({ ready: Promise.resolve({ session: { cancel: cancelFail } }), release: releaseFail }))
    await expect(cancelSession({ binding: () => undefined, retain: retainFail } as unknown as ISessions, sid)).rejects.toThrow('cancel refused')
    expect(releaseFail).toHaveBeenCalledTimes(1)
  })
})

describe('archiveSession', () => {
  it('prefers uiWorkspace.archiveSession and forwards stopActivity', async () => {
    const uiArchive = vi.fn(async () => {})
    const wsArchive = vi.fn(async () => {})
    await archiveSession({ archiveSession: uiArchive }, { archiveSession: wsArchive }, sid, { stopActivity: true })
    expect(uiArchive).toHaveBeenCalledWith(sid, { stopActivity: true })
    expect(wsArchive).not.toHaveBeenCalled()

    await archiveSession({}, { archiveSession: wsArchive }, sid)
    expect(wsArchive).toHaveBeenCalledWith(sid, undefined)
  })
})
