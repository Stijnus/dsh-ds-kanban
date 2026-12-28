/** Full-size live operations board rendered inside the existing Harness shell. */
import {
  memo, useEffect, useId, useMemo, useRef, useState,
  type DragEvent, type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import {
  IconArchiveOutline20, IconCopyOutline16, IconPlusOutline16,
  IconRefreshOutline16, IconStopFill16,
} from './icons.tsx'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { BOARD_COLUMNS, CATCH_UP_LIMIT, aggregateStats, attentionReason, catchUpCards, contextTone, createCardProjector, dropColumn, errorText, filterCards, groupCards, staleMinutes, type BoardCard, type BoardColumn } from './board.ts'
import type { SessionStatusProps } from './contracts.ts'
import type { KanbanBoardProps, PresetOption } from './contracts.ts'
import { workspaceId } from './contracts.ts'
import { DENSITIES, DEFAULT_SETTINGS, SORT_ORDERS, TIME_MODES, type Density, type KanbanSettings, type SortOrder, type TimeMode } from '../settings.ts'
import { exportCsv, exportJson } from './export.ts'
import { AgentTree } from './AgentTree.tsx'
import { useModalFocus } from './focus.ts'

/** Initial per-column DOM budget; operators can reveal further cards in bounded pages. */
export const COLUMN_CARD_PAGE_SIZE = 60

/** Return the bounded card page rendered by one column. */
export function visibleColumnCards(cards: readonly BoardCard[], limit: number): readonly BoardCard[] {
  return cards.slice(0, Math.max(0, limit))
}

function compactNumber(value: number): string {
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

/**
 * Re-render on a minute boundary so relative labels age while the board is
 * idle. Cards are memoized, so the tick is also passed down as a prop; without
 * that, a footer would keep saying "just now" for the rest of the hour.
 */
function useMinuteTick(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => { setNow(Date.now()) }, 60_000)
    return () => { clearInterval(timer) }
  }, [])
  return now
}

