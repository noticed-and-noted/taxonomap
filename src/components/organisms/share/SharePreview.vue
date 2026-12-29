<script setup lang="ts">
/**
 * The share card's preview: a flat map to drag and zoom, framed as the image will be, with the image's own caption
 * over it. It copies the page's map and loads its own data as it moves, so the page's map never changes. A GIF's
 * timeline plays in it, a step at a time once each has drawn.
 */
import type { GeoJSONSource, LngLat, Map as MlMap, MapMouseEvent } from 'maplibre-gl';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { usePlayback } from '~/composables/usePlayback';
import { boundsTiles, SPREAD_GRID_LEVEL } from '~/lib/analyse/spread';
import { PLAYBACK_SPEEDS, wrapStep } from '~/lib/analyse/timeline';
import type { BasemapId, Theme } from '~/lib/basemaps';
import { createFrameLayers, type FrameLayers } from '~/lib/map/frameLayers';
import { readMapColors } from '~/lib/map/mapColors';
import { circleRing } from '~/lib/gbif/params';
import { ringCentre } from '~/lib/map/occGrid';
import { boundsOf } from '~/lib/map/recordFit';
import { viewBounds } from '~/lib/map/screen';
import {
  centreKeeping,
  previewMapOptions,
  type ScreenRange,
  recordCentre,
  withOverlayOf,
  withPlaceNames,
} from '~/lib/map/sharePreview';
import { buildStyle, EMPTY, geometryOf, selectedGeoJson } from '~/lib/map/style';
import {
  coveredByCaption,
  drawCaption,
  shownBesideSpecies,
  type ImageSize,
  type ShareCaption,
  type ShareTheme,
  type ShareUiScale,
  type TitleCardBox,
} from '~/lib/share/compose';
import { draggedFocus, type Box } from '~/lib/share/speciesPanel';
import type { PhotoFocus } from '~/lib/share/topSpecies';
import {
  $hexGeometry,
  $mapMode,
  $recordPlace,
  $shareSource,
  type HexGeometry,
  type ShareSource,
} from '~/stores/map-messages';
import { currentTheme } from '~/lib/theme';
import { $analyseView } from '~/stores/analyse';
import { $dotMapLook, $dotsDrawMap } from '~/stores/dots';
import { $basemap, $selectedHex } from '~/stores/explorer';
import { $nearAt, $nearRadius } from '~/stores/near';
import { prefersReducedMotion } from '~/stores/reading';
import { $shareRecord, $shareSpeed, currentShareFrame, shareTimeline, stepCaption } from '~/stores/share';
import { $shareBars } from '~/stores/share-bars';
import { $spreadCells, $spreadTilesLoading } from '~/stores/spread';
import { showSpreadTiles } from '~/stores/spread-tiles';

const props = defineProps<{
  /** The image's proportions, at about the size of a standard image. */
  frame: ImageSize;
  basemap: BasemapId;
  themeName: Theme;
  /** Whether the basemap's place names show. */
  showsPlaceNames: boolean;
  uiScale: ShareUiScale;
  caption: ShareCaption | null;
  theme: ShareTheme | null;
  /** The image has the species panel. */
  hasSpecies: boolean;
  /** A hex can be picked for the image's species panel. */
  picksHex: boolean;
  /** Whether a GIF's timeline plays. */
  playing: boolean;
  /** How much of a GIF is made, from 0 to 1; null shows no bar. */
  progress: number | null;
}>();
/** The title as the viewer has it, edited in place on the preview; blank shows the map's own. */
const title = defineModel<string>('title', { required: true });
/** The hex outlined, whose species the panel lists; null for the whole view's. */
const hex = defineModel<HexGeometry | null>('hex', { required: true });
/** The GIF's step showing, counted on (or back) from its first and looping round. */
const stepIndex = defineModel<number>('stepIndex', { required: true });
/** Where the record's photo is cropped, dragged on the photo itself. */
const photoFocus = defineModel<PhotoFocus>('photoFocus', { required: true });
/**
 * `framed` fires once the preview has loaded and after each move, with the map whose framing the image follows and
 * its hexes' grid level; `restyled` once it has another basemap or theme, or shows or hides its place names.
 */
