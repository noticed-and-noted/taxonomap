/**
 * The Blocks chart: a group's sub-groups as a treemap. Every block is big enough to tap and to name, so the smallest
 * are drawn over scale, and those too small to draw share one block, or one strip along the foot when together they
 * outweigh the smallest block drawn (always a strip on desktop's top level).
 */
import { hierarchy, treemap, treemapSquarify } from 'd3-hierarchy';

import { foldGroups, groupTotal, shareTogether, type TreeMetric } from './groups';
import { LINE_HEIGHT, linesIn } from './label-fit';
import { displayName, type TreeNode } from './model';

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** One block: a group, or (`rest`) the sub-groups of `node` too small to draw on their own. */
export interface TreeBlock extends Box {
  node: TreeNode;
  rest?: TreeNode[];
  /** Its share of the group the chart is of, 0 to 1. */
  share: number;
  /** How many blocks it is drawn inside. */
  depth: number;
  /** It has blocks inside it, under its name. */
  isOpen: boolean;
}

/** How finely a chart is cut: phones draw few blocks, for fingers; desktop draws more, inside each other, for a pointer. */
export interface BlockScale {
  /** The least a block may be. */
  minWidth: number;
  minHeight: number;
  /** What the smallest groups are drawn at. More than the least sides make, as few blocks come out square. */
  minArea: number;
  /** The most blocks inside the open group, or inside one of its blocks. */
  maxBlocks: number;
  /** A group under this share of the one it is in is counted with the rest rather than blown up to a legible size. */
  minShare: number;
  /** How many levels are drawn inside the top level's blocks. */
  nestedLevels: number;
  /** An open block's name row. */
  headerHeight: number;
  /** A block smaller than this has no room for others inside it. */
  minOpenWidth: number;
  minOpenHeight: number;
  /** Desktop's blocks hold their whole names; on phones a long one is hyphenated or clipped. */
  hasWholeNames: boolean;
}

export const PHONE_BLOCKS: BlockScale = {
  minWidth: 60,
  minHeight: 44,
  minArea: 4600,
  maxBlocks: 8,
  minShare: 0.01,
  nestedLevels: 1,
  headerHeight: 44,
  minOpenWidth: 150,
  minOpenHeight: 120,
  hasWholeNames: false,
};

export const DESKTOP_BLOCKS: BlockScale = {
  minWidth: 64,
  minHeight: 40,
  minArea: 5200,
  maxBlocks: 24,
  minShare: 0.004,
  nestedLevels: 3,
  headerHeight: 32,
  minOpenWidth: 150,
  minOpenHeight: 110,
  hasWholeNames: true,
};

/** The strip for the rest: a full touch target. */
const STRIP_HEIGHT_PX = 44;
/** The space around the blocks inside an open one. */
const OPEN_INSET_PX = 4;

/** A name's size by the block's room, largest first. */
const NAME_SIZES = [
  { minWidth: 220, minHeight: 120, fontPx: 18 },
  { minWidth: 130, minHeight: 56, fontPx: 15 },
  { minWidth: 0, minHeight: 0, fontPx: 13 },
] as const;
/** A desktop block's padding and gap at both sides, and what those and the share's line take of its height. */
const NAME_INSET_PX = 20;
const NAME_SURROUND_PX = 36;

/** The size a desktop block's name is set at. */
export function nameSize({ width, height }: Pick<Box, 'width' | 'height'>): number {
  const size = NAME_SIZES.find((step) => width >= step.minWidth && height >= step.minHeight);
  return size?.fontPx ?? NAME_SIZES[NAME_SIZES.length - 1]!.fontPx;
}

/** What one block will hold, before it is placed. */
type Portion = Pick<TreeBlock, 'node' | 'rest' | 'share'>;

/** What every step of one chart's layout works from. */
interface Chart {
  metric: TreeMetric;
  /** The open group's total, which every block's share is of. */
  whole: number;
  scale: BlockScale;
}

/** Lays portions out in a box, each with at least the smallest block's area. */
function place(portions: readonly Portion[], box: Box, minArea: number): (Portion & Box)[] {
  const drawnShare = portions.reduce((total, portion) => total + portion.share, 0) || 1;
  const leastShare = (drawnShare * minArea) / (box.width * box.height);
  const root = hierarchy<{ portion?: Portion; portions?: readonly { portion: Portion }[] }>(
    { portions: portions.map((portion) => ({ portion })) },
    (datum) => datum.portions,
  ).sum((datum) => (datum.portion ? Math.max(datum.portion.share, leastShare) : 0));

  return treemap<{ portion?: Portion }>()
    .tile(treemapSquarify.ratio(1))
    .size([box.width, box.height])(root)
    .leaves()
    .flatMap(({ data, x0, x1, y0, y1 }) =>
      data.portion
        ? [{ ...data.portion, left: box.left + x0, top: box.top + y0, width: x1 - x0, height: y1 - y0 }]
        : [],
    );
}

/** An open desktop block's share, at the end of its name's line. */
const HEADER_SHARE_PX = 44;

