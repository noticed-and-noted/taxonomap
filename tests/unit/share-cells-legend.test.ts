/** Spread's first-records legend on a share frame, as the map's legend dock shows it. */
import { cellsLegend } from '~/lib/share/cellsLegend';
import type { ShareTheme, ShareTimelineBars } from '~/lib/share/compose';

const THEME = { border: 'border', barNew: 'new', barBefore: 'before' } as ShareTheme;

/** A timeline on its first year, whose bar is `bar`. */
const timelineOf = (bar: { value: number; fresh: number } | null, isYearOnly = false): ShareTimelineBars => ({
  bars: bar ? [bar] : [],
  current: 0,
  isStacked: true,
  isYearOnly,
});

describe('cellsLegend', () => {
  it("splits the bar to scale between the year's new cells and the rest, with their counts", () => {
    expect(cellsLegend(timelineOf({ value: 1000, fresh: 250 }), '2003', THEME)).toEqual({
      title: 'Cells in 2003',
      colours: ['new', 'before'],
      widths: [0.25, 0.75],
      labels: ['~250 new', '~1,000 in all'],
      hasEndLabels: true,
    });
  });

  it('keeps a sliver for a few new cells, none for no new ones, and says when a year stands alone', () => {
    expect(cellsLegend(timelineOf({ value: 1000, fresh: 1 }), '2003', THEME).widths![0]).toBe(0.04);
    expect(cellsLegend(timelineOf({ value: 10, fresh: 0 }), '2003', THEME).widths).toEqual([0, 1]);
    expect(cellsLegend(timelineOf({ value: 10, fresh: 0 }, true), '2003', THEME).labels[1]).toBe('~10 recorded');
  });

  it('greys the bar with no cells in view', () => {
    const empty = { title: 'Cells in 2003', colours: ['border'], labels: ['No cells in view'], hasEndLabels: true };
    expect(cellsLegend(timelineOf({ value: 0, fresh: 0 }), '2003', THEME)).toEqual(empty);
    expect(cellsLegend(timelineOf(null), '2003', THEME)).toEqual(empty);
  });
});
