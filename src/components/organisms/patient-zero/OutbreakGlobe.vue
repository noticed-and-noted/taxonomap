<script setup lang="ts">
/**
 * The globe Patient Zero is played on, on two canvases: the land below, redrawn as it turns, and above it the colonies,
 * the ships and the enemies. Drag to turn it, pinch or scroll to zoom, tap a ship's port to board it or any land to look
 * at it. With the keyboard, arrows turn it and plus and minus zoom; everything else can be done in the panel.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { dragged, pointUnder, projector, turnedTowards, type GlobeView } from '~/lib/long-way/globe';
import { cellAt, grid } from '~/lib/long-way/grid';
import {
  drawColonies,
  drawGlobe,
  drawHunters,
  drawVoyages,
  outlinePlaces,
  readColours,
  shipPath,
  type BoardColours,
  type Voyage,
} from '~/lib/patient-zero/board';
import { LAST_TURN } from '~/lib/patient-zero/calendar';
import { recordedBy, reachedBy } from '~/lib/patient-zero/card';
import type { Game, OutbreakLayer, Ship, Table } from '~/lib/patient-zero/types';
import { prefersReducedMotion } from '~/stores/reading';

const props = defineProps<{
  table: Table;
  game: Game | null;
  /** The game before its last turn, to show what the turn changed. */
  before: Game | null;
  /** The port it starts from, while that is being chosen. */
  startPort: string;
  ships: readonly Ship[];
  aboard: readonly string[];
  /** What a finished game shows. */
  layer: OutbreakLayer;
  /** The turn a replay has got to, or null for the end. */
  replayTurn: number | null;
  /** Places a rival reached. */
  rivalReached: ReadonlySet<number> | null;
  looked: number | null;
}>();
const emit = defineEmits<{ board: [ship: string]; look: [place: number | null] }>();

const TURN_MS = 1300;
/** The ships sail first; the colonies change from this far into the turn. */
const GROW_FROM = 0.4;
const TURN_SHARE = 0.1;
const SETTLED_DEGREES = 0.15;
const TAP_PX = 6;
const MAX_ZOOM = 5;
const PLAY_ZOOM = 1.15;
const ZOOM_STEP = 1.25;
const KEY_TURN_PX = 60;
const BEAT_MS = 1800;
const MOST_FRAME_MS = 50;
const VISIBLE_DEPTH = 0.35;
const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [0, KEY_TURN_PX],
  ArrowDown: [0, -KEY_TURN_PX],
  ArrowLeft: [KEY_TURN_PX, 0],
  ArrowRight: [-KEY_TURN_PX, 0],
};
const ZOOMS: Record<string, number> = { '+': ZOOM_STEP, '=': ZOOM_STEP, '-': 1 / ZOOM_STEP };

const root = ref<HTMLElement>();
const landCanvas = ref<HTMLCanvasElement>();
const lifeCanvas = ref<HTMLCanvasElement>();

const view = { lng: 0, lat: 15, radius: 100, middle: [0, 0] } as GlobeView;
const size = { width: 0, height: 0 };
let zoom = 1;
/** What the globe is turning to face, until it gets there or is dragged. */
let target: { lng: number; lat: number } | null = null;
let colours: BoardColours;
let isLandStale = true;
let isLifeStale = true;
let frame = 0;
let lastTime = 0;
/** How far the last turn has been played out, 0 to 1. */
let played = 1;

const isOver = computed(() => Boolean(props.game?.ending));
const portOf = (id: string) => props.table.world.ports.find((port) => port.id === id)!;
const homePlace = computed(() => portOf(props.game?.start ?? props.startPort).place);

const offered = computed((): Voyage[] =>
  props.ships.map((ship) => ({
    path: shipPath(props.table.world, ship.from, ship.to),
    ...{ isBoarded: props.aboard.includes(ship.id), progress: 0 },
  })),
);
const sailing = computed((): Voyage[] =>
  (props.game?.landings ?? []).map(({ from, to }) => ({
    path: shipPath(props.table.world, portOf(from), portOf(to)),
    ...{ isBoarded: true, progress: 0 },
  })),
);

