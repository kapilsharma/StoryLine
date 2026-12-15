import type { Board } from '@shared/types'

/** The hint at the top of a board tab's tooltip in the app. */
export const BOARD_TAB_HINT = 'Drag to reorder · double-click or right-click to rename · right-click to delete'

/**
 * A board tab's tooltip (#242, same layout as Zyx Plot #34): the hint, then
 * `---` and the board's description if it has one. Plain text, shown as written
 * (line breaks kept, no Markdown).
 *
 * On the published site (`readOnly`) nothing can be dragged, renamed or
 * deleted, so the hint is left out and the tooltip is only the description;
 * with none there is no tooltip.
 */
export function boardTabTitle(board: Pick<Board, 'description'>, readOnly = false): string | undefined {
  const description = board.description?.trim()
  if (readOnly) return description || undefined
  return description ? `${BOARD_TAB_HINT}\n---\n${description}` : BOARD_TAB_HINT
}
