/** Sidebar panel-list mark: the board's checklist glyph plus its attention count. */
import { useMemo } from 'react'
import { createCardProjector, isAttention } from './board.ts'
import type { SessionStatusProps, SidebarActionProps } from './contracts.ts'
import { IconChecklistOutline14 } from './icons.tsx'
import { DEFAULT_SETTINGS } from '../settings.ts'

/** Owner share plus the hooks, locale, and Session facts the count needs. */
export type PanelIconProps =
  Pick<SidebarActionProps, 't' | 'useRuntime' | 'useKanbanSettings' | 'useSessions' | 'useWorkspaces'>
  & { readonly size?: number; readonly active?: boolean }

/**
 * Render the panel mark at the sidebar's requested size and overlay the live
 * attention count. The sidebar owns the row button, label, and selected state;
 * the count is visual-only because the row marks its glyph `aria-hidden`.
 * @param props - the sidebar's icon share plus the projection's live sources.
 * @returns the checklist glyph and, when tasks need attention, its count badge.
 */
export function PanelIcon(props: PanelIconProps) {
  const { t, size = 18, useSessions, useWorkspaces } = props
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
  const attention = cards.filter(card => isAttention(card, settings.contextWarningPercent)).length
  return (
    <span className="dsk-panel-mark">
      <IconChecklistOutline14 size={size} />
      {attention > 0 && (
        <span className="dsk-panel-badge" title={t('sidebar.attention', { count: attention })}>
          {attention}
        </span>
      )}
    </span>
  )
}
