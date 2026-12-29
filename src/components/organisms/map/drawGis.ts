/** Draws GIS mode's layers on the page's map while the mode is on, as its stores ask, and tells them what is in view. */
import type { Map as MlMap } from 'maplibre-gl';
import { easeClear } from '~/lib/map/camera';
import { coveredEdges } from '~/lib/map/chrome';
import type { GisLayers } from '~/lib/map/gisLayers';
import { readMapColors } from '~/lib/map/mapColors';
import { viewBounds } from '~/lib/map/screen';
import { showNames, townsOn } from '~/lib/map/towns';
import { hexAt, type GridHex } from '~/lib/richness/hexGrid';
import type { LngLat } from '~/lib/gbif/params';
import { currentTheme, readThemeStyle } from '~/lib/theme';
import { $dotsDrawMap } from '~/stores/dots';
import { $drawn, $pickedHexes } from '~/stores/drawn';
import {
  $areTownsShown,
  $gisAttempt,
  $gisCentre,
  $gisMapStatus,
  $gisMode,
  $gisSheet,
  $gisView,
  $hoveredHex,
  $isCoastShown,
  $isLayersPanelOpen,
  $isTableOpen,
  $layers,
  $shownLevel,
  $towns,
} from '~/stores/gis';
import { $countedHexes, $drawnLevel, $selection, placesAt } from '~/stores/gis-selection';
import { $hdrStyle } from '~/stores/hdr';
import { $ramp } from '~/stores/ramp';

type LayersModule = typeof import('~/lib/map/gisLayers');
type LevelModule = typeof import('~/lib/map/richnessHexes');

/** GIS mode's layers on the page's map. */
export interface GisDrawing {
  /** The hexagon at a place, drawn or not; none past the grid's ends or before the map is ready. */
  hexAt: (place: LngLat) => GridHex | undefined;
  stop: () => void;
}

const EQUATOR_KM = 40_075;
/** MapLibre's world at zoom 0, in px. */
const WORLD_PX = 512;
const HALF_TURN = 180;

const colours = () => ({
  ...readMapColors(),
  bare: readThemeStyle(currentTheme(), (style) => style.getPropertyValue('--text-subtle').trim() || '#93a79b'),
});

/** Whether the basemap's names show: this mode and the dots' HDR mode can each hide them. */
const areNamesShown = () => $hdrStyle.get().hasNames && (!$gisMode.get() || $areTownsShown.get());

/** Tells the panels what part of the map is clear of them, and where its middle is. */
function publishView(map: MlMap, { levelOf }: LevelModule) {
  const covered = coveredEdges(map);
  const [west, south, east, north] = viewBounds(map, covered);
  $gisView.set({ box: { west, south, east, north }, level: levelOf(map, 'auto') });
  const { clientWidth, clientHeight } = map.getCanvas();
  const middle = map
    .unproject([(covered.left + clientWidth - covered.right) / 2, (covered.top + clientHeight - covered.bottom) / 2])
    .wrap();
  const kmAcross = EQUATOR_KM * Math.cos((middle.lat * Math.PI) / HALF_TURN);
  $gisCentre.set({ place: [middle.lng, middle.lat], kmPerPixel: kmAcross / (WORLD_PX * 2 ** map.getZoom()) });
}

/** The hexagons outlined: the ones picked, or the one rated for an area too small to hold any. */
function outlinedHexes(): readonly GridHex[] {
  const counted = $countedHexes.get();
  return counted?.isAround ? counted.hexes : $pickedHexes.get();
}

/** Moves the map so a place stays in the middle of the part clear of the panels, once they have changed. */
function keepInMiddle(map: MlMap, place: LngLat) {
  const { left, right, top, bottom } = coveredEdges(map);
  easeClear(map, place, [(left - right) / 2, (top - bottom) / 2]);
}