const emit = defineEmits<{ framed: [map: MlMap, gridLevel: number]; restyled: [] }>();

/** The preview's height at most, as a share of the window's, so a portrait image still fits. */
const MAX_HEIGHT_DVH = 55;
/** How long the map takes to centre the hex picked, or Near me's area. */
const CENTRE_MS = 400;
/** The space round Near me's area, in hundredths of the preview's width. */
const AREA_PADDING = 1.5;

const mapBox = ref<HTMLElement>();
const captionCanvas = ref<HTMLCanvasElement>();
const size = computed(() => props.frame);
/** The whole image's shape, held by the preview at the most width the window's height allows. */
const frameStyle = computed(() => ({
  aspectRatio: `${size.value.width} / ${size.value.height}`,
  width: `min(100%, calc(${MAX_HEIGHT_DVH}dvh * ${size.value.width} / ${size.value.height}))`,
}));

/** The record whose own Share opened the card, which the map is held on: it zooms there but doesn't move. */
const recordAt = $shareRecord.get() !== null ? recordCentre($recordPlace.get()) : null;
/** Near me's pin, whose area the map is held on; null in the other modes, and when a record is shared. */
const pin = $mapMode.get() === 'pin' && $shareRecord.get() === null ? $nearAt.get() : null;
/** A hex is picked: the map is held on it. */
const isHeld = computed(() => props.picksHex && hex.value !== null);

const MAP_LABEL =
  'Image preview map. Drag or use the arrow keys to move it, and scroll, pinch or use plus and minus to zoom.';
const mapLabel = computed(() => {
  if (pin) return `${MAP_LABEL} Your area stays in view.`;
  if (recordAt) return `${MAP_LABEL} The record stays in view.`;
  if (isHeld.value) return `${MAP_LABEL} The selected hexagon stays in view. Press Enter to go back to the whole view.`;
  return props.picksHex
    ? `${MAP_LABEL} Click a hexagon, or press Enter for the one in the middle, to select it.`
    : MAP_LABEL;
});

/** Where the caption's title was last drawn; its field lies over it. */
const titleCard = ref<TitleCardBox | null>(null);
/** The field's place, in hundredths of the preview's width (`cqw`), as the caption's is. */
const titleStyle = computed(() => {
  if (!titleCard.value) return undefined;
  const { top, left, right, width, height, pad, textSize } = titleCard.value;
  return {
    '--title-top': `${top}cqw`,
    '--title-right': `${right}cqw`,
    '--title-left': `${left}cqw`,
    '--title-width': `${width}cqw`,
    '--title-height': `${height}cqw`,
    '--title-pad': `${pad}cqw`,
    '--title-size': `${textSize}cqw`,
  };
});

/** Where the record's photo was last drawn, in hundredths of the preview's width; its handle lies over it. */
const recordPhoto = ref<Box | null>(null);
const photoStyle = computed(() => {
  if (!recordPhoto.value) return undefined;
  const { left, top, width, height } = recordPhoto.value;
  return { left: `${left}cqw`, top: `${top}cqw`, width: `${width}cqw`, height: `${height}cqw` };
});

/** How far an arrow key moves the photo, in hundredths of the preview's width. */
const PHOTO_KEY_STEP = 2;

/** Moves the photo's crop by a drag from where it started, in hundredths of the preview's width. */
function movePhoto(start: PhotoFocus, across: number, down: number) {
  const photo = props.caption?.record?.photo?.element;
  if (!photo || !recordPhoto.value) return;
  photoFocus.value = draggedFocus(start, photo, recordPhoto.value, { across, down });
}

