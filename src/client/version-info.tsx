/** Right-rail release card for the DS Kanban plugin page. */
import { useEffect, useRef, useState, type SVGProps } from 'react'
import { createPortal } from 'react-dom'
import { PACKAGE_NAME, VERSION_ENDPOINT } from '../manifest.ts'
import type { KanbanKey } from './locales.ts'

/** Namespace-bound translator supplied by the plugin's locale registration. */
export type KanbanTranslate = (key: KanbanKey, params?: Record<string, unknown>) => string

/** Version status payload returned by the Host route. */
export interface VersionInformationResult {
  readonly name?: string
  readonly current?: string
  readonly latest?: string | null
  readonly status?: string
  readonly registry?: string | null
  readonly npmUrl?: string
  readonly releaseUrl?: string | null
  readonly checkedAt?: number
}

/** Plugin-owned styles for the rail card; theme tokens only. */
export const VERSION_CSS = [
  '.dsk-version{display:flex;flex-direction:column;gap:12px;min-width:0;max-width:720px;margin-top:24px;padding-top:20px;border-top:.5px solid var(--dsw-alias-border-l2)}',
  '.dsk-version__head{display:flex;align-items:center;justify-content:space-between;gap:12px}',
  '.dsk-version__title{margin:0;font-size:13px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-primary)}',
  '.dsk-version__check{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;padding:4px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
  '.dsk-version__check:disabled{opacity:.5;cursor:default}',
  '.dsk-version__check:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
  '.dsk-version__panel{display:flex;align-items:center;gap:12px;padding:12px 14px;border:.5px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2)}',
  '.dsk-version__glyph{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:28px;height:28px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);color:var(--dsw-alias-state-success-primary)}',
  '.dsk-version__glyph[data-tone="info"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);color:var(--dsw-alias-brand-primary)}',
  '.dsk-version__glyph[data-tone="warn"]{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 16%,transparent);color:var(--dsw-alias-state-warn-primary)}',
  '.dsk-version__glyph[data-tone="error"]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent);color:var(--dsw-alias-state-error-primary)}',
  '.dsk-version__text{display:grid;gap:2px;min-width:0}',
  '.dsk-version__status{font-size:13px;font-weight:500;line-height:20px;color:var(--dsw-alias-label-primary)}',
  '.dsk-version__sub{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
  '.dsk-version__facts{display:flex;flex-wrap:wrap;gap:12px 40px;margin:0}',
  '.dsk-version__fact{display:grid;gap:2px}',
  '.dsk-version__fact dt{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
  '.dsk-version__fact dd{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}',
  '.dsk-version__footer{display:grid;gap:6px}',
  '.dsk-version__link{justify-self:start;font-size:12px;line-height:18px;color:var(--dsw-alias-brand-primary);text-decoration:none}',
  '.dsk-version__note{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
  '.dsk-version__spinner{box-sizing:border-box;width:14px;height:14px;border:2px solid var(--dsw-alias-state-idle-primary,var(--dsw-alias-border-l2));border-top-color:var(--dsw-alias-label-primary);border-radius:50%;animation:dsk-version-spin .8s linear infinite}',
  '@keyframes dsk-version-spin{to{transform:rotate(360deg)}}',
  '@media (hover:hover){.dsk-version__check:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}.dsk-version__link:hover{text-decoration:underline}}',
  '@media (prefers-reduced-motion:reduce){.dsk-version__spinner{animation:none}}',
  '.dsk-version--rail{max-width:none;margin-top:0;padding-top:0;border-top:0;gap:10px}',
].join('')

