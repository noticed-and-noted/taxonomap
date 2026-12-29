<script setup lang="ts">
/**
 * What GIS mode writes over the map: the names of areas and lengths of lines, their corners, the handles one is
 * reshaped by, and the gaps' numbers. They are the page's own elements, so they use its typeface and can be dragged.
 */
import { useStore } from '@nanostores/vue';
import type { Map as MlMap } from 'maplibre-gl';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { cornersOf, type DrawnShape } from '~/lib/areas/model';
import { handlesOf, withHandleAt, type ShapeHandle } from '~/lib/areas/reshape';
import { lineText } from '~/lib/areas/words';
import type { LngLat } from '~/lib/gbif/params';
import { boxOf } from '~/lib/gis/places';
import { isOnNearSide, pointOf } from '~/lib/map/screen';
import { centreOf } from '~/lib/richness/hexGrid';
import {
  $draft,
  $draggedShape,
  $isReshaping,
  $selectedIndex,
  $shownItems,
  dropDraggedShape,
  selectItem,
} from '~/stores/drawn';
import { $areGapsMarked, $gisTab, $listedGaps } from '~/stores/gis';

const props = defineProps<{ map: MlMap }>();

/** A shape with more corners than this shows none: they would hide its edge. */
const MOST_CORNERS = 24;
/** How far an arrow key moves a handle, in px. */
const KEY_STEP_PX = 10;

const items = useStore($shownItems);
const selectedIndex = useStore($selectedIndex);
const draft = useStore($draft);
const isReshaping = useStore($isReshaping);
const gaps = useStore($listedGaps);
const areGapsMarked = useStore($areGapsMarked);
const tab = useStore($gisTab);

/** Goes up as the map moves, so the marks move with it. */
const moves = ref(0);
const follow = () => {
  moves.value++;
};
onMounted(() => {
  props.map.on('move', follow);
  props.map.on('resize', follow);
});
onBeforeUnmount(() => {
  props.map.off('move', follow);
  props.map.off('resize', follow);
});

/** The marks on the globe's near side, each with where it goes. */
function placed<Mark extends { place: LngLat }>(marks: readonly Mark[]): (Mark & { style: { transform: string } })[] {
  void moves.value;
  return marks
    .filter(({ place }) => isOnNearSide(props.map, [place[0], place[1]]))
    .map((mark) => {
      const { x, y } = pointOf(props.map, mark.place);
      return { ...mark, style: { transform: `translate(${x}px, ${y}px)` } };
    });
}

/** Where a shape's name goes: over the middle of an area's top edge, or at a line's end. */
function labelPlace(shape: DrawnShape): LngLat {
  const corners = cornersOf(shape);
  if (shape.kind === 'line') return corners.at(-1)!;
  const { west, east, north } = boxOf(corners);
  return [(west + east) / 2, north];
}

const labels = computed(() =>
  placed(
    items.value.map(({ name, shape }, index) => ({
      index,
      place: labelPlace(shape),
      text: shape.kind === 'line' ? lineText(shape.corners) : name,
      spokenName: `Select ${name}`,
      isSelected: index === selectedIndex.value,
    })),
  ),
);

const corners = computed(() => {
  const drawn = items.value.flatMap(({ shape }, index) => {
    const isSelected = index === selectedIndex.value;
    if (shape.kind === 'circle' || shape.corners.length > MOST_CORNERS || (isSelected && isReshaping.value)) return [];
    return shape.corners.map((place) => ({ place, isSelected }));
  });
  return placed([...drawn, ...(draft.value?.places ?? []).map((place) => ({ place, isSelected: true }))]);
});

const selectedShape = computed(() => (selectedIndex.value === null ? null : items.value[selectedIndex.value]!.shape));
const handles = computed(() =>
  isReshaping.value && selectedShape.value ? placed(handlesOf(selectedShape.value)) : [],
);

const gapMarks = computed(() => {
  const isListed = areGapsMarked.value && tab.value === 'coverage';
  return isListed ? placed(gaps.value.map((hex, index) => ({ place: centreOf(hex), number: index + 1 }))) : [];
});

/** The handle being dragged, with the shape as it was. */
let drag: { shape: DrawnShape; handle: ShapeHandle } | null = null;

function startDrag(event: PointerEvent, handle: ShapeHandle) {
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  drag = { shape: selectedShape.value!, handle };
}