/** Drags the photo's crop with the pointer, held on the photo until it lets go. */
function dragPhoto(down: PointerEvent) {
  const handle = down.currentTarget as HTMLElement;
  const start = photoFocus.value;
  // The preview's width in px, as the photo's box is in hundredths of it.
  const toShare = 100 / handle.parentElement!.clientWidth;
  const follow = (move: PointerEvent) =>
    movePhoto(start, (move.clientX - down.clientX) * toShare, (move.clientY - down.clientY) * toShare);
  handle.setPointerCapture(down.pointerId);
  handle.addEventListener('pointermove', follow);
  handle.addEventListener('lostpointercapture', () => handle.removeEventListener('pointermove', follow), {
    once: true,
  });
}

/** The arrow keys' moves, across and down. */
const ARROW_MOVES: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Moves the photo's crop a step with an arrow key, as a drag would. */
function nudgePhoto(event: KeyboardEvent) {
  const move = ARROW_MOVES[event.key];
  if (!move) return;
  event.preventDefault();
  movePhoto(photoFocus.value, move[0] * PHOTO_KEY_STEP, move[1] * PHOTO_KEY_STEP);
}

/** Ends editing the title. */
const finishTitle = (event: Event) => (event.target as HTMLInputElement).blur();

/** Dots has the plain map under it, whichever basemap is picked. */
const pageBasemap = () => ($dotsDrawMap.get() ? 'plain' : $basemap.get());

let preview: MlMap | null = null;
let frameLayers: FrameLayers | null = null;
let isLoaded = false;

/** The month or year showing, and the timeline bars with it picked out. */
const stepWords = ref<Pick<ShareCaption, 'stepLabel' | 'stepValue' | 'timeline'>>();

/** The GIF's timeline and the step showing; null for a still. */
function stepShowing() {
  const timeline = shareTimeline();
  if (!timeline) return null;
  return { timeline, step: timeline.steps[wrapStep(0, stepIndex.value, 0, timeline.steps.length - 1)]! };
}

/** Shows the GIF's step, or a still's one frame. */
function showStep() {
  const showing = stepShowing();
  if (!showing) {
    frameLayers?.show(currentShareFrame(props.themeName));
    return;
  }
  frameLayers?.show(showing.timeline.frameAt(showing.step));
  stepWords.value = stepCaption(showing.timeline, showing.step);
}

/** Captions the step showing again, with its bars counted for the new framing. */
function recaption() {
  const showing = stepShowing();
  if (showing) stepWords.value = stepCaption(showing.timeline, showing.step);
}

watch(stepIndex, showStep);
const stopBars = $shareBars.listen(recaption);
// Spread's cells arrive tile by tile as the preview moves to places the page's map hasn't shown.
const stopCells = $spreadCells.listen(showStep);

/** Loads Spread's cells where the preview is framed; nothing outside Spread. */
function showFramedTiles(map: MlMap) {
  showSpreadTiles(boundsTiles(viewBounds(map), SPREAD_GRID_LEVEL)).catch(() => {
    // Swallowed: the image waits on the same load and says it failed, with Try again.
  });
}

/** The step showing has drawn. */
const hasDrawnStep = () =>
  isLoaded &&
  !frameLayers!.isLoading() &&
  ($analyseView.get() === 'migration' || ($spreadCells.get() !== null && !$spreadTilesLoading.get()));

const player = usePlayback(
  () => stepIndex.value++,
  hasDrawnStep,
  () => PLAYBACK_SPEEDS[$shareSpeed.get()].intervalMs,
);
watch(
  () => props.playing,
  (shouldPlay) => {
    if (shouldPlay !== player.isPlaying.value) player.toggle();
  },
  { immediate: true },
);

/** Draws the image's caption over the map, at the image's own pixels. */
function drawCaptionStrip() {
  const context = captionCanvas.value?.getContext('2d');
  if (!context || !props.caption || !props.theme) return;
  // The last caption would show beside a shorter one.
  context.clearRect(0, 0, size.value.width, size.value.height);
  const drawn = drawCaption(context, { ...props.caption, ...stepWords.value }, props.theme, size.value);
  titleCard.value = drawn.title;
  recordPhoto.value = drawn.recordPhoto;
}

