<script setup lang="ts">
/**
 * Zoomable sunburst / icicle over the tree model (d3-hierarchy partition).
 * Shows the focus node plus three levels. Zooming tweens a "focus window"
 * (x-range and depth), so every arc moves consistently; honours reduced
 * motion. Hover lights the hovered group (shared with the list) while the rest
 * dim. In the sunburst a leader line names the slice under the pointer, a slice
 * too small for its own label when its row is hovered, and a picked group at the
 * end of the tree; the icicle shows a tooltip instead. All from data already
 * loaded (no fetching).
 */
import { hierarchy, partition, type HierarchyRectangularNode } from 'd3-hierarchy';
import { arc } from 'd3-shape';
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import ChartTip from '~/components/atoms/ChartTip.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { compact, full, percent, RANK_LABELS } from '~/lib/format';
import { colourOf } from '~/lib/tree/colours';
import { isExpandable, type TreeNode } from '~/lib/tree/model';
import { prefersReducedMotion } from '~/stores/reading';

const props = defineProps<{
  root: TreeNode;
  focus: TreeNode;
  /** Bumped whenever the (non-reactive) tree is mutated. */
  version: number;
  metric: 'records' | 'species';
  layout: 'sunburst' | 'icicle';
  selectedKey: number | null;
  loadingKey: number | null;
  /** The group under the pointer, here or in the list. */
  hoverKey: number | null;
}>();

const emit = defineEmits<{ pick: [node: TreeNode]; up: []; hover: [key: number | null] }>();

type PartitionNode = HierarchyRectangularNode<TreeNode>;
const LEVELS = 3;
/** Room kept around the sunburst for the picked group's leader line. */
const CALLOUT_ROOM_PX = 24;
const CALLOUT_RISE_PX = 14;
const CALLOUT_RUN_PX = 14;
/** How far the label's two lines reach above and below the line's end, to keep them in the chart. */
const CALLOUT_TEXT_ABOVE_PX = 22;
const CALLOUT_TEXT_BELOW_PX = 16;
/** In a portrait box the label sits above or below the sunburst instead: room for its two lines and the line's run. */
const STACKED_CALLOUT_ROOM_PX = 56;
/** Half a label's width, generously: the label's centre stays this far in from the box's sides. */
const STACKED_LABEL_HALF_WIDTH_PX = 80;
/** The label's baselines from the line's end: name then share, above it or below it. */
const STACKED_ABOVE_BASELINES = { name: -28, share: -12 } as const;
const STACKED_BELOW_BASELINES = { name: 18, share: 34 } as const;
const DIMMED_OPACITY = 0.3;
const MIN_BOX_PX = 240;
const FOCUS_TWEEN_MS = 650;
/** Slices narrower than this share of the focus are too thin to draw. */
const MIN_SLICE_SHARE = 0.0015;
/** An arc shorter than this has no room for a label. */
const MIN_LABEL_ARC_PX = 18;
/** A label character's width, roughly, for fitting names into a ring. */
const LABEL_CHAR_PX = 6.2;
/** How much fainter each ring is than the one inside it. */
const RING_FADE = 0.22;
/** Gap left at a ring's outer edge. */
const RING_GAP_PX = 1.5;
/** Below this box width the icicle stacks its columns under a header row. */
const NARROW_BOX_PX = 520;
const NARROW_HEADER_PX = 44;

const box = ref<HTMLDivElement>();
const width = ref(600);
const height = ref(600);
let resizeObserver: ResizeObserver | undefined;

onMounted(() => {
  resizeObserver = new ResizeObserver(([entry]) => {
    if (!entry) return;
    width.value = Math.max(MIN_BOX_PX, entry.contentRect.width);
    height.value = Math.max(MIN_BOX_PX, entry.contentRect.height);
  });
  if (box.value) resizeObserver.observe(box.value);
});
onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  cancelAnimationFrame(animationFrameId);
});

/** A node's size under the chosen metric, never negative. */
const value = (node: TreeNode) => Math.max(0, props.metric === 'records' ? node.records : node.species);