/** Room for an open block's name whole on its one line. */
function holdsHeader(block: Portion & Box): boolean {
  return linesIn(displayName(block.node), block.width - NAME_INSET_PX - HEADER_SHARE_PX, nameSize(block)) === 1;
}

/** Room for a block's whole name over its share; the block for the rest only ever says "12 more". */
function holdsName(block: Portion & Box): boolean {
  if (block.rest) return true;
  const fontPx = nameSize(block);
  const lines = linesIn(displayName(block.node), block.width - NAME_INSET_PX, fontPx);
  return lines !== null && lines * fontPx * LINE_HEIGHT <= block.height - NAME_SURROUND_PX;
}

/** The biggest sub-groups as blocks with the rest as one more, where the rest is no bigger than they are. */
function withRestBlock(portions: readonly Portion[], rest: Portion | undefined, box: Box, minArea: number) {
  if (!rest) return place(portions, box, minArea);
  const isRestSmallest = portions.every((portion) => rest.share <= portion.share);
  return isRestSmallest ? place([...portions, rest], box, minArea) : null;
}

/** The biggest sub-groups as blocks over a strip for the rest, which is not to scale. */
function withRestStrip(portions: readonly Portion[], rest: Portion | undefined, box: Box, minArea: number) {
  if (!rest) return null;
  const roomAbove = Math.max(0, box.height - STRIP_HEIGHT_PX);
  const strip = { ...rest, ...box, top: box.top + roomAbove, height: STRIP_HEIGHT_PX };
  return [...place(portions, { ...box, height: roomAbove }, minArea), strip];
}

/** As many sub-groups as fit, biggest first, and the rest together; none when not even one fits. */
function placeLevel(node: TreeNode, box: Box, depth: number, chart: Chart): (Portion & Box)[] {
  const { metric, whole, scale } = chart;
  const isStripFirst = scale.hasWholeNames && depth === 0;
  const isBigEnough = (block: Box) => block.width >= scale.minWidth && block.height >= scale.minHeight;

  const placeWhere = (isFitting: (block: Portion & Box) => boolean) => {
    for (let limit = scale.maxBlocks; limit > 0; limit--) {
      const { shown, rest } = foldGroups(node, metric, limit, scale.minShare);
      const portions: Portion[] = shown.map((child) => ({ node: child, share: whole ? child[metric] / whole : 0 }));
      const together = rest.length ? { node, rest, share: shareTogether(rest, metric, whole) } : undefined;
      const asBlock = withRestBlock(portions, together, box, scale.minArea);
      const asStrip = withRestStrip(portions, together, box, scale.minArea);
      const fitting = (isStripFirst ? [asStrip, asBlock] : [asBlock, asStrip]).find((blocks) =>
        blocks?.every(isFitting),
      );
      if (fitting) return fitting;
    }
    return null;
  };
  const wholeNames = scale.hasWholeNames ? placeWhere((block) => isBigEnough(block) && holdsName(block)) : null;
  if (wholeNames) return wholeNames;
  // A block whose insides can't all be named stays closed. The chart itself must not come out empty because of one name
  // too long for any block: there, names may be clipped, as on phones.
  return scale.hasWholeNames && depth > 0 ? [] : (placeWhere(isBigEnough) ?? []);
}

/** A level's blocks, each followed by the blocks inside it while there is room for them. */
function layoutLevel(node: TreeNode, box: Box, depth: number, chart: Chart): TreeBlock[] {
  const { scale } = chart;
  return placeLevel(node, box, depth, chart).flatMap((block) => {
    const hasRoom = block.width >= scale.minOpenWidth && block.height >= scale.minOpenHeight;
    const isClosed = !hasRoom || block.rest || depth >= scale.nestedLevels;
    if (isClosed || (scale.hasWholeNames && !holdsHeader(block))) return [{ ...block, depth, isOpen: false }];
    const inner: Box = {
      left: block.left + OPEN_INSET_PX,
      top: block.top + scale.headerHeight,
      width: block.width - 2 * OPEN_INSET_PX,
      height: block.height - scale.headerHeight - OPEN_INSET_PX,
    };
    const inside = layoutLevel(block.node, inner, depth + 1, chart);
    return [{ ...block, depth, isOpen: inside.length > 0 }, ...inside];
  });
}

/**
 * A group's sub-groups as blocks filling a box; at the top of the tree the big ones are open, showing what is inside
 * them.
 * @param node The group the chart is of.
 * @param metric What sizes the blocks.
 */
export function layoutBlocks(
  node: TreeNode,
  metric: TreeMetric,
  box: Pick<Box, 'width' | 'height'>,
  scale: BlockScale,
): TreeBlock[] {
  const nestedLevels = node.rank === 'ROOT' ? scale.nestedLevels : 0;
  const chart = { metric, whole: groupTotal(node, metric), scale: { ...scale, nestedLevels } };
  return layoutLevel(node, { left: 0, top: 0, width: box.width, height: box.height }, 0, chart);
}