/** The hex drawn at a place on the preview, if one can be picked. */
function hexAt({ lng, lat }: LngLat): HexGeometry | null {
  const cell = props.picksHex && frameLayers?.cellAt([lng, lat]);
  return cell ? geometryOf(cell) : null;
}

/** Replaces the data of one of the preview's sources, once its style has it. */
function setData(source: string, data: GeoJSON.GeoJSON) {
  (preview?.getSource(source) as GeoJSONSource | undefined)?.setData(data);
}

/** The hex under the pointer, outlined. */
let hovered: HexGeometry | null = null;

/** Outlines the hex under the pointer, or none; a move within one hex sends nothing. */
function hover(geometry: HexGeometry | null) {
  if (geometry?.wkt === hovered?.wkt) return;
  hovered = geometry;
  setData('hover', geometry ? selectedGeoJson(geometry) : EMPTY);
  preview!.getCanvas().style.cursor = geometry ? 'pointer' : '';
}

/** Picks the hex at a place; the one already picked, or none, goes back to the whole view. */
function pickHex(place: LngLat) {
  if (!props.picksHex) return;
  const picked = hexAt(place);
  pickedLevel = frameLayers!.gridLevel();
  hex.value = picked?.wkt === hex.value?.wkt ? null : picked;
}

/** Whether a point on the preview is on the species panel, which hides the hexes under it. */
function isOnPanel(point: MapMouseEvent['point'], box: HTMLElement): boolean {
  const { across, down } = shownBesideSpecies(size.value, props.uiScale, props.caption ?? {});
  return point.x > box.clientWidth * across || point.y > box.clientHeight * down;
}

/** How far the middle of the map clear of the species panel is from the map's own, in px. */
function clearMiddle(box: HTMLElement): [number, number] {
  const { across, down } = shownBesideSpecies(size.value, props.uiScale, props.caption ?? {});
  return [(box.clientWidth * (across - 1)) / 2, (box.clientHeight * (down - 1)) / 2];
}

/** The room Near me's area keeps clear of what floats over the map, in px from each edge. */
function areaPadding(box: HTMLElement) {
  const { top, right, bottom, left } = coveredByCaption(
    size.value,
    props.uiScale,
    props.hasSpecies,
    props.caption?.isLoneSpecies,
  );
  const toPx = (covered: number) => ((covered + AREA_PADDING) * box.clientWidth) / 100;
  return { top: toPx(top), right: toPx(right), bottom: toPx(bottom), left: toPx(left) };
}

/** Fits Near me's area in the middle of the map clear of what floats over it. */
function centreArea(map: MlMap, box: HTMLElement, at: { lat: number; lng: number }, duration: number) {
  const padding = areaPadding(box);
  const camera = map.cameraForBounds(boundsOf(circleRing(at.lat, at.lng, $nearRadius.get())), { padding });
  if (camera) map.easeTo({ ...camera, duration });
}

/** How far inside the space clear of the panel a held place stays, in px, so its dot or outline still shows. */
const HELD_MARGIN_PX = 24;

/** The space clear of the species panel, less a margin, in px from the map's middle. */
function clearRange(box: HTMLElement): ScreenRange {
  const { across, down } = shownBesideSpecies(size.value, props.uiScale, props.caption ?? {});
  const [width, height] = [box.clientWidth, box.clientHeight];
  return {
    left: HELD_MARGIN_PX - width / 2,
    right: width * across - HELD_MARGIN_PX - width / 2,
    top: HELD_MARGIN_PX - height / 2,
    bottom: height * down - HELD_MARGIN_PX - height / 2,
  };
}

