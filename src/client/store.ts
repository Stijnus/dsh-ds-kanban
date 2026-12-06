/** Root-scoped dialog and error state for the board page. */
import { defineStore } from '@deepseek-ai/dsh-client-store'

export interface KanbanViewState {
  newTaskOpen: boolean
  error: string | undefined
}

/** Build one root-scoped view store shared by the board page and its panel icon. */
export function createKanbanViewStore() {
  return defineStore({
    init: (): KanbanViewState => ({
      newTaskOpen: false, error: undefined,
    }),
    actions: {
      /** Clear the dialog and error state when navigating to a session. */
      close: draft => {
        draft.newTaskOpen = false
        draft.error = undefined
      },
      setNewTaskOpen: (draft, value: boolean) => { draft.newTaskOpen = value },
      setError: (draft, message: string | undefined) => { draft.error = message },
    },
  })
}