/** Partition of the whole loaded tree: x in [0,1], y in depth units. */
const layoutRoot = computed(() => {
  void props.version;
  const tree = hierarchy<TreeNode>(props.root, (node) => node.children)
    .sum((node) => (node.children?.length ? 0 : value(node)))
    .sort((left, right) => (right.value ?? 0) - (left.value ?? 0));
  return partition<TreeNode>().size([1, tree.height + 1])(tree);
});

const byKey = computed(() => {
  const lookup = new Map<number, PartitionNode>();
  layoutRoot.value.each((node) => lookup.set(node.data.key, node));
  return lookup;
});

/* ---- focus window, tweened ---- */
const viewWindow = shallowRef({ x0: 0, x1: 1, depth: 0 });
let animationFrameId = 0;

/** The focus window that frames a node, or the whole tree when it is not laid out. */
function targetFor(focus: TreeNode) {
  const node = byKey.value.get(focus.key);
  return node ? { x0: node.x0, x1: node.x1, depth: node.depth } : { x0: 0, x1: 1, depth: 0 };
}

/** Eases the focus window to the target, or jumps there when motion is reduced. */
function animateTo(target: { x0: number; x1: number; depth: number }) {
  cancelAnimationFrame(animationFrameId);
  const from = viewWindow.value;
  if (prefersReducedMotion()) {
    viewWindow.value = target;
    return;
  }
  const start = performance.now();
  const ease = (progress: number) =>
    progress < 0.5 ? 4 * progress * progress * progress : 1 - (-2 * progress + 2) ** 3 / 2;
  const step = (now: number) => {
    const eased = ease(Math.min(1, (now - start) / FOCUS_TWEEN_MS));
    viewWindow.value = {
      x0: from.x0 + (target.x0 - from.x0) * eased,
      x1: from.x1 + (target.x1 - from.x1) * eased,
      depth: from.depth + (target.depth - from.depth) * eased,
    };
    if (eased < 1) animationFrameId = requestAnimationFrame(step);
  };
  animationFrameId = requestAnimationFrame(step);
}

watch(
  () => [props.focus.key, props.version, props.metric] as const,
  (_unused, previous) => {
    const target = targetFor(props.focus);
    // Data changes (not focus changes) snap without animation.
    if (previous && previous[0] === props.focus.key) viewWindow.value = target;
    else animateTo(target);
  },
  { immediate: true },
);

/* ---- visible geometry ---- */
interface Shape {
  node: TreeNode;
  rel: number;
  x0: number;
  x1: number;
  value: number;
}

const shapes = computed<Shape[]>(() => {
  const { x0: focusStart, x1: focusEnd, depth: focusDepth } = viewWindow.value;
  const span = Math.max(1e-9, focusEnd - focusStart);
  const out: Shape[] = [];
  layoutRoot.value.each((node) => {
    const relativeDepth = node.depth - focusDepth;
    if (relativeDepth < 0.5 || relativeDepth > LEVELS + 0.5) return;
    const x0 = Math.max(0, Math.min(1, (node.x0 - focusStart) / span));
    const x1 = Math.max(0, Math.min(1, (node.x1 - focusStart) / span));
    if (x1 - x0 < MIN_SLICE_SHARE) return;
    out.push({ node: node.data, rel: relativeDepth, x0, x1, value: node.value ?? 0 });
  });
  return out;
});

/* sunburst */
/** Taller than wide, as on a phone: no room beside the sunburst for a label, so it goes above or below. */
const isStacked = computed(() => height.value > width.value);
const size = computed(() => {
  if (isStacked.value) {
    return Math.min(width.value - CALLOUT_ROOM_PX * 2, height.value - STACKED_CALLOUT_ROOM_PX * 2);
  }
  return Math.min(width.value, height.value) - CALLOUT_ROOM_PX * 2;
});
const ring = computed(() => size.value / 2 / (LEVELS + 1));
const sliceArc = arc<Shape>()
  .startAngle((shape) => shape.x0 * 2 * Math.PI)
  .endAngle((shape) => shape.x1 * 2 * Math.PI)
  .padAngle((shape) => Math.min((shape.x1 - shape.x0) * Math.PI, 0.004))
  .padRadius(() => ring.value * 1.5)
  .innerRadius((shape) => shape.rel * ring.value)
  .outerRadius((shape) => Math.max(shape.rel * ring.value, (shape.rel + 1) * ring.value - RING_GAP_PX));