/** The space Near me's area is fitted in, clear of what floats over the map, in px from the map's middle. */
function areaRange(box: HTMLElement): ScreenRange {
  const padding = areaPadding(box);
  const [left, top] = [Math.max(padding.left, HELD_MARGIN_PX), Math.max(padding.top, HELD_MARGIN_PX)];
  const [right, bottom] = [Math.max(padding.right, HELD_MARGIN_PX), Math.max(padding.bottom, HELD_MARGIN_PX)];
  const [width, height] = [box.clientWidth, box.clientHeight];
  return { left: left - width / 2, right: width / 2 - right, top: top - height / 2, bottom: height / 2 - bottom };
}

/**
 * What the map is held on, so it moves and zooms freely but keeps it in view: the record, the middle of Near me's area
 * or the hex picked, each in the space clear of what floats over the map; null while nothing is held.
 */
function heldPlace(box: HTMLElement): { place: [number, number]; range: ScreenRange } | null {
  if (recordAt) return { place: recordAt, range: clearRange(box) };
  if (pin) return { place: [pin.lng, pin.lat], range: areaRange(box) };
  if (isHeld.value) return { place: ringCentre(hex.value!.ring), range: clearRange(box) };
  return null;
}

/** Moves Near me's area, or the hex picked, to the middle of the map clear of the panel. */
function centre(map: MlMap, box: HTMLElement, options: { duration: number; zoom?: number }) {
  if (pin) centreArea(map, box, pin, options.duration);
  else if (recordAt) map.easeTo({ center: recordAt, offset: clearMiddle(box), ...options });
  else if (isHeld.value) map.easeTo({ center: ringCentre(hex.value!.ring), offset: clearMiddle(box), ...options });
}

/** The grid level the preview's own hexes were at when one was last picked. */
let pickedLevel = 0;

/** Holds the hexes at the size of the one picked, and zooms to suit if it is the page's, whose size may be another. */
function holdLevel(layers: FrameLayers): { zoom?: number } {
  const isPageHex = hex.value === $hexGeometry.get();
  const level = isPageHex ? $selectedHex.get()?.[2] : pickedLevel;
  layers.hold(isHeld.value ? level : undefined);
  if (!isHeld.value || !isPageHex || level === undefined) return {};
  return { zoom: layers.zoomFor(level) };
}

/**
 * Centres the map on the record, Near me's area or the hex picked, or lets the hex go. A held hex doesn't zoom on a
 * double-click, as its clicks pick and unpick hexes.
 */
function hold(map: MlMap, box: HTMLElement, layers: FrameLayers, duration: number) {
  map.doubleClickZoom[isHeld.value ? 'disable' : 'enable']();
  centre(map, box, { duration, ...holdLevel(layers) });
}

/** Keeps the held place in view whatever moves or zooms the map: a move that would lose it stops at the edge. */
function keepHeld(map: MlMap, box: HTMLElement) {
  map.setTransformCameraUpdate((next) => {
    const held = heldPlace(box);
    if (!held) return {};
    const wanted: [number, number] = [next.center.lng, next.center.lat];
    [next.center.lng, next.center.lat] = centreKeeping(held.place, next.zoom, wanted, held.range);
    return { center: next.center };
  });
}

/** Lets the pointer outline a hex, and a click, or Enter for the one in the middle of the map, pick a hex. */
function listenForPicks(map: MlMap, box: HTMLElement) {
  map.on('click', ({ point, lngLat }) => {
    if (!isOnPanel(point, box)) pickHex(lngLat);
  });
  map.on('mousemove', ({ point, lngLat }) => {
    // Dragging: the outline stays hidden until the drag ends.
    if (!map.isMoving()) hover(isOnPanel(point, box) ? null : hexAt(lngLat));
  });
  map.on('mouseout', () => hover(null));
  map.on('movestart', () => hover(null));
  map.getCanvas().addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    // The map moves with a hex held, so the one in the middle may be another: Enter lets the held one go.
    if (isHeld.value) {
      hex.value = null;
      return;
    }
    const [left, top] = clearMiddle(box);
    pickHex(map.unproject([box.clientWidth / 2 + left, box.clientHeight / 2 + top]));
  });
}