function relativeTime(time: number, t: KanbanBoardProps['t'], now: number = Date.now()): string {
  const delta = Math.max(0, now - time)
  const minutes = Math.floor(delta / 60_000)
  if (minutes < 1) return t('time.justNow')
  if (minutes < 60) return t('time.minutesAgo', { count: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('time.hoursAgo', { count: hours })
  return t('time.daysAgo', { count: Math.floor(hours / 24) })
}

/** Format one instant under the operator's relative/absolute preference. */
function timeLabel(time: number, settings: KanbanSettings, t: KanbanBoardProps['t'], now?: number): string {
  if (!Number.isFinite(time)) return t('unavailable')
  if (settings.timeMode === 'relative') return relativeTime(time, t, now)
  // Short styles keep an absolute stamp inside a card or rail row.
  return new Date(time).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
}

/** Humanize an observed turn duration, or undefined when both bounds are unknown. */
function durationLabel(
  startedAt: number | undefined,
  finishedAt: number | undefined,
  t: KanbanBoardProps['t'],
): string | undefined {
  if (startedAt === undefined || finishedAt === undefined || finishedAt < startedAt) return undefined
  const seconds = Math.max(0, Math.round((finishedAt - startedAt) / 1000))
  if (seconds < 60) return t('time.durationSeconds', { count: seconds })
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return t('time.durationMinutes', { count: minutes })
  const hours = Math.floor(minutes / 60)
  return minutes % 60 === 0
    ? t('time.durationHoursOnly', { hours })
    : t('time.durationHours', { hours, minutes: minutes % 60 })
}

/**
 * Describe the agent that worked a card: its preset and the route it will use
 * next. Both are projections the card already carries, so the label never
 * claims an identity the Host did not publish.
 */
function agentLabel(card: BoardCard): string {
  const route = card.provider !== undefined && card.model !== undefined
    ? `${card.provider}/${card.model}`
    : card.model
  return [card.preset, route].filter((value): value is string => value !== undefined).join(' · ')
}

function saveFile(name: string, type: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => { URL.revokeObjectURL(url) }, 1000)
}

function statusKey(column: BoardColumn): `status.${BoardColumn}` {
  return `status.${column}`
}

interface CardProps {
  readonly card: BoardCard
  readonly settings: KanbanSettings
  readonly props: KanbanBoardProps
  /** Board clock for relative labels; a prop so memoized cards still age. */
  readonly now?: number
}

/**
 * Render one session's execution state, durable goal, navigation actions, and
 * agent tree. The tree renders inside this component instead of arriving as a
 * `children` prop: a JSX children element is a fresh object on every parent
 * render, which fails memo's shallow compare and re-renders every card on any
 * unrelated session update.
 */
export const TaskCard = memo(function TaskCard({ card, settings, props, now }: CardProps) {
  const { t } = props
  const attention = attentionReason(card, settings.contextWarningPercent)
  const stale = staleMinutes(card, now)
  const turnDuration = durationLabel(card.startedAt, card.finishedAt, t)
  const reportFailure = (cause: unknown): void => {
    props.actions.setError(errorText(cause))
  }
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter') props.openTask(card.id as SessionId)
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const index = BOARD_COLUMNS.indexOf(card.column)
    const direction = event.key === 'ArrowRight' ? 1 : -1
    const scope = event.currentTarget.closest('.dsk-columns') ?? document
    for (let target = index + direction; target >= 0 && target < BOARD_COLUMNS.length; target += direction) {
      const next = scope.querySelector<HTMLElement>(`[data-card-column="${BOARD_COLUMNS[target]}"]`)
      if (next === null) continue
      next.focus()
      break
    }
  }
  const moveable = card.blank && (card.column === 'inbox' || card.column === 'ready')
  return (
    <article
      className="dsk-card"
      data-card-column={card.column}
      data-card-id={card.id}
      draggable={moveable}
      tabIndex={0}
      onClick={() => { props.openTask(card.id as SessionId) }}
      onKeyDown={onKeyDown}
      onDragStart={(event) => { event.dataTransfer.setData('text/ds-kanban-session', card.id) }}
    >
      <div className="dsk-card-head">
        <strong>{card.title}</strong>
        <span className={`dsk-status dsk-status-${card.column}`}>{t(statusKey(card.column))}</span>
      </div>
      <div className="dsk-card-sub">
        {card.workspace ?? card.cwd ?? card.id}
      </div>
      <div className="dsk-card-badges">
        {card.unread === true && <span data-finished="true">{t('card.unreviewed')}</span>}
        {stale !== undefined && <span data-warning="true">{t('card.stale', { minutes: stale })}</span>}
        {card.archived && <span>{t('archived')}</span>}
        {card.queueLength !== undefined && card.queueLength > 0 && <span>{t('card.queued', { count: card.queueLength })}</span>}
        {card.preset !== undefined && <span>{card.preset}</span>}
        {card.provider !== undefined && card.model !== undefined && <span>{t('agents.nextModel', { model: `${card.provider}/${card.model}` })}</span>}
        {card.steps !== undefined && <span>{t('card.steps', { count: card.steps })}</span>}
        {card.childCount !== undefined && <span>{t('card.subagents', { count: card.childCount })}</span>}
        {turnDuration !== undefined && <span>{t('card.turnDuration', { duration: turnDuration })}</span>}
        {card.totalTokens !== undefined && <span>{t('card.tokens', { count: compactNumber(card.totalTokens) })}</span>}
        {card.contextPercent !== undefined && (
          <span data-warning={card.contextPercent >= settings.contextWarningPercent || undefined}>
            {t('card.context', { percent: Math.round(card.contextPercent) })}
          </span>
        )}
      </div>
      {card.goal !== undefined && <div className="dsk-goal">
        <strong>{t(`goal.${card.goal.goal.phase}`)}</strong>
        <p>{card.goal.goal.objective}</p>
        <span>{t('goal.rounds', { used: card.goal.roundsStarted, limit: card.goal.goal.maxGoalRounds })}</span>
        {card.goal.goal.phase === 'active' && !card.running && <span>{t('goal.activeHint')}</span>}
        {card.goal.goal.blockedReason !== undefined && <p className="dsk-failure">{card.goal.goal.blockedReason.message}</p>}
      </div>}
      {card.contextPercent !== undefined && (
        <div
          className="dsk-context-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(card.contextPercent)}
          aria-label={t('card.contextBar')}
        >
          <span style={{ width: `${card.contextPercent}%` }} data-tone={contextTone(card.contextPercent, settings.contextWarningPercent)} />
        </div>
      )}
      {card.failure !== undefined && <p className="dsk-failure">{card.failure}</p>}
      {attention !== undefined && <button className="dsk-attention" type="button" onClick={event => {
        event.stopPropagation()
        props.openTask(card.id as SessionId)
      }}>{t(`attention.${attention}`)}</button>}
      <AgentTree parentId={card.id as SessionId} props={props} />
      <div className="dsk-card-foot">
        {/* `updatedAt` is the latest human prompt, so it is only the turn time
            for a card this client has watched finish. */}
        <span>{card.running
          ? t('card.workingNow')
          : card.finishedAt !== undefined
            ? t('card.finishedAgo', { time: timeLabel(card.finishedAt, settings, t, now) })
            : card.blank
              ? t('card.createdAgo', { time: timeLabel(card.updatedAt, settings, t, now) })
              : t('card.promptedAgo', { time: timeLabel(card.updatedAt, settings, t, now) })}</span>
        <div className="dsk-card-actions">
          <button type="button" aria-label={t('card.copyId')} title={t('card.copyId')} onClick={(event) => {
            event.stopPropagation()
            void props.copyTaskId(card.id as SessionId).catch(reportFailure)
          }}><IconCopyOutline16 size={14} /></button>
          {card.running && <button type="button" aria-label={t('card.cancel')} title={t('card.cancel')} onClick={(event) => {
            event.stopPropagation()
            if (!window.confirm(t('card.confirmCancel', { title: card.title }))) return
            void props.cancelTask(card.id as SessionId).catch(reportFailure)
          }}><IconStopFill16 size={14} /></button>}
          {!card.archived && <button type="button" aria-label={t('card.archive')} title={t('card.archive')} onClick={(event) => {
            event.stopPropagation()
            const confirmKey = card.running ? 'card.confirmArchiveRunning' : 'card.confirmArchive'
            if (!window.confirm(t(confirmKey, { title: card.title }))) return
            const archive = card.running
              ? props.archiveTask(card.id as SessionId, { stopActivity: true })
              : props.archiveTask(card.id as SessionId)
            void archive.catch(reportFailure)
          }}><IconArchiveOutline20 size={14} /></button>}
        </div>
      </div>
    </article>
  )
})

