/**
 * The layout's breakpoints as media queries, for script. CSS uses the matching Tailwind
 * breakpoints: `sm` (40rem), `md` (48rem) and `rail` (`--breakpoint-rail`, 48rem, the same as `md`) in global.css.
 */

/** Phones: the header shows the mark alone. */
export const PHONE_QUERY = '(max-width: 639.98px)';

/** Below this width panels are bottom sheets (ResponsivePanel) and the map collapses its attribution. */
export const SHEET_QUERY = '(max-width: 767.98px)';

/** From this width panels are side panels: the complement of SHEET_QUERY. */
export const SIDE_PANEL_QUERY = '(min-width: 768px)';

/** Below this width the filter rail is hidden and the filters live in the Filters sheet: the same width as the sheets. */
export const NO_RAIL_QUERY = SHEET_QUERY;

/**
 * A phone on its side: wide enough for a side panel, but too short for the desktop's. AppShell.astro repeats it, as CSS
 * can't read this.
 */
export const LANDSCAPE_PHONE_QUERY = '(orientation: landscape) and (max-height: 500px) and (pointer: coarse)';

/** Touch screens: no hover and no arrow keys to expect, and a tap can't be as precise as a mouse. */
export const TOUCH_QUERY = '(pointer: coarse)';
