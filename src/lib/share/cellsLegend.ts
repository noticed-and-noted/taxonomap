/**
 * Spread's first-records legend for a GIF frame, as the map's legend dock shows it: the year's new cells against the
 * rest, split to scale, with their counts.
 */
import { full } from '~/lib/format';
import type { ShareLegend, ShareTheme, ShareTimelineBars } from './compose';

/** The least share of the bar the new cells get, so a few still key their colour. */
const MIN_FRESH_SHARE = 0.04;

/**
 * The legend for the timeline's current year, counted from its bar.
 * @param year The frame's year, as its caption writes it.
 */
export function cellsLegend(timeline: ShareTimelineBars, year: string, theme: ShareTheme): ShareLegend {
  const bar = timeline.bars[timeline.current];
  const title = `Cells in ${year}`;
  // Still counting: a grey bar holds the card's place, with no counts yet.
  if (timeline.isLoading) return { title, colours: [theme.border], labels: [], hasEndLabels: true };
  if (!bar?.value) return { title, colours: [theme.border], labels: ['No cells in view'], hasEndLabels: true };
  const freshShare = bar.fresh ? Math.max(MIN_FRESH_SHARE, bar.fresh / bar.value) : 0;
  const allLabel = timeline.isYearOnly ? 'recorded' : 'in all';
  return {
    title,
    colours: [theme.barNew, theme.barBefore],
    widths: [freshShare, 1 - freshShare],
    // The counts are estimates, from GBIF's tiles.
    labels: [`~${full(bar.fresh)} new`, `~${full(bar.value)} ${allLabel}`],
    hasEndLabels: true,
  };
}
