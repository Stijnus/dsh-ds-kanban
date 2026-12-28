/** Host half of DS Kanban: register only the plugin-owned settings namespace. */
import type { Context } from '@deepseek-ai/cordis'
// Type-only: loads the Context.settings declaration merging from the Service Definition.
import type {} from '@deepseek-ai/dsh-settings'
import { KanbanSettingsSchema } from './settings-schema.ts'
import { SETTINGS_NAMESPACE } from './settings.ts'

/** Cordis plugin name. */
export const name = 'ds-kanban'
/** The settings provider is optional so the board can report a memory-only deployment. */
export const inject: string[] = []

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
