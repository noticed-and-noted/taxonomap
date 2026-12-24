<script setup lang="ts">
/**
 * The globe the game is played on, on two canvases: the board below, redrawn when it turns or the month changes, and
 * what moves above it. Drag to turn it, pinch or scroll to zoom, tap a cell to look at it. With the keyboard, arrows
 * step between the cells in reach and Enter goes.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { boardState, drawBoard, type BoardColours } from '~/lib/long-way/board';
import { monthOn } from '~/lib/long-way/calendar';
import { readColours } from '~/lib/long-way/colours';
import type { Table } from '~/lib/long-way/game';
import { dragged, pointUnder, projector, turnedTowards, type GlobeView } from '~/lib/long-way/globe';
import { cellAt, grid } from '~/lib/long-way/grid';
import { drawOverlay } from '~/lib/long-way/overlay';
import { endCell } from '~/lib/long-way/score';
import { hasKin } from '~/lib/long-way/stop';
import { startCell, weatherAt, type Trip } from '~/lib/long-way/travel';
import type { Game } from '~/lib/long-way/types';
import { drift, drawWind, scatter, type Streak } from '~/lib/long-way/wind';
import { prefersReducedMotion } from '~/stores/reading';

const props = defineProps<{
  table: Table;
  game: Game | null;
  trips: ReadonlyMap<number, Trip>;
  selected: number | null;
  ghostPath: readonly number[] | null;
}>();
const emit = defineEmits<{ look: [cell: number]; go: [cell: number]; moving: [isMoving: boolean] }>();

const STREAKS = 420;
const MS_PER_CELL = 420;
const TURN_SHARE = 0.09;
const SETTLED_DEGREES = 0.15;
const TAP_PX = 6;
const MAX_ZOOM = 4;
const PLAY_ZOOM = 1.45;
const BEAT_MS = 2200;
const MAX_FRAME_S = 0.05;
const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

const root = ref<HTMLElement>();
const boardCanvas = ref<HTMLCanvasElement>();
const overlayCanvas = ref<HTMLCanvasElement>();

const view = { lng: 0, lat: 20, radius: 100, middle: [0, 0] } as GlobeView;
const size = { width: 0, height: 0 };
let zoom = 1;
/** What the globe is turning to face, until it gets there or is dragged. */
let target: { lng: number; lat: number } | null = null;
let colours: BoardColours;
let streaks: Streak[] = [];
let isBoardStale = true;
let frame = 0;
let lastTime = 0;
/** Cells of the track drawn so far; the rest are being crossed. */
let shownTrack: number[] = [];
let moved = 1;

const day = computed(() => props.game?.day ?? 0);
const month = computed(() => monthOn(props.table.journey, day.value));
const state = computed(() => boardState(props.table.journey, props.table.world, props.table.wildlife, day.value));
const goal = computed(() => endCell(props.table.journey));
const kin = computed(() =>
  grid()
    .map((cell) => cell.index)
    .filter((cell) => hasKin(props.table.wildlife, cell, month.value)),
);
const reach = computed(() =>
  [...props.trips.values()].filter((trip) => trip.steps.length && !trip.isPushed).map((trip) => trip.cell),
);
const pushes = computed(() => [...props.trips.values()].filter((trip) => trip.isPushed).map((trip) => trip.cell));

/** This turn's weather in each cell, worked out as it is asked for. */
const weatherOf = computed(() => {
  const turn = props.game ?? { seed: 0, turn: 0, day: 0 };
  const known = new Map<number, ReturnType<typeof weatherAt>>();
  return (cell: number) => {
    const weather = known.get(cell) ?? weatherAt(turn, props.table.journey, props.table.world, cell);
    known.set(cell, weather);
    return weather;
  };
});

function face(cell: number): void {
  const { lng, lat } = grid()[cell]!;
  target = { lng, lat };
}