interface ColumnProps {
  readonly column: BoardColumn
  readonly allCards: readonly BoardCard[]
  readonly cards: readonly BoardCard[]
  readonly settings: KanbanSettings
  readonly props: KanbanBoardProps
  readonly now: number
}

function BoardColumnView({ column, cards, allCards, settings, props, now }: ColumnProps) {
  const [limit, setLimit] = useState(COLUMN_CARD_PAGE_SIZE)
  const visibleCards = visibleColumnCards(cards, limit)
  return (
    <section
      className="dsk-column"
      data-column={column}
      onDragOver={(event: DragEvent) => {
        if (column !== 'inbox' && column !== 'ready') return
        event.preventDefault()
      }}
      onDrop={(event: DragEvent) => {
        if (column !== 'inbox' && column !== 'ready') return
        event.preventDefault()
        const id = event.dataTransfer.getData('text/ds-kanban-session')
        const target = dropColumn(id, column, allCards)
        if (target === undefined) return
        void props.setManual(id as SessionId, target).catch(cause => {
          props.actions.setError(errorText(cause))
        })
      }}
    >
      <header><h2>{props.t(`column.${column}`)}</h2><span>{cards.length}</span></header>
      {cards.length === 0 && <p className="dsk-column-empty">{props.t('column.empty')}</p>}
      <div className="dsk-card-list">
        {visibleCards.map(card => <TaskCard key={card.id} card={card} settings={settings} props={props} now={now} />)}
        {visibleCards.length < cards.length && <button className="dsk-show-more" type="button" onClick={() => {
          setLimit(current => current + COLUMN_CARD_PAGE_SIZE)
        }}>{props.t('column.showMore', { visible: visibleCards.length, total: cards.length })}</button>}
      </div>
    </section>
  )
}