/** How full each place is drawn. */
function population(): (index: number) => number {
  const { game, before, table, layer } = props;
  if (!game) return (index) => (index === homePlace.value ? 1 : 0);
  if (isOver.value && played >= 1) {
    if (layer === 'real') return recordedBy(table, props.replayTurn ?? LAST_TURN);
    return reachedBy(game, props.replayTurn ?? game.turn);
  }
  const share = before ? Math.max(0, (played - GROW_FROM) / (1 - GROW_FROM)) : 1;
  return (index) => {
    const last = before?.population[index] ?? 0;
    return last + (game.population[index]! - last) * share;
  };
}

/** Places outlined over the colonies. */
function outlined(): Iterable<number> {
  if (isOver.value && props.layer === 'both') {
    const isReal = recordedBy(props.table, props.replayTurn ?? LAST_TURN);
    return [...props.table.world.places.keys()].filter((index) => isReal(index) > 0);
  }
  return props.rivalReached && (!props.game || isOver.value) ? props.rivalReached : [];
}

function drawLife(time: number): void {
  const context = lifeCanvas.value!.getContext('2d')!;
  const { table, game } = props;
  context.clearRect(0, 0, size.width, size.height);
  drawColonies(context, view, table, population(), colours);
  outlinePlaces(context, view, table, outlined(), { colour: colours.text, width: 1.5 });
  if (props.looked !== null) outlinePlaces(context, view, table, [props.looked], { colour: colours.accent, width: 3 });
  if (!game || (isOver.value && played >= 1)) return;
  const progress = Math.min(1, played / GROW_FROM);
  const voyages = played < 1 ? sailing.value.map((voyage) => ({ ...voyage, progress })) : offered.value;
  drawVoyages(context, view, voyages, colours);
  const beat = prefersReducedMotion() ? 0.5 : (time % BEAT_MS) / BEAT_MS;
  drawHunters(context, view, table, game.hunters, { colours, beat });
}

function redraw(): void {
  isLandStale = true;
  isLifeStale = true;
}

function face(place: number): void {
  const { lng, lat } = grid()[props.table.world.places[place]!.cell]!;
  target = { lng, lat: Math.max(-50, Math.min(50, lat)) };
}

/** Turns to a place unless it can be seen already. */
function faceIfHidden(place: number): void {
  const { centre } = grid()[props.table.world.places[place]!.cell]!;
  if (projector(view)(centre).depth < VISIBLE_DEPTH) face(place);
}

/** Fits both canvases to their box, at the screen's own sharpness. */
function resize(): void {
  const { width, height } = root.value!.getBoundingClientRect();
  Object.assign(size, { width, height });
  const ratio = Math.min(2, window.devicePixelRatio);
  for (const canvas of [landCanvas.value!, lifeCanvas.value!]) {
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.getContext('2d')!.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  view.middle = [width / 2, height / 2];
  setZoom(zoom);
}

function setZoom(next: number): void {
  zoom = Math.max(1, Math.min(MAX_ZOOM, next));
  view.radius = Math.max(10, Math.min(size.width, size.height) / 2 - 10) * zoom;
  redraw();
}

function turnTowardsTarget(): void {
  if (!target) return;
  const next = turnedTowards(view, target, prefersReducedMotion() ? 1 : TURN_SHARE);
  const isThere = Math.hypot(next.lng - view.lng, next.lat - view.lat) < SETTLED_DEGREES;
  Object.assign(view, next);
  redraw();
  if (isThere) target = null;
}

function tick(time: number): void {
  frame = requestAnimationFrame(tick);
  const milliseconds = Math.min(MOST_FRAME_MS, time - lastTime);
  lastTime = time;
  turnTowardsTarget();
  if (played < 1) {
    played = Math.min(1, played + milliseconds / TURN_MS);
    isLifeStale = true;
  }
  if (isLandStale) {
    const context = landCanvas.value!.getContext('2d')!;
    context.clearRect(0, 0, size.width, size.height);
    drawGlobe(context, view, props.table, colours);
    isLandStale = false;
  }
  const isBeating = Boolean(props.game?.hunters.length) && !isOver.value && !prefersReducedMotion();
  if (!isLifeStale && !isBeating) return;
  isLifeStale = false;
  drawLife(time);
}

function recolour(): void {
  colours = readColours(getComputedStyle(document.documentElement));
  redraw();
}

function drag(across: number, down: number): void {
  target = null;
  Object.assign(view, dragged(view, across, down));
  redraw();
}

/** Where each finger or the mouse is, while down. */
const pointers = new Map<number, { left: number; top: number }>();
let travelled = 0;

function onDown(event: PointerEvent): void {
  lifeCanvas.value!.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { left: event.clientX, top: event.clientY });
  if (pointers.size === 1) travelled = 0;
}