/** Outlines the hex picked; the page's open record goes with the page's own hex, and is drawn alone when open. */
function outlineHex() {
  if (recordAt) return setData('selected', selectedGeoJson(null, $recordPlace.get()));
  const record = hex.value && hex.value === $hexGeometry.get() ? $recordPlace.get() : null;
  setData('selected', selectedGeoJson(hex.value, record));
}

/** Gives the preview the basemap and theme picked, its data and framing as they are. */
async function restyle(map: MlMap) {
  const { basemap, themeName } = props;
  const noData = { hexes: null, selected: EMPTY, near: EMPTY };
  const style = await buildStyle(basemap, themeName, readMapColors(themeName, $dotMapLook.get()), noData);
  // Another was picked, or the card closed, while the style loaded.
  if (isUnmounted || basemap !== props.basemap || themeName !== props.themeName) return;
  map.setStyle(withPlaceNames(withOverlayOf(map.getStyle(), style, themeName), props.showsPlaceNames));
  // The dots aren't among the data a new style keeps, and they have colours of their own in each theme.
  if ($dotsDrawMap.get()) showStep();
  emit('restyled');
}

/** Shows or hides the preview's place names as asked, leaving the rest of its style as it is. */
function applyPlaceNames(map: MlMap) {
  map.setStyle(withPlaceNames(map.getStyle(), props.showsPlaceNames));
}

/** Makes the preview map in its box, which must be showing: its size sets the framing. */
function startPreview({ MapClass, page }: ShareSource, box: HTMLElement) {
  const options = previewMapOptions(page, box, pin);
  // The page's own zoom keeps the hex selected there the same size.
  const map = new MapClass(isHeld.value ? { ...options, zoom: page.getZoom() } : options);
  const layers = createFrameLayers(map);
  preview = map;
  frameLayers = layers;
  map.touchZoomRotate.disableRotation();
  keepHeld(map, box);
  listenForPicks(map, box);
  hold(map, box, layers, 0);
  map.on('resize', () => centre(map, box, { duration: 0 }));
  const emitFramed = () => {
    showFramedTiles(map);
    emit('framed', map, layers.gridLevel());
  };
  map.once('load', () => {
    isLoaded = true;
    showStep();
    // The page's selection and hover came over with its style; only the hex picked here stays.
    outlineHex();
    setData('hover', EMPTY);
    if (!props.showsPlaceNames) applyPlaceNames(map);
    // Again now the hexes are in, which say the zoom for the page's hex.
    hold(map, box, layers, 0);
    emitFramed();
    // Picked while the page's own was loading.
    if (props.basemap !== pageBasemap() || props.themeName !== currentTheme()) void restyle(map);
  });
  // A new shape resizes the map, which ends as a move too.
  map.on('moveend', emitFramed);
}

let stopWaiting: (() => void) | undefined;
let isUnmounted = false;
onMounted(async () => {
  // The dialog opens as the card mounts, just after this: until then the box has no size.
  await nextTick();
  if (isUnmounted) return;
  // The page's map may still be loading its style: the preview starts once it is in.
  stopWaiting = $shareSource.subscribe((source) => {
    if (source && !preview && mapBox.value) startPreview(source, mapBox.value);
  });
});

/** Redraws the caption once the canvas has its size (a new one clears it). */
const redrawCaption = () => nextTick(drawCaptionStrip);
watch([() => props.caption, () => props.theme, stepWords], redrawCaption);
watch(hex, outlineHex);
watch([() => props.basemap, () => props.themeName], () => {
  // Still loading, the preview takes them once it has.
  if (preview && isLoaded) void restyle(preview);
});
watch(
  () => props.showsPlaceNames,
  () => {
    // Still loading, the preview takes them once it has.
    if (!preview || !isLoaded) return;
    applyPlaceNames(preview);
    emit('restyled');
  },
);
watch([hex, isHeld], () => {
  if (preview && frameLayers && mapBox.value)
    hold(preview, mapBox.value, frameLayers, prefersReducedMotion() ? 0 : CENTRE_MS);
});
// A record's details, once loaded, set how tall its panel is along the bottom.
watch(
  [
    () => props.uiScale,
    () => props.hasSpecies,
    () => props.caption?.isLoneSpecies,
    () => props.caption?.record?.details.length,
  ],
  () => {
    if (preview && mapBox.value) centre(preview, mapBox.value, { duration: prefersReducedMotion() ? 0 : CENTRE_MS });
  },
);
watch(
  () => `${props.frame.width}x${props.frame.height}`,
  async () => {
    await redrawCaption();
    preview?.resize();
  },
);

