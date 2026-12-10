/** The scrollable body currently on screen registers here so the app tour can scroll a target into view. */
type Scroller = { scrollBy: (dy: number) => void };
let current: Scroller | null = null;

export function registerTourScroller(s: Scroller | null) {
  current = s;
}
export const getTourScroller = () => current;