function Columns({ cards, settings, props, now }: {
  readonly cards: readonly BoardCard[]
  readonly settings: KanbanSettings
  readonly props: KanbanBoardProps
  readonly now: number
}) {
  const focused = BOARD_COLUMNS.find(column => column === settings.status)
  const columns = focused === undefined ? BOARD_COLUMNS : [focused]
  return <div className="dsk-columns" data-focused={focused !== undefined || undefined}>{columns.map(column => (
    <BoardColumnView
      key={column}
      column={column}
      allCards={cards}
      cards={cards.filter(card => card.column === column)}
      settings={settings}
      props={props}
      now={now}
    />
  ))}</div>
}

interface CatchUpProps {
  /** Every unreviewed completion in the operator's workspace scope, newest first. */
  readonly cards: readonly BoardCard[]
  readonly settings: KanbanSettings
  readonly props: KanbanBoardProps
  readonly now: number
}

/**
 * Finished agents the operator has not opened yet, newest first.
 *
 * Every card here is a conversation whose agent stopped working while it was
 * not the open conversation, which is exactly the state that is hard to
 * reconstruct from a column view once several conversations are in flight. The
 * rail stays outside the columns so the row also shows agents whose card a
 * status filter would hide, and opening a row is what clears it: the shell
 * drops the reminder when that conversation becomes the main view.
 *
 * Rows wrap into a grid instead of scrolling sideways: a hidden row cannot be
 * caught up on, and below the first page the remainder is one click away.
 */
function CatchUpRail({ cards, settings, props, now }: CatchUpProps) {
  const { t } = props
  const [collapsed, setCollapsed] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const titleId = useId()
  const visible = showAll ? cards : cards.slice(0, CATCH_UP_LIMIT)
  const hidden = cards.length - visible.length
  return (
    <section className="dsk-catchup" aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{t('catchup.title')}</h2>
        <span className="dsk-catchup-count">{t('catchup.count', { count: cards.length })}</span>
        {!collapsed && hidden > 0 && (
          <button type="button" className="dsk-catchup-all" onClick={() => { setShowAll(true) }}>
            {t('catchup.showAll', { count: cards.length })}
          </button>
        )}
        <button type="button" aria-expanded={!collapsed} onClick={() => { setCollapsed(value => !value) }}>
          {t(collapsed ? 'catchup.show' : 'catchup.hide')}
        </button>
      </header>
      {!collapsed && <ol className="dsk-catchup-list" role="list">
        {visible.map(card => {
          const duration = durationLabel(card.startedAt, card.finishedAt, t)
          const agent = agentLabel(card)
          const meta = [
            card.workspace ?? card.cwd,
            agent === '' ? undefined : agent,
            card.childCount === undefined ? undefined : t('catchup.subagents', { count: card.childCount }),
            duration === undefined ? undefined : t('card.turnDuration', { duration }),
          ].filter((value): value is string => value !== undefined && value !== '')
          // The goal objective or failure is the closest thing to "what it did";
          // both are already on the card, so the rail never paraphrases work.
          const what = card.failure ?? card.goal?.goal.objective
          const at = card.finishedAt ?? card.updatedAt
          const validAt = Number.isFinite(at)
          return <li key={card.id}>
            <button
              className="dsk-catchup-card"
              type="button"
              data-catchup-id={card.id}
              onClick={() => { props.openTask(card.id as SessionId) }}
            >
              <strong>{card.title}</strong>
              {meta.length > 0 && (
                <span className="dsk-catchup-meta" title={meta.join(' · ')}>{meta.join(' · ')}</span>
              )}
              {what !== undefined && what !== '' && (
                <span className="dsk-catchup-what" title={what}>{what}</span>
              )}
              <time
                className="dsk-catchup-time"
                dateTime={validAt ? new Date(at).toISOString() : undefined}
                title={validAt ? new Date(at).toLocaleString() : undefined}
              >
                {card.finishedAt !== undefined
                  ? t('card.finishedAgo', { time: timeLabel(at, settings, t, now) })
                  : t('card.promptedAgo', { time: timeLabel(at, settings, t, now) })}
              </time>
            </button>
          </li>
        })}
      </ol>}
    </section>
  )
}

