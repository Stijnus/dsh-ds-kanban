/** Sidebar panel contributions: the board's checklist glyph and its attention count at the row end. */
import { useMemo } from 'react'
import { createCardProjector, isAttention } from './board.ts'
import type { PanelCountProps, PanelIconProps, SessionStatusProps } from './contracts.ts'
import { IconChecklistOutline14 } from './icons.tsx'
import { DEFAULT_SETTINGS } from '../settings.ts'

export type { PanelCountProps, PanelIconProps }

/**
 * Render the panel mark at the sidebar's requested size. The sidebar owns the
 * row button, label, and selected state; the attention count lives in the
 * row's trailing slot so it never covers the glyph.
 * @param props - the sidebar's icon share.
 * @returns the decorative checklist glyph.
 */
export function PanelIcon({ size = 18 }: PanelIconProps) {
  return <IconChecklistOutline14 size={size} />
}

/**
 * Render the live attention count at the end of the panel's navigation row.
 * The expanded sidebar shows a compact warning pill; the collapsed rail has
 * room only for a dot over the icon's top trailing corner. Both leave the
 * localized sentence as the row button's accessible description.
 * @param props - the row's width state, the projection's live sources, and copy.
 * @returns the count, or null when no task needs attention.
 */
export function PanelCount(props: PanelCountProps) {
  const { t, wide, useSessions, useWorkspaces } = props
  const settings = props.useKanbanSettings(snapshot => snapshot.value ?? DEFAULT_SETTINGS)
  const runtime = props.useRuntime(snapshot => snapshot)
  const sessions = useSessions(snapshot => snapshot)
  const workspaces = useWorkspaces(snapshot => snapshot)
  const status = (props as unknown as SessionStatusProps).useSessionStatus(snapshot => snapshot)
  const projectCards = useMemo(createCardProjector, [])
  const cards = useMemo(
    () => projectCards(sessions, workspaces, status, runtime, settings.manual),
    [projectCards, sessions, workspaces, status, runtime, settings.manual],
  )
  const attention = cards.filter(card =>
    (settings.includeArchived || !card.archived)
    && isAttention(card, settings.contextWarningPercent),
  ).length
  if (attention === 0) return null
  const description = t('sidebar.attention', { count: attention })
  return (
    <span className="dsk-panel-count" data-wide={wide ? '' : undefined} title={description}>
      {wide && <span aria-hidden="true">{attention}</span>}
      <span className="dsk-panel-sr">{description}</span>
    </span>
  )
}