/** Fits both canvases to their box, at the screen's own sharpness. */
function resize(): void {
  const { width, height } = root.value!.getBoundingClientRect();
  Object.assign(size, { width, height });
  const ratio = Math.min(2, window.devicePixelRatio);
  for (const canvas of [boardCanvas.value!, overlayCanvas.value!]) {
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.getContext('2d')!.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  view.middle = [width / 2, height / 2];
  setZoom(zoom);
}

function setZoom(next: number): void {
  zoom = Math.max(1, Math.min(MAX_ZOOM, next));
  view.radius = (Math.min(size.width, size.height) / 2 - 10) * zoom;
  isBoardStale = true;
}

function turnTowardsTarget(): void {
  if (!target) return;
  const next = turnedTowards(view, target, prefersReducedMotion() ? 1 : TURN_SHARE);
  const isThere = Math.hypot(next.lng - view.lng, next.lat - view.lat) < SETTLED_DEGREES;
  Object.assign(view, next);
  isBoardStale = true;
  if (isThere) target = null;
}

/** Moves the traveller along the cells it has yet to cross. */
function moveAlong(milliseconds: number): void {
  const track = props.game?.track;
  if (!track || (moved >= 1 && shownTrack.length === track.length)) return;
  moved += prefersReducedMotion() ? 1 : milliseconds / MS_PER_CELL;
  if (moved < 1) return;
  if (shownTrack.length < track.length) {
    shownTrack = track.slice(0, shownTrack.length + 1);
    // Not 0, so a still-motion player's next frame finishes the step.
    moved = 0.001;
    return;
  }
  moved = 1;
  emit('moving', false);
}

function drawTop(time: number): void {
  const context = overlayCanvas.value!.getContext('2d')!;
  context.clearRect(0, 0, size.width, size.height);
  if (props.table.journey.windPower > 0) {
    drawWind(context, projector(view), streaks, weatherOf.value, colours.text);
  }
  const start = startCell(props.table.journey);
  drawOverlay(
    context,
    view,
    {
      traveller: props.table.journey.id,
      track: props.game ? shownTrack : [start],
      moved,
      reach: reach.value,
      pushes: pushes.value,
      preview: props.selected === null ? [] : (props.trips.get(props.selected)?.steps ?? []),
      kin: kin.value,
      goal: goal.value,
      ghost: props.ghostPath?.slice(0, (props.game?.turn ?? props.ghostPath.length) + 1) ?? null,
      beat: prefersReducedMotion() ? 0.4 : (time % BEAT_MS) / BEAT_MS,
    },
    colours,
  );
}

function tick(time: number): void {
  frame = requestAnimationFrame(tick);
  const milliseconds = Math.min(MAX_FRAME_S * 1000, time - lastTime);
  lastTime = time;
  moveAlong(milliseconds);
  turnTowardsTarget();
  if (!prefersReducedMotion()) streaks = drift(streaks, weatherOf.value, milliseconds / 1000);
  if (isBoardStale) {
    const context = boardCanvas.value!.getContext('2d')!;
    context.clearRect(0, 0, size.width, size.height);
    drawBoard(context, view, props.table.world, state.value, colours);
    isBoardStale = false;
  }
  drawTop(time);
}

function recolour(): void {
  colours = readColours(getComputedStyle(document.documentElement));
  isBoardStale = true;
}

/** Where each finger or the mouse is, while down. */
const pointers = new Map<number, { left: number; top: number }>();
let travelled = 0;

function onDown(event: PointerEvent): void {
  overlayCanvas.value!.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { left: event.clientX, top: event.clientY });
  if (pointers.size === 1) travelled = 0;
}

const spread = () => {
  const [first, second] = [...pointers.values()] as [{ left: number; top: number }, { left: number; top: number }];
  return Math.hypot(first.left - second.left, first.top - second.top);
};