function createLayers(map: MlMap, { createGisLayers }: LayersModule): GisLayers {
  return createGisLayers(map, {
    layers: () => $layers.get(),
    level: () => $drawnLevel.get(),
    lit: (level) => placesAt($selection.get(), level),
    picked: outlinedHexes,
    hovered: () => $hoveredHex.get(),
    isCoastShown: () => $isCoastShown.get(),
    isUnderDots: () => $dotsDrawMap.get(),
    colours,
    onStatus: (status) => $gisMapStatus.set(status),
  });
}

/** Opens and closes the layers on a map. Their code loads the first time. */
function createHolder(map: MlMap) {
  let modules: [LayersModule, LevelModule] | undefined;
  let layers: GisLayers | undefined;

  function refresh() {
    if (!layers || !modules) return;
    publishView(map, modules[1]);
    $shownLevel.set(layers.level());
    void layers.refresh();
  }

  async function open() {
    $gisMapStatus.set('loading');
    // A failed download reads as any other failure here: the layers panel offers to try again.
    modules ??= await Promise.all([import('~/lib/map/gisLayers'), import('~/lib/map/richnessHexes')]).catch(
      () => undefined,
    );
    if (layers || !$gisMode.get()) return;
    if (!modules) {
      $gisMapStatus.set('failed');
      return;
    }
    layers = createLayers(map, modules[0]);
    refresh();
  }

  function close() {
    layers?.stop();
    layers = undefined;
  }

  return { current: () => layers, refresh, open, close };
}

/** Follows the mode's stores, drawing what each changes. Returns what stops it. */
function followStores(map: MlMap, { current, refresh, open, close }: ReturnType<typeof createHolder>): () => void {
  const names = () => map.isStyleLoaded() && showNames(map, areNamesShown());
  // A panel that has just opened or closed is measured once it has been drawn.
  const measure = () => requestAnimationFrame(refresh);
  function recentre() {
    const place = $gisCentre.get()?.place;
    if ($gisMode.get() && place) requestAnimationFrame(() => keepInMiddle(map, place));
  }

  function reselect() {
    refresh();
    current()?.dim();
    current()?.outline();
  }

  const stops = [
    $gisMode.subscribe((isOn) => (isOn ? void open() : close())),
    // MapLibre's zoom to a box takes every shift-click, which here picks another hexagon.
    $gisMode.subscribe((isOn) => (isOn ? map.boxZoom.disable() : map.boxZoom.enable())),
    $gisMode.listen(names),
    $areTownsShown.listen(names),
    $isCoastShown.listen(() => current()?.coast()),
    $gisAttempt.listen(() => (current() ? refresh() : void open())),
    ...[$ramp, $dotsDrawMap].map((store) => store.listen(() => current()?.recolour())),
    $hoveredHex.listen(() => current()?.outline()),
    ...[$layers, $drawnLevel].map((store) => store.listen(refresh)),
    ...[$selection, $drawn].map((store) => store.listen(reselect)),
    $isTableOpen.listen(recentre),
    ...[$isTableOpen, $isLayersPanelOpen, $gisSheet].map((store) => store.listen(measure)),
  ];
  return () => stops.forEach((unlisten) => unlisten());
}

/** Draws the mode, following its stores and the map, until stopped. */
export function drawGis(map: MlMap): GisDrawing {
  const holder = createHolder(map);
  const { current, refresh, close } = holder;
  const findTowns = () => $gisMode.get() && $towns.set(townsOn(map));

  function restyle() {
    current()?.redraw();
    showNames(map, areNamesShown());
  }

  const unfollow = followStores(map, holder);
  const events = { moveend: refresh, idle: findTowns, 'style.load': restyle } as const;
  Object.entries(events).forEach(([event, listener]) => map.on(event as keyof typeof events, listener));

  return {
    hexAt(place) {
      const level = current()?.level();
      return level && hexAt(place, level);
    },
    stop() {
      unfollow();
      Object.entries(events).forEach(([event, listener]) => map.off(event as keyof typeof events, listener));
      close();
    },
  };
}