function NewTaskModal({ props, workspaces }: {
  readonly props: KanbanBoardProps
  readonly workspaces: WorkspaceSnapshot
}) {
  const { t } = props
  const dialogRef = useModalFocus<HTMLElement>()
  const mounted = useRef(true)
  const [workspace, setWorkspace] = useState('')
  const [preset, setPreset] = useState('')
  const [title, setTitle] = useState('')
  const [prompt, setPrompt] = useState('')
  const [presets, setPresets] = useState<readonly PresetOption[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => {
    let active = true
    void props.listPresets().then(rows => { if (active) setPresets(rows) }).catch(() => {})
    return () => { active = false }
  }, [props.listPresets])
  const submit = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError(undefined)
    try {
      const selectedWorkspace = workspaceId(workspace)
      await props.createTask({
        ...(selectedWorkspace === undefined ? {} : { workspaceId: selectedWorkspace }),
        ...(preset === '' ? {} : { preset }),
        ...(title.trim() === '' ? {} : { title }),
        prompt,
      })
      props.actions.setNewTaskOpen(false)
    } catch (cause) {
      if (mounted.current) setError(errorText(cause))
    } finally {
      if (mounted.current) setBusy(false)
    }
  }
  return <div
    className="dsk-modal-backdrop"
    role="presentation"
    onClick={event => { if (event.target === event.currentTarget && !busy) props.actions.setNewTaskOpen(false) }}
  >
    <section className="dsk-modal" role="dialog" aria-modal="true" aria-labelledby="dsk-new-title" ref={dialogRef} tabIndex={-1}>
      <h2 id="dsk-new-title">{t('new.title')}</h2>
      <label>{t('new.workspace')}<select value={workspace} onChange={event => { setWorkspace(event.target.value) }}>
        <option value="">{t('new.noWorkspace')}</option>
        {workspaces.items.map(item => <option key={item.workspaceId} value={item.workspaceId}>{item.title}</option>)}
      </select></label>
      <label>{t('new.preset')}<select value={preset} onChange={event => { setPreset(event.target.value) }}>
        <option value="">{t('new.defaultPreset')}</option>
        {presets.map(item => <option key={item.id} value={item.id}>{item.name ?? item.id}</option>)}
      </select></label>
      <label>{t('new.taskTitle')}<input value={title} placeholder={t('new.taskTitlePlaceholder')} onChange={event => { setTitle(event.target.value) }} /></label>
      <label>{t('new.prompt')}<textarea value={prompt} placeholder={t('new.promptPlaceholder')} onChange={event => { setPrompt(event.target.value) }} /></label>
      {error !== undefined && <p className="dsk-error" role="alert">{t('new.error', { message: error })}</p>}
      <footer>
        <button type="button" onClick={() => { props.actions.setNewTaskOpen(false) }}>{t('new.cancel')}</button>
        <button type="button" disabled={busy || prompt.trim() === ''} onClick={() => { void submit() }}>{busy ? t('new.creating') : t('new.create')}</button>
      </footer>
    </section>
  </div>
}

