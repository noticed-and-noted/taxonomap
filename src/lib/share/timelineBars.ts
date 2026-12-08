/**
 * A GIF frame's timeline: a bar for each month or year, the frame's own in the accent, in the share image's foot (in
 * landscape, its header), and Analyse's species' photo: in the header, or floating on landscape's map.
 */
import { CARD_GAP, font, MAP_RADIUS, type Drawing } from './canvas';
import type { ShareTimelineBars, TimelineBar } from './compose';
import { drawStepWords } from './header';
import { drawInsetCredit, drawPhoto, type Box } from './speciesPanel';

/** The share of each bar's slot left as a gap. */
const BAR_GAP = 0.25;
/** Skeleton bars' heights, as shares of the chart's, repeated along it: a chart's shape with no data in it. */
const SKELETON_HEIGHTS = [0.45, 0.6, 0.8, 0.65, 0.5, 0.7];

/** Each bar's slot across `box`, and how tall a value stands, to scale with the tallest. */
interface BarPlot {
  slot: number;
  heightOf: (value: number) => number;
  base: number;
}

/** The plot of `bars` across `box`. */
function plotOf(bars: readonly TimelineBar[], box: Box): BarPlot {
  // Not a floor of 1: a share of the group's records is a fraction, and would scale to nothing.
  const tallest = Math.max(Number.MIN_VALUE, ...bars.map((bar) => bar.value));
  return {
    slot: box.width / bars.length,
    base: box.top + box.height,
    heightOf: (value) => (value / tallest) * box.height,
  };
}

/** The bars, the frame's own in the accent; on Spread's first records each its new cells on those recorded before. */
function drawBars({ context, theme }: Drawing, timeline: ShareTimelineBars, box: Box, plot: BarPlot) {
  const width = plot.slot * (1 - BAR_GAP);
  timeline.bars.forEach((bar, index) => {
    const left = box.left + index * plot.slot;
    if (index === timeline.current || !timeline.isStacked) {
      context.fillStyle = index === timeline.current ? theme.accent : theme.bar;
      context.fillRect(left, plot.base - plot.heightOf(bar.value), width, plot.heightOf(bar.value));
      return;
    }
    const before = plot.heightOf(bar.value - bar.fresh);
    context.fillStyle = theme.barBefore;
    context.fillRect(left, plot.base - before, width, before);
    context.fillStyle = theme.barNew;
    context.fillRect(left, plot.base - plot.heightOf(bar.value), width, plot.heightOf(bar.fresh));
  });
}

/** Still skeleton bars while the timeline's are counted. */
function drawSkeletonBars({ context, theme }: Drawing, count: number, box: Box, plot: BarPlot) {
  context.fillStyle = theme.border;
  for (let index = 0; index < count; index++) {
    const height = SKELETON_HEIGHTS[index % SKELETON_HEIGHTS.length]! * box.height;
    context.fillRect(box.left + index * plot.slot, plot.base - height, plot.slot * (1 - BAR_GAP), height);
  }
}

/** Says in the middle of `box` that the part of the map shown has nothing to chart, in place of empty bars. */
function drawNothingInView({ context, theme, unit, layout }: Drawing, isStacked: boolean, box: Box) {
  context.fillStyle = theme.subtle;
  context.font = font(theme.sans, layout.foot.records * unit);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(
    isStacked ? 'No cells in view' : 'No records in view',
    box.left + box.width / 2,
    box.top + box.height / 2,
  );
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
}

/** The photo's proportions, as most photos are. */
const PHOTO_ASPECT = 4 / 3;
/** How wide the photo floating on the map is, in the layout's units. */
const FLOATING_PHOTO_WIDTH = 20;

/** The space the frame's step and its value take at the bars' right, in the layout's units: the widest of them. */
const STEP_WORDS_WIDTH = 24;

/** Analyse's species' photo in `box`, its credit inset in its corner. */
function drawFeaturedPhoto(drawing: Drawing, box: Box, radius?: number | readonly number[]) {
  // Drawn only for Analyse's timeline, which always has its species.
  const featured = drawing.caption.featured!;
  drawPhoto(drawing, featured, box, radius);
  if (featured.photo) drawInsetCredit(drawing, featured, drawing.layout.foot.credit, box);
}

/**
 * The timeline's bars in `box`, the frame's own in the accent. Along the bottom the frame's step and its value stand
 * at their right; in landscape's header the header writes them.
 */
export function drawTimelineBars(drawing: Drawing, timeline: ShareTimelineBars | undefined, box: Box) {
  const { unit, layout } = drawing;
  if (!layout.isWide) drawStepWords(drawing, box.left + box.width, box.top + box.height / 2);
  // A fixed space for the step, not its width, so the bars hold still as the months' names change.
  const stepSpace = layout.isWide ? 0 : (STEP_WORDS_WIDTH + layout.foot.gap * 2) * unit;
  const chart = { ...box, width: box.width - stepSpace };
  if (!timeline?.bars.length) return;
  const plot = plotOf(timeline.bars, chart);
  if (timeline.isLoading) drawSkeletonBars(drawing, timeline.bars.length, chart, plot);
  else if (timeline.bars.every((bar) => !bar.value)) drawNothingInView(drawing, timeline.isStacked, chart);
  else drawBars(drawing, timeline, chart, plot);
}

/**
 * Analyse's species' photo floating on the map at its top left, in landscape: lined up with the header's card and
 * as far below it as the card is from the image's edge.
 */
export function drawFloatingPhoto(drawing: Drawing, map: Box) {
  const gap = CARD_GAP * drawing.unit;
  const width = FLOATING_PHOTO_WIDTH * drawing.unit;
  drawFeaturedPhoto(drawing, { left: map.left + gap, top: map.top + gap, width, height: width / PHOTO_ASPECT });
}

/**
 * Analyse's species' photo filling the header card's right end, top to bottom, in square and portrait.
 * @returns The header's box left beside it, for the mark and the title.
 */
export function drawHeaderPhoto(drawing: Drawing, header: Box): Box {
  const width = header.height * PHOTO_ASPECT;
  const left = header.left + header.width - width;
  // Its right corners round off with the card's.
  drawFeaturedPhoto(drawing, { left, top: header.top, width, height: header.height }, [0, MAP_RADIUS, MAP_RADIUS, 0]);
  return { ...header, width: left - header.left };
}