/** A slice's rotated label, shortened to fit its ring; null when the arc is too short to hold one. */
function sunLabel(shape: Shape) {
  const midAngle = ((shape.x0 + shape.x1) / 2) * 360;
  const radius = (shape.rel + 0.5) * ring.value;
  const arcLen = (shape.x1 - shape.x0) * 2 * Math.PI * radius;
  if (arcLen < MIN_LABEL_ARC_PX || shape.rel > LEVELS) return null;
  const rotation = midAngle - 90;
  const flip = midAngle > 180;
  const maxChars = Math.floor((ring.value - 8) / LABEL_CHAR_PX);
  const text = labelText(shape.node);
  return {
    transform: `rotate(${rotation}) translate(${radius},0) rotate(${flip ? 180 : 0})`,
    text: text.length > maxChars ? `${text.slice(0, Math.max(3, maxChars - 1))}…` : text,
  };
}

/* icicle: columns by depth, focus in the first column (a header row when narrow) */
const isNarrow = computed(() => width.value < NARROW_BOX_PX);
const headerHeight = computed(() => (isNarrow.value ? NARROW_HEADER_PX : 0));
const columnWidth = computed(() => width.value / (isNarrow.value ? LEVELS : LEVELS + 1));

/** The icicle cell for a shape: its column by depth, its rows by share of the focus. */
function cellRect(shape: Shape) {
  const availableHeight = height.value - headerHeight.value;
  return {
    x: (isNarrow.value ? shape.rel - 1 : shape.rel) * columnWidth.value,
    y: headerHeight.value + shape.x0 * availableHeight,
    width: Math.max(0, columnWidth.value - 2),
    height: Math.max(0, (shape.x1 - shape.x0) * availableHeight - 1),
  };
}

/** A node's display name: its common name, else its scientific one. */
const labelText = (node: TreeNode) => node.common ?? node.name;

/* tooltip */
const tooltip = ref<{ x: number; y: number; node: TreeNode; value: number } | null>(null);
/** Anchors the icicle's tooltip to the hovered cell; the sunburst names slices with a leader line instead. */
function onMove(event: PointerEvent, shape: Shape) {
  if (event.pointerType === 'touch' || props.layout === 'sunburst') return;
  const box = (event.currentTarget as Element).getBoundingClientRect();
  tooltip.value = { x: box.left + box.width / 2, y: box.top, node: shape.node, value: shape.value };
}

/** The slice under the pointer here, to tell this chart's hovers from the list's. */
const chartHoverKey = ref<number | null>(null);

/** Tells the list which group the pointer is on; touch has no hover, so taps don't count. */
function onEnter(event: PointerEvent, shape: Shape) {
  if (event.pointerType === 'touch') return;
  chartHoverKey.value = shape.node.key;
  emit('hover', shape.node.key);
}

/** Off a slice (into a gap, the centre or out of the chart), its tip and highlight go with it. */
function onLeave() {
  tooltip.value = null;
  chartHoverKey.value = null;
  emit('hover', null);
}

/** Whether a node is a leaf: a species, or a group found to have nothing below it. */
const isEndOfTree = (node: TreeNode) => !isExpandable(node) || (node.loaded && !node.children?.length);

const focusTotal = computed(() => byKey.value.get(props.focus.key)?.value ?? 0);

/** The picked group, when it is a slice of the chart rather than its centre. */
const pickedShape = computed(() => shapes.value.find((shape) => shape.node.key === props.selectedKey) ?? null);