function onMove(event: PointerEvent): void {
  const last = pointers.get(event.pointerId);
  if (!last) return;
  const before = pointers.size === 2 ? spread() : 0;
  pointers.set(event.pointerId, { left: event.clientX, top: event.clientY });
  const [across, down] = [event.clientX - last.left, event.clientY - last.top];
  travelled += Math.hypot(across, down);
  if (pointers.size === 2) return setZoom((zoom * spread()) / Math.max(1, before));
  if (travelled < TAP_PX) return;
  target = null;
  Object.assign(view, dragged(view, across, down));
  isBoardStale = true;
}

function onUp(event: PointerEvent): void {
  const isTap = pointers.size === 1 && travelled < TAP_PX && event.type === 'pointerup';
  pointers.delete(event.pointerId);
  if (!isTap) return;
  const box = overlayCanvas.value!.getBoundingClientRect();
  const point = pointUnder(view, event.clientX - box.left, event.clientY - box.top);
  if (point) pick(cellAt(point, props.game?.cell).index);
}

/** Looks at a cell; a second tap on it goes there. */
function pick(cell: number): void {
  if (cell === props.selected) emit('go', cell);
  else emit('look', cell);
}

function onWheel(event: WheelEvent): void {
  setZoom(zoom * Math.exp(-event.deltaY / 500));
}

/** Steps to the reachable cell that lies nearest in the arrow's direction. */
function step([across, down]: [number, number]): void {
  const project = projector(view);
  const from = project(grid()[props.selected ?? props.game!.cell]!.centre);
  const ahead = [...props.trips.keys()].flatMap((cell) => {
    const spot = project(grid()[cell]!.centre);
    const [right, below] = [spot.left - from.left, spot.top - from.top];
    const along = right * across + below * down;
    const aside = Math.abs(right * down) + Math.abs(below * across);
    return along > 1 ? [{ cell, distance: along + aside * 2 }] : [];
  });
  const [first, ...others] = ahead;
  if (first) emit('look', others.reduce((best, item) => (item.distance < best.distance ? item : best), first).cell);
}

function onKey(event: KeyboardEvent): void {
  const arrow = ARROWS[event.key];
  if (!props.trips.size) return;
  if (arrow) step(arrow);
  else if (event.key === 'Enter' && props.selected !== null) emit('go', props.selected);
  else return;
  event.preventDefault();
}

/** Starts drawing a run from where it stands: a new one, or one picked up again. */
function showRun(): void {
  shownTrack = [...(props.game?.track ?? [])];
  moved = 1;
  setZoom(props.game ? PLAY_ZOOM : 1);
  face(props.game?.cell ?? startCell(props.table.journey));
}

// Not on every turn: only when another journey or run is shown (a run's first diary line is its own).
watch([() => props.table, () => props.game?.diary[0]], showRun);
watch(state, () => (isBoardStale = true));
watch(
  () => props.game?.track.length,
  (length, before) => {
    if (!length || !before || length <= before) return;
    emit('moving', true);
    face(props.game!.cell);
  },
);

let resizeObserver: ResizeObserver | undefined;

onMounted(() => {
  recolour();
  resize();
  streaks = scatter(STREAKS);
  showRun();
  resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(root.value!);
  document.addEventListener('themechange', recolour);
  frame = requestAnimationFrame(tick);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  resizeObserver?.disconnect();
  document.removeEventListener('themechange', recolour);
});

defineExpose({ face });
</script>

<template>
  <div ref="root" class="relative min-h-0 min-w-0 overflow-clip">
    <canvas ref="boardCanvas" class="absolute inset-0 size-full" aria-hidden="true" />
    <canvas
      ref="overlayCanvas"
      class="absolute inset-0 size-full cursor-grab touch-none active:cursor-grabbing"
      role="application"
      tabindex="0"
      aria-label="Globe. Arrow keys look at the cells in reach, Enter goes there."
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @wheel.prevent="onWheel"
      @keydown="onKey"
    />
  </div>
</template>