onBeforeUnmount(() => {
  isUnmounted = true;
  stopBars();
  stopCells();
  stopWaiting?.();
  frameLayers?.destroy();
  preview?.remove();
});
</script>

<template>
  <div
    class="preview relative mx-auto overflow-hidden rounded-md border border-border bg-surface-2"
    :data-theme="themeName"
    :style="frameStyle"
  >
    <div ref="mapBox" class="preview-map size-full" role="region" :aria-label="mapLabel" />
    <canvas
      ref="captionCanvas"
      class="pointer-events-none absolute inset-0 size-full"
      :width="size.width"
      :height="size.height"
      aria-hidden="true"
    />
    <!-- Escape ends the edit rather than closing the card, which would lose it. -->
    <input
      v-if="titleStyle"
      v-model="title"
      type="text"
      class="title-field"
      aria-label="Image title"
      :placeholder="caption?.title"
      :style="titleStyle"
      @keydown.enter="finishTitle"
      @keydown.esc.prevent.stop="finishTitle"
    />
    <button
      v-if="photoStyle"
      type="button"
      class="photo-handle"
      aria-label="Frame the photo. Drag it, or use the arrow keys, to move it in its frame."
      :style="photoStyle"
      @pointerdown.prevent="dragPhoto"
      @keydown="nudgePhoto"
    />
    <span v-if="progress !== null" class="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-border">
      <span class="block h-full bg-accent" :style="{ width: `${progress * 100}%` }" />
    </span>
  </div>
</template>

<style scoped>
.preview {
  container-type: inline-size;
}

/* See-through over the drawn title until it is being edited, so the preview stays the image as it will be. */
.title-field {
  position: absolute;
  top: var(--title-top);
  left: var(--title-left);
  width: var(--title-width);
  height: var(--title-height);
  border: 1px solid transparent;
  border-radius: 1.33cqw;
  background: transparent;
  color: transparent;
  cursor: text;
  padding: 0 var(--title-pad);
  /* At least 16 px, below which iOS zooms the page to a focused field. */
  font: 600 max(1rem, var(--title-size)) var(--font-serif);
}
.title-field::placeholder {
  color: transparent;
}
.title-field:hover {
  border-color: var(--text-muted);
}
.title-field:focus {
  width: calc(100% - var(--title-left) - var(--title-right));
  /* The drawn card's height, unless that is too short for the text, as on a phone. */
  min-height: 1.5rem;
  border-color: var(--border);
  background: var(--surface);
  color: var(--text);
}
.title-field:focus::placeholder {
  color: var(--text-subtle);
}
/* Over the drawn photo, which it drags in its frame; the map under it stays put. */
.photo-handle {
  position: absolute;
  border-radius: 0.8cqw;
  cursor: grab;
  touch-action: none;
}
.photo-handle:active {
  cursor: grabbing;
}
.photo-handle:hover {
  outline: 1px solid var(--text-muted);
}
.photo-handle:focus-visible {
  outline: 2px solid var(--focus);
}

/* A full touch target to tap, dropped once editing. */
@media (pointer: coarse) {
  .title-field:not(:focus) {
    min-height: 2.75rem;
    min-width: 2.75rem;
  }
}

.preview-map :deep(canvas:focus-visible) {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}
</style>