/** The group to light up: the hovered one, else a picked slice. Everything else dims. */
const spotlightKey = computed(() => props.hoverKey ?? pickedShape.value?.node.key ?? null);

/** Whether a node is the spotlit group or inside it (its sub-rings light with it). */
function isLit(node: TreeNode): boolean {
  if (spotlightKey.value === null || node.key === props.selectedKey) return true;
  for (let cursor: TreeNode | undefined = node; cursor; cursor = cursor.parent) {
    if (cursor.key === spotlightKey.value) return true;
  }
  return false;
}

const opacity = (shape: Shape) => {
  const depthOpacity = shape.node.key === props.selectedKey ? 1 : 0.95 - (shape.rel - 1) * RING_FADE;
  return isLit(shape.node) ? depthOpacity : depthOpacity * DIMMED_OPACITY;
};

/**
 * The slice the leader line names: the slice under the pointer, else a row hovered in the list
 * whose slice is too small for its own label, else a picked group at the end of the tree.
 */
const calloutShape = computed(() => {
  if (props.layout !== 'sunburst') return null;
  const chartHovered = shapes.value.find((shape) => shape.node.key === chartHoverKey.value);
  if (chartHovered) return chartHovered;
  const isListHover = props.hoverKey !== null && props.hoverKey !== chartHoverKey.value;
  const hovered = isListHover ? shapes.value.find((shape) => shape.node.key === props.hoverKey) : undefined;
  if (hovered) return sunLabel(hovered) ? null : hovered;
  const picked = pickedShape.value;
  return picked && isEndOfTree(picked.node) ? picked : null;
});

/** A leader line from the named slice out past the rings, ending in its name and share. */
const callout = computed(() => {
  const shape = calloutShape.value;
  if (!shape) return null;
  const angle = (shape.x0 + shape.x1) * Math.PI;
  const pointAt = (radius: number) => ({ x: radius * Math.sin(angle), y: -radius * Math.cos(angle) });
  const start = pointAt((shape.rel + 1) * ring.value - RING_GAP_PX);
  const outermostRing = Math.max(...shapes.value.map((visible) => (visible.rel + 1) * ring.value));
  const radialBend = pointAt(outermostRing + CALLOUT_RISE_PX);
  const line = isStacked.value
    ? stackedLine(start, radialBend, outermostRing, Math.cos(angle) >= 0)
    : sideLine(start, radialBend, Math.sin(angle) >= 0);
  return {
    ...line,
    start,
    colour: colourOf(shape.node),
    name: labelText(shape.node),
    share: focusTotal.value ? `${percent(shape.value / focusTotal.value)} of ${props.metric}` : '',
  };
});

type Point = { x: number; y: number };

/** Out from the slice, then sideways to a label beside the sunburst, kept inside the box's height. */
function sideLine(start: Point, radialBend: Point, isRight: boolean) {
  const halfHeight = height.value / 2;
  const bend = {
    x: radialBend.x,
    y: Math.min(halfHeight - CALLOUT_TEXT_BELOW_PX, Math.max(-halfHeight + CALLOUT_TEXT_ABOVE_PX, radialBend.y)),
  };
  const endX = bend.x + (isRight ? CALLOUT_RUN_PX : -CALLOUT_RUN_PX);
  return {
    path: `M${start.x} ${start.y}L${bend.x} ${bend.y}L${endX} ${bend.y}`,
    textX: endX + (isRight ? 4 : -4),
    nameY: bend.y - 7,
    shareY: bend.y + 10,
    anchor: isRight ? 'start' : 'end',
  };
}

/**
 * Out from the slice, then up or down past the rings (staying outside them, as it moves away from the centre) and
 * along to a centred label, kept inside the box's width.
 */