const pinch = () => {
  const [first, second] = [...pointers.values()] as [{ left: number; top: number }, { left: number; top: number }];
  return Math.hypot(first.left - second.left, first.top - second.top);
};

function onMove(event: PointerEvent): void {
  const last = pointers.get(event.pointerId);
  if (!last) return;
  const widthBefore = pointers.size === 2 ? pinch() : 0;
  pointers.set(event.pointerId, { left: event.clientX, top: event.clientY });
  const [across, down] = [event.clientX - last.left, event.clientY - last.top];
  travelled += Math.hypot(across, down);
  if (pointers.size === 2) setZoom((zoom * pinch()) / Math.max(1, widthBefore));
  else if (travelled >= TAP_PX) drag(across, down);
}

function onUp(event: PointerEvent): void {
  const isTap = pointers.size === 1 && travelled < TAP_PX && event.type === 'pointerup';
  pointers.delete(event.pointerId);
  if (!isTap) return;
  const box = lifeCanvas.value!.getBoundingClientRect();
  const point = pointUnder(view, event.clientX - box.left, event.clientY - box.top);
  if (point) pick(cellAt(point).index);
}

/** Boards the ship bound for a cell or one beside it, or else looks at the land there. */
function pick(cell: number): void {
  const { places } = props.table.world;
  const near = [cell, ...grid()[cell]!.neighbours];
  const ship = near.flatMap((next) => props.ships.find(({ to }) => places[to.place]!.cell === next) ?? [])[0];
  if (ship) return emit('board', ship.id);
  const place = places.findIndex((candidate) => candidate.cell === cell);
  emit('look', place < 0 || place === props.looked ? null : place);
}

const onWheel = (event: WheelEvent) => setZoom(zoom * Math.exp(-event.deltaY / 500));

function onKey(event: KeyboardEvent): void {
  const [arrow, factor] = [ARROWS[event.key], ZOOMS[event.key]];
  if (arrow) drag(...arrow);
  else if (factor) setZoom(zoom * factor);
  else return;
  event.preventDefault();
}

/** Shows a game from where it stands: a new one, or one picked up again. */
function showGame(): void {
  played = 1;
  setZoom(props.game ? PLAY_ZOOM : 1);
  face(homePlace.value);
}

watch([() => props.table, () => props.startPort, () => props.game === null], showGame);
watch(
  () => props.game?.turn,
  () => {
    if (!props.game || !props.before) return;
    played = prefersReducedMotion() ? 1 : 0;
    const landed = props.game.landings.find(({ outcome }) => outcome === 'landed');
    if (landed) faceIfHidden(portOf(landed.to).place);
  },
);
watch(
  () => props.aboard,
  (aboard, last) => {
    const boarded = props.ships.find(({ id }) => id === aboard.at(-1));
    if (boarded && aboard.length >= last.length) faceIfHidden(boarded.to.place);
  },
);
watch([() => props.game, offered, () => props.looked, () => props.layer, () => props.replayTurn], () => {
  isLifeStale = true;
});

let resizeObserver: ResizeObserver | undefined;

onMounted(() => {
  recolour();
  resize();
  showGame();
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
</script>

<template>
  <div ref="root" class="relative min-h-0 min-w-0 overflow-clip">
    <canvas ref="landCanvas" class="absolute inset-0 size-full" aria-hidden="true" />
    <canvas
      ref="lifeCanvas"
      class="absolute inset-0 size-full cursor-grab touch-none active:cursor-grabbing"
      role="application"
      tabindex="0"
      aria-label="Globe. Arrow keys turn it, plus and minus zoom. Ships and countries are listed beside it."
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @wheel.prevent="onWheel"
      @keydown="onKey"
    />
  </div>
</template>