export function KanbanBoard(props: KanbanBoardProps) {
  const newTaskOpen = props.useStore(state => state.newTaskOpen)
  const error = props.useStore(state => state.error)
  const settingsSnapshot = props.useKanbanSettings(snapshot => snapshot)
  const settings = settingsSnapshot.value ?? DEFAULT_SETTINGS
  const sessions = props.useSessions(snapshot => snapshot)
  const workspaces = props.useWorkspaces(snapshot => snapshot)
  const status = (props as unknown as SessionStatusProps).useSessionStatus(snapshot => snapshot)
  const runtime = props.useRuntime(snapshot => snapshot)
  const completions = props.useCompletions(snapshot => snapshot)
  const connection = props.useConnectionGeneration(snapshot => snapshot)
  const now = useMinuteTick()
  const [search, setSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const projectCards = useMemo(createCardProjector, [])
  const allCards = useMemo(
    () => projectCards(sessions, workspaces, status, runtime, settings.manual, completions),
    [projectCards, sessions, workspaces, status, runtime, settings.manual, completions],
  )
  const cards = useMemo(
    () => filterCards(allCards, settings, search),
    [allCards, settings, search],
  )
  // Catch-up ignores the status and search filters on purpose: the agents that
  // finished outside this view are the ones a filter would hide.
  const scopedCards = useMemo(
    () => settings.workspace === ''
      ? allCards
      : allCards.filter(card => card.workspaceId === settings.workspace),
    [allCards, settings.workspace],
  )
  // Every unreviewed completion is ordered here; the rail pages its own rows so
  // the remainder stays reachable behind its "show all" button.
  const catchUp = useMemo(() => catchUpCards(scopedCards, scopedCards.length), [scopedCards])
  const stats = useMemo(() => aggregateStats(cards), [cards])
  const presetModels = useMemo(() => [...new Set(allCards.flatMap(card =>
    [card.preset, card.provider, card.model].filter((value): value is string => value !== undefined),
  ))].sort(), [allCards])
  const hasSelectedWorkspace = settings.workspace === ''
    || workspaces.items.some(item => item.workspaceId === settings.workspace)
  const hasSelectedPresetModel = settings.presetModel === ''
    || presetModels.includes(settings.presetModel)
  // The board is a panel page, so it is always mounted while its panel is
  // selected; Escape only dismisses the new-task dialog.
  useEffect(() => {
    if (!newTaskOpen) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') props.actions.setNewTaskOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('keydown', onKeyDown) }
  }, [newTaskOpen, props.actions])

  const reportFailure = (cause: unknown): void => {
    props.actions.setError(errorText(cause))
  }
  const set = <K extends keyof KanbanSettings>(field: K, value: KanbanSettings[K]): void => {
    void props.setSetting(field, value).catch(reportFailure)
  }
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (newTaskOpen || event.ctrlKey || event.metaKey || event.altKey) return
    const target = event.target
    if (
      event.key === '/'
      && !(target instanceof HTMLInputElement)
      && !(target instanceof HTMLTextAreaElement)
      && !(target instanceof HTMLElement && target.isContentEditable)
    ) {
      event.preventDefault()
      searchRef.current?.focus()
    }
  }
  const statButton = (label: string, value: string | number, status?: string) => status === undefined
    ? <div className="dsk-stat"><strong>{value}</strong><span>{label}</span></div>
    : <button className="dsk-stat" data-status={status || "all"} type="button" aria-pressed={settings.status === status} onClick={() => { set('status', status) }}>
      <strong>{value}</strong><span>{label}</span>
    </button>
  const renderBoard = (scopeCards: readonly BoardCard[]) =>
    <Columns cards={scopeCards} settings={settings} props={props} now={now} />
  return (
    <div className="dsk-root" data-density={settings.density} onKeyDown={onKeyDown}>
      <header className="dsk-topbar">
        <div className="dsk-topbar-lead">
          <div className="dsk-topbar-title">
            <h1>{props.t('title')}</h1>
            {connection === undefined && <span className="dsk-disconnected">{props.t('disconnected')}</span>}
            {settingsSnapshot.mode === 'memory' && <span className="dsk-persistence">{props.t('persistence.memory')}</span>}
          </div>
        </div>
        <nav>
          <button className="dsk-primary" type="button" onClick={() => { props.actions.setNewTaskOpen(true) }}>
            <IconPlusOutline16 size={14} /><span>{props.t('newTask')}</span>
          </button>
          <button type="button" onClick={() => { void props.refresh().catch(reportFailure) }}>
            <IconRefreshOutline16 size={14} /><span>{props.t('refresh')}</span>
          </button>
          <button type="button" onClick={() => { saveFile('ds-kanban.json', 'application/json', exportJson(cards)) }}>{props.t('exportJson')}</button>
          <button type="button" onClick={() => { saveFile('ds-kanban.csv', 'text/csv', exportCsv(cards)) }}>{props.t('exportCsv')}</button>
        </nav>
      </header>
      {error !== undefined && (
        <div className="dsk-error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => { props.actions.setError(undefined) }}>{props.t('error.dismiss')}</button>
        </div>
      )}
      <section className="dsk-stats" aria-label={props.t('title')}>
        {statButton(props.t('stats.visible'), stats.visible, '')}
        {statButton(props.t('stats.running'), stats.running, 'running')}
        {statButton(props.t('stats.waiting'), stats.waiting, 'waiting')}
        {statButton(props.t('stats.blocked'), stats.blocked, 'blocked')}
        {statButton(props.t('stats.completed'), stats.completed, 'done')}
        {statButton(props.t('stats.tokens'), compactNumber(stats.tokens))}
        {statButton(props.t('stats.context'), stats.averageContext === undefined ? props.t('unavailable') : `${Math.round(stats.averageContext)}%`)}
        {statButton(props.t('stats.workspaces'), stats.workspaces)}
      </section>
      <section className="dsk-filters">
        <label className="dsk-search"><span>{props.t('filters.search')}</span><input ref={searchRef} type="search" value={search} placeholder={props.t('filters.searchPlaceholder')} onChange={event => { setSearch(event.target.value) }} /></label>
        <label><span>{props.t('filters.workspace')}</span><select value={settings.workspace} onChange={event => { set('workspace', event.target.value) }}><option value="">{props.t('filters.allWorkspaces')}</option>{!hasSelectedWorkspace && <option value={settings.workspace}>{settings.workspace}</option>}{workspaces.items.map(item => <option key={item.workspaceId} value={item.workspaceId}>{item.title}</option>)}</select></label>
        <label><span>{props.t('filters.status')}</span><select value={settings.status} onChange={event => { set('status', event.target.value) }}><option value="">{props.t('filters.allStatuses')}</option><option value="attention">{props.t('filters.attention')}</option>{BOARD_COLUMNS.map(column => <option key={column} value={column}>{props.t(`column.${column}`)}</option>)}</select></label>
        <details className="dsk-view-options"><summary>{props.t('filters.options')}</summary><div className="dsk-options-grid">
        <label><span>{props.t('filters.presetModel')}</span><select value={settings.presetModel} onChange={event => { set('presetModel', event.target.value) }}><option value="">{props.t('filters.allPresetModels')}</option>{!hasSelectedPresetModel && <option value={settings.presetModel}>{settings.presetModel}</option>}{presetModels.map(value => <option key={value}>{value}</option>)}</select></label>
        <label><span>{props.t('filters.sort')}</span><select value={settings.sort} onChange={event => { set('sort', event.target.value as SortOrder) }}>{SORT_ORDERS.map(value => <option key={value} value={value}>{props.t(`sort.${value}`)}</option>)}</select></label>
        <label><span>{props.t('filters.density')}</span><select value={settings.density} onChange={event => { set('density', event.target.value as Density) }}>{DENSITIES.map(value => <option key={value} value={value}>{props.t(`density.${value}`)}</option>)}</select></label>
        <label><span>{props.t('filters.time')}</span><select value={settings.timeMode} onChange={event => { set('timeMode', event.target.value as TimeMode) }}>{TIME_MODES.map(value => <option key={value} value={value}>{props.t(`time.${value}`)}</option>)}</select></label>
        <label className="dsk-check"><input type="checkbox" checked={settings.activeOnly} onChange={event => { set('activeOnly', event.target.checked) }} />{props.t('filters.activeOnly')}</label>
        <label className="dsk-check"><input type="checkbox" checked={settings.includeArchived} onChange={event => { set('includeArchived', event.target.checked) }} />{props.t('filters.includeArchived')}</label>
        <label className="dsk-check"><input type="checkbox" checked={settings.hideBlank} onChange={event => { set('hideBlank', event.target.checked) }} />{props.t('filters.hideBlank')}</label>
        <label className="dsk-check"><input type="checkbox" checked={settings.groupByWorkspace} onChange={event => { set('groupByWorkspace', event.target.checked) }} />{props.t('filters.groupWorkspace')}</label>
        </div></details>
      </section>
      <p className="dsk-sr-only" role="status">{props.t('catchup.count', { count: catchUp.length })}</p>
      {catchUp.length > 0 && <CatchUpRail cards={catchUp} settings={settings} props={props} now={now} />}
      <main className="dsk-board-scroll">{sessions.phase === 'pending' ? <div className="dsk-state">{props.t('loading')}</div>
          : cards.length === 0 ? <div className="dsk-state">{props.t('empty')}</div>
            : settings.groupByWorkspace
              ? [...groupCards(cards)].map(([workspace, scoped]) => <section className="dsk-workspace-group" key={workspace}><h2>{workspace || props.t('workspace.ungrouped')}</h2>{renderBoard(scoped)}</section>)
              : renderBoard(cards)}
      </main>
      {newTaskOpen && <NewTaskModal props={props} workspaces={workspaces} />}
    </div>
  )
}