function stackedLine(start: Point, radialBend: Point, outermostRing: number, isAbove: boolean) {
  const baselines = isAbove ? STACKED_ABOVE_BASELINES : STACKED_BELOW_BASELINES;
  const lineY = (outermostRing + CALLOUT_RISE_PX) * (isAbove ? -1 : 1);
  const reach = Math.max(0, width.value / 2 - STACKED_LABEL_HALF_WIDTH_PX);
  const textX = Math.min(reach, Math.max(-reach, radialBend.x));
  return {
    path: `M${start.x} ${start.y}L${radialBend.x} ${radialBend.y}L${radialBend.x} ${lineY}L${textX} ${lineY}`,
    textX,
    nameY: lineY + baselines.name,
    shareY: lineY + baselines.share,
    anchor: 'middle',
  };
}
const centreLabel = computed(() => props.focus.common ?? props.focus.name);
</script>

<template>
  <div ref="box" class="tree-chart relative size-full select-none" @pointerleave="onLeave">
    <svg
      v-if="layout === 'sunburst'"
      :width="width"
      :height="height"
      class="absolute inset-0"
      role="img"
      :aria-label="`Sunburst of ${centreLabel}, sized by ${metric}. Use the list beside the chart to navigate.`"
    >
      <g :transform="`translate(${width / 2},${height / 2})`">
        <path
          v-for="shape in shapes"
          :key="shape.node.key"
          :d="sliceArc(shape) ?? ''"
          :fill="colourOf(shape.node)"
          :fill-opacity="opacity(shape)"
          :stroke="shape.node.key === selectedKey ? 'var(--accent)' : 'var(--bg)'"
          :stroke-width="shape.node.key === selectedKey ? 2.5 : 0.5"
          :class="{ 'animate-pulse': shape.node.key === loadingKey }"
          class="tree-shape cursor-pointer"
          @pointerenter="onEnter($event, shape)"
          @pointerleave="onLeave"
          @pointermove="onMove($event, shape)"
          @click="emit('pick', shape.node)"
        />
        <g class="pointer-events-none" fill="var(--bg)">
          <template v-for="shape in shapes" :key="`l-${shape.node.key}`">
            <text
              v-if="sunLabel(shape) && (shape !== calloutShape || shape.node.key === hoverKey)"
              :transform="sunLabel(shape)!.transform"
              text-anchor="middle"
              dominant-baseline="middle"
              class="text-[0.65625rem] font-medium"
            >
              {{ sunLabel(shape)!.text }}
            </text>
          </template>
        </g>
        <g v-if="callout" class="pointer-events-none" aria-hidden="true">
          <path :d="callout.path" fill="none" :stroke="callout.colour" stroke-width="1.5" />
          <circle :cx="callout.start.x" :cy="callout.start.y" r="3" :fill="callout.colour" />
          <text :x="callout.textX" :y="callout.nameY" :text-anchor="callout.anchor" class="fill-[var(--text)] text-sm">
            {{ callout.name }}
          </text>
          <text
            :x="callout.textX"
            :y="callout.shareY"
            :text-anchor="callout.anchor"
            class="fill-[var(--text-muted)] text-xs"
          >
            {{ callout.share }}
          </text>
        </g>
        <circle
          :r="ring - 2"
          fill="var(--surface)"
          stroke="var(--border)"
          class="cursor-pointer"
          @pointerenter="tooltip = null"
          @click="emit('up')"
        />
        <text text-anchor="middle" class="pointer-events-none fill-[var(--text)] font-display text-sm" y="-6">
          {{ centreLabel.length > 18 ? `${centreLabel.slice(0, 17)}…` : centreLabel }}
        </text>
        <text text-anchor="middle" class="pointer-events-none fill-[var(--text-subtle)] text-xs" y="12">
          {{ compact(focusTotal) }} {{ metric }}
        </text>
        <g v-if="focus.parent" class="pointer-events-none text-[var(--text-subtle)]">
          <UiIcon name="arrow-up" :size="10" x="-33" y="20" />
          <text class="fill-current text-xs" x="-19" y="28">zoom out</text>
        </g>
      </g>
    </svg>

    <svg
      v-else
      :width="width"
      :height="height"
      class="absolute inset-0"
      role="img"
      :aria-label="`Icicle chart of ${centreLabel}, sized by ${metric}. Use the list beside the chart to navigate.`"
    >
      <g v-if="isNarrow" class="cursor-pointer" @pointerenter="tooltip = null" @click="emit('up')">
        <rect :width="width - 2" :height="NARROW_HEADER_PX - 4" rx="2" fill="var(--surface-2)" stroke="var(--border)" />
        <UiIcon v-if="focus.parent" name="arrow-left" :size="12" x="10" y="15" class="text-[var(--text)]" />
        <text :x="focus.parent ? 26 : 10" :y="25" class="fill-[var(--text)] font-display text-sm">
          {{ centreLabel.length > 22 ? `${centreLabel.slice(0, 21)}…` : centreLabel }}
        </text>
        <text :x="width - 10" :y="25" text-anchor="end" class="fill-[var(--text-subtle)] text-xs">
          {{ compact(focusTotal) }} {{ metric }}
        </text>
      </g>
      <g v-else class="cursor-pointer" @pointerenter="tooltip = null" @click="emit('up')">
        <rect :width="columnWidth - 2" :height="height - 1" rx="2" fill="var(--surface-2)" stroke="var(--border)" />
        <text :x="10" :y="20" class="fill-[var(--text)] font-display text-sm">{{ centreLabel }}</text>
        <text :x="10" :y="38" class="fill-[var(--text-subtle)] text-xs">{{ compact(focusTotal) }} {{ metric }}</text>
        <g v-if="focus.parent" class="text-[var(--text-subtle)]">
          <UiIcon name="arrow-left" :size="10" x="10" y="48" />
          <text :x="23" :y="56" class="fill-current text-xs">zoom out</text>
        </g>
      </g>
      <g
        v-for="shape in shapes"
        :key="shape.node.key"
        class="cursor-pointer"
        @pointerenter="onEnter($event, shape)"
        @pointerleave="onLeave"
        @pointermove="onMove($event, shape)"
        @click="emit('pick', shape.node)"
      >
        <rect
          :x="cellRect(shape).x"
          :y="cellRect(shape).y"
          :width="cellRect(shape).width"
          :height="cellRect(shape).height"
          rx="0"
          :fill="colourOf(shape.node)"
          :fill-opacity="opacity(shape)"
          :stroke="shape.node.key === selectedKey ? 'var(--accent)' : 'none'"
          stroke-width="2.5"
          class="tree-shape"
          :class="{ 'animate-pulse': shape.node.key === loadingKey }"
        />
        <text
          v-if="cellRect(shape).height > 15 && cellRect(shape).width > 30"
          :x="cellRect(shape).x + 6"
          :y="cellRect(shape).y + 13"
          class="pointer-events-none text-[0.65625rem] font-medium"
          fill="var(--bg)"
        >
          {{
            labelText(shape.node).length > columnWidth / 6.5
              ? `${labelText(shape.node).slice(0, Math.floor(columnWidth / 6.5) - 1)}…`
              : labelText(shape.node)
          }}
        </text>
      </g>
    </svg>

    <ChartTip v-if="tooltip" :x="tooltip.x" :y="tooltip.y" @dismiss="tooltip = null">
      <p v-if="tooltip.node.common" class="font-medium text-text">{{ tooltip.node.common }}</p>
      <p class="sci-name text-muted">{{ tooltip.node.name }}</p>
      <p class="mt-1 text-subtle">
        {{ RANK_LABELS[tooltip.node.rank] ?? tooltip.node.rank }} · {{ full(tooltip.value) }} {{ metric }}
        <span v-if="focusTotal"
          >({{ ((tooltip.value / focusTotal) * 100).toFixed(tooltip.value / focusTotal < 0.01 ? 2 : 1) }}%)</span
        >
      </p>
    </ChartTip>
  </div>
</template>

<style scoped>
/* --dur-fast is 0 under reduced motion. */
.tree-shape {
  transition: fill-opacity var(--dur-fast) var(--ease);
}
</style>