function moveDrag(event: PointerEvent) {
  if (!drag) return;
  const box = props.map.getCanvas().getBoundingClientRect();
  const { lng, lat } = props.map.unproject([event.clientX - box.left, event.clientY - box.top]);
  $draggedShape.set(withHandleAt(drag.shape, drag.handle, [lng, lat]));
}

function endDrag() {
  if (drag) dropDraggedShape();
  drag = null;
}

const KEY_STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-KEY_STEP_PX, 0],
  ArrowRight: [KEY_STEP_PX, 0],
  ArrowUp: [0, -KEY_STEP_PX],
  ArrowDown: [0, KEY_STEP_PX],
};

function nudge(event: KeyboardEvent, handle: ShapeHandle) {
  const step = KEY_STEPS[event.key];
  if (!step) return;
  event.preventDefault();
  const point = pointOf(props.map, handle.place);
  const { lng, lat } = props.map.unproject([point.x + step[0], point.y + step[1]]);
  $draggedShape.set(withHandleAt(selectedShape.value!, handle, [lng, lat]));
  dropDraggedShape();
}
</script>

<template>
  <div class="gis-marks pointer-events-none absolute inset-0 overflow-hidden">
    <span v-for="(corner, index) in corners" :key="index" class="mark" :style="corner.style">
      <span class="corner" :class="{ selected: corner.isSelected }"></span>
    </span>
    <span v-for="gap in gapMarks" :key="gap.number" class="mark" :style="gap.style" aria-hidden="true">
      <span class="gap-number tabular-nums">{{ gap.number }}</span>
    </span>
    <span v-for="label in labels" :key="label.index" class="mark" :style="label.style">
      <button
        type="button"
        class="name-label"
        :class="{ 'pointer-events-auto': !draft && !isReshaping }"
        :aria-label="label.spokenName"
        :aria-pressed="label.isSelected"
        @click="selectItem(label.index)"
      >
        {{ label.text }}
      </button>
    </span>
    <span v-for="handle in handles" :key="`${handle.kind} ${handle.index}`" class="mark" :style="handle.style">
      <button
        type="button"
        class="handle pointer-events-auto"
        :class="`at-${handle.kind}`"
        :aria-label="
          handle.kind === 'corner' ? `Move corner ${handle.index + 1}` : `Add a corner after ${handle.index + 1}`
        "
        @pointerdown.prevent="startDrag($event, handle)"
        @pointermove="moveDrag"
        @pointerup="endDrag"
        @pointercancel="endDrag"
        @keydown="nudge($event, handle)"
      ></button>
    </span>
  </div>
</template>

<style scoped>
.mark {
  position: absolute;
  left: 0;
  top: 0;
}
.mark > * {
  position: absolute;
  transform: translate(-50%, -50%);
}
.corner {
  width: 6px;
  height: 6px;
  border: 1.5px solid var(--text);
  background: var(--bg);
}
.corner.selected {
  border-color: var(--accent);
}
.name-label {
  transform: translate(-50%, calc(-100% - 0.25rem));
  padding: 0.125rem 0.25rem;
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1.2;
  white-space: nowrap;
  color: var(--text);
  text-shadow:
    0 0 3px var(--bg),
    0 0 3px var(--bg),
    0 0 5px var(--bg),
    0 0 5px var(--bg);
}
.gap-number {
  display: grid;
  place-items: center;
  width: 1.375rem;
  height: 1.375rem;
  border: 1.5px solid var(--accent);
  border-radius: 50%;
  background: var(--bg);
  color: var(--text);
  font-size: 0.6875rem;
  font-weight: 500;
}
/* The dot is small so the edge shows; the button round it is big enough to grab. */
.handle {
  display: grid;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 50%;
  cursor: grab;
  touch-action: none;
}
.handle:active {
  cursor: grabbing;
}
.handle::after {
  content: '';
  box-sizing: border-box;
  width: 14px;
  height: 14px;
  border: 2px solid var(--bg);
  border-radius: 50%;
  background: var(--accent);
}
.handle.at-middle::after {
  width: 9px;
  height: 9px;
  border: 1.5px solid var(--accent);
  background: var(--bg);
}
@media (pointer: coarse) {
  .handle {
    width: 2.75rem;
    height: 2.75rem;
  }
}
</style>
