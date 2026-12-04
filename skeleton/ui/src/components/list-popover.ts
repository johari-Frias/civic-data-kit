/**
 * The look of the lists that open under the search card's controls (N11), shared by the city picker and the search
 * box: `card` fill, a 2 px `input-border` border and `radius-input`, as wide as the control that opens it.
 */
export const POPOVER_CLASS =
  "flex w-(--trigger-width) flex-col overflow-hidden rounded-input border-2 border-input-border bg-card font-body text-text";
/**
 * The list inside it scrolls when it is taller than its limit. The list box never draws a focus ring of its own: in
 * the combo box focus stays in the input, and the option under the keyboard is marked instead (below).
 */
export const LISTBOX_CLASS = "min-h-0 flex-1 overflow-y-auto outline-none!";
/**
 * One option: at least 48 px, padding 10 by 16. The option under the keyboard or the pointer has the `inset` fill and
 * a 3 px `focus` bar on its left edge (N11). The bar replaces the focus ring here, because the ring would be clipped by
 * the scrolling list. The 3 px transparent border keeps the text in place when the bar shows.
 */
export const OPTION_CLASS =
  "flex min-h-row cursor-pointer border-l-3 border-transparent py-2.5 pr-4 pl-3.25 outline-none! data-focused:border-focus data-focused:bg-inset data-hovered:bg-inset";
/** A status row in the same list ("Looking up addresses."), at 13 px in `text-muted`. */
export const STATUS_ROW_CLASS = "px-4 py-2.5 text-small text-text-muted";