/** Local wall-clock time of a check, as 24-hour HH:MM. */
export function formatCheckedAt(milliseconds: number): string {
  const date = new Date(milliseconds)
  const pad2 = (value: number): string => String(value).padStart(2, '0')
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

/** Fill `{name}` placeholders in one localized message. */
export function localized(t: KanbanTranslate, key: KanbanKey, values?: Record<string, unknown>): string {
  let message = t(key)
  for (const name of Object.keys(values ?? {})) {
    message = message.replace(`{${name}}`, String(values?.[name]))
  }
  return message
}

const VERSION_GLYPH_PATHS: Record<string, ReadonlyArray<readonly [string, Record<string, unknown>]>> = {
  ok: [['path', { key: 'check', d: 'M3.2 8.4l3 3 6.6-6.8' }]],
  info: [
    ['path', { key: 'shaft', d: 'M8 2.6v8.2' }],
    ['path', { key: 'head', d: 'M4.8 7.6L8 10.8l3.2-3.2' }],
    ['path', { key: 'base', d: 'M3 13.4h10' }],
  ],
  warn: [
    ['path', { key: 'triangle', d: 'M8 2.4l6 10.4H2z' }],
    ['path', { key: 'mark', d: 'M8 6.2v3.4' }],
    ['circle', { key: 'dot', cx: 8, cy: 11.6, r: 0.6, fill: 'currentColor', stroke: 'none' }],
  ],
  error: [
    ['circle', { key: 'circle', cx: 8, cy: 8, r: 5.6 }],
    ['path', { key: 'x1', d: 'M5.8 5.8l4.4 4.4' }],
    ['path', { key: 'x2', d: 'M10.2 5.8l-4.4 4.4' }],
  ],
}

function RefreshGlyph() {
  return <svg viewBox="0 0 16 16" width={13} height={13} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M13 8a5 5 0 1 1-1.5-3.6" />
    <path d="M13.4 2.8v3h-3" />
  </svg>
}

function VersionGlyph({ tone }: { readonly tone: string }) {
  const paths = VERSION_GLYPH_PATHS[tone] ?? VERSION_GLYPH_PATHS.warn
  return <span className="dsk-version__glyph" data-tone={tone} aria-hidden="true">
    <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      {paths?.map(([type, props]) => {
        const { key, ...rest } = props
        return type === 'circle'
          ? <circle key={String(key)} {...(rest as SVGProps<SVGCircleElement>)} />
          : <path key={String(key)} {...(rest as SVGProps<SVGPathElement>)} />
      })}
    </svg>
  </span>
}

/** Props for the status card. */
export interface VersionInformationProps {
  readonly t: KanbanTranslate
  /** 'rail' renders only the Latest version fact; the native rail already shows Current version. */
  readonly variant?: 'rail' | 'inline'
}

/**
 * Version information on the bundle's Plugins page. The Host asks npm for
 * the latest release; this card compares it with the running package and
 * lets the user ask again. A linked local copy is never replaced here.
 */
export function VersionInformation({ t, variant = 'rail' }: VersionInformationProps) {
  const rail = variant === 'rail'
  const [result, setResult] = useState<VersionInformationResult | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(true)
  const sequence = useRef(0)

  async function load(refresh: boolean): Promise<void> {
    const current = ++sequence.current
    setBusy(true)
    setFailed(false)
    try {
      const response = await fetch(VERSION_ENDPOINT + (refresh ? '?refresh=1' : ''), { headers: { accept: 'application/json' } })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const value = await response.json() as VersionInformationResult
      if (current !== sequence.current) return
      setResult(value)
    } catch {
      if (current !== sequence.current) return
      setFailed(true)
    } finally {
      if (current === sequence.current) setBusy(false)
    }
  }

  useEffect(() => {
    void load(false)
    return () => { sequence.current += 1 }
  }, [])

  let tone = 'ok'
  let title = t('versionChecking')
  let sub: string | null = null
  const checkedAt = result !== null && typeof result === 'object' && typeof result.checkedAt === 'number' && Number.isFinite(result.checkedAt)
    ? formatCheckedAt(result.checkedAt)
    : null
  if (failed) {
    tone = 'error'
    title = t('versionUnreachable')
    sub = t('versionUnreachableDetail')
  } else if (result !== null && typeof result === 'object') {
    if (result.status === 'update-available') {
      tone = 'info'
      title = localized(t, 'versionAvailable', { version: result.latest })
      sub = checkedAt === null ? null : localized(t, 'versionLastChecked', { time: checkedAt })
    } else if (result.status === 'ahead') {
      tone = 'info'
      title = t('versionAhead')
      sub = localized(t, 'versionAheadDetail', { current: result.current, latest: result.latest })
    } else if (result.status === 'unpublished') {
      tone = 'warn'
      title = t('versionUnpublished')
      sub = t('versionUnpublishedDetail')
    } else if (result.status === 'unknown') {
      tone = 'warn'
      title = t('versionUnknown')
      sub = localized(t, 'versionUnknownDetail', { current: result.current, latest: result.latest })
    } else if (result.status === 'unreachable') {
      tone = 'error'
      title = t('versionUnreachable')
      sub = t('versionUnreachableDetail')
    } else {
      title = t('versionUpToDate')
      sub = checkedAt === null ? null : localized(t, 'versionLastChecked', { time: checkedAt })
    }
  }

  const facts = result !== null && typeof result === 'object'
    && (rail ? typeof result.latest === 'string' : typeof result.current === 'string')
    ? <dl className="dsk-version__facts">
        {rail ? null : <div className="dsk-version__fact"><dt>{t('versionCurrent')}</dt><dd>{result.current}</dd></div>}
        {typeof result.latest === 'string'
          ? <div className="dsk-version__fact"><dt>{t('versionLatest')}</dt><dd>{result.latest}</dd></div>
          : null}
      </dl>
    : null
  const footer = result !== null && typeof result === 'object' && result.status === 'update-available'
    ? <div className="dsk-version__footer">
        {typeof result.releaseUrl === 'string'
          ? <a className="dsk-version__link" href={result.releaseUrl} target="_blank" rel="noopener noreferrer">{t('versionRelease')}</a>
          : null}
        <p className="dsk-version__note">{t('versionLinkedNote')}</p>
      </div>
    : null

  return <div
    className={rail ? 'dsk-version dsk-version--rail' : 'dsk-version'}
    data-plugin-version-check={busy && result === null ? 'checking' : failed ? 'error' : (result?.status ?? 'unknown')}
  >
    <style>{VERSION_CSS}</style>
    <div className="dsk-version__head">
      <h4 className="dsk-version__title">{t(rail ? 'versionRailTitle' : 'versionTitle')}</h4>
      <button type="button" className="dsk-version__check" disabled={busy} onClick={() => { void load(true) }}>
        <RefreshGlyph />
        <span>{busy ? t('versionChecking') : t('versionCheck')}</span>
      </button>
    </div>
    <div className="dsk-version__panel" role="status" aria-live="polite">
      {busy && result === null
        ? <span className="dsk-version__spinner" aria-hidden="true" />
        : <VersionGlyph tone={tone} />}
      <div className="dsk-version__text">
        <span className="dsk-version__status">{title}</span>
        {sub === null ? null : <span className="dsk-version__sub">{sub}</span>}
      </div>
    </div>
    {facts}
    {footer}
  </div>
}

/** Selector for the plugin page's native right-hand version rail. */
export const VERSION_RAIL_SELECTOR = `[data-plugin-detail="${PACKAGE_NAME}"] [data-package-info]`

/**
 * The plugin page owns the right-hand version rail but declares no slot inside
 * it. Mount the status card as the rail's last child, after the native version
 * facts, so it stays beside the settings instead of scrolling below the form.
 */
export function VersionRail({ t }: { readonly t: KanbanTranslate }) {
  const [mount, setMount] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return undefined
    const aside = document.querySelector(VERSION_RAIL_SELECTOR)
    if (aside === null || typeof aside.append !== 'function') return undefined
    const container = document.createElement('div')
    container.className = 'dsk-version-rail'
    container.setAttribute('data-plugin-version-rail', '')
    aside.append(container)
    setMount(container)
    return () => { container.remove() }
  }, [])
  if (mount === null) return null
  return createPortal(<VersionInformation t={t} variant="rail" />, mount)
}
