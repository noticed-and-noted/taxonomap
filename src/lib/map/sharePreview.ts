/**
 * The share card's preview: a flat copy of the page's map that the viewer drags and zooms to frame the image. It
 * starts framed as the page shows it (or on Near me's pin) and loads its own data as it moves (lib/map/frameLayers.ts),
 * so the page's map never changes.
 */
import type {
  LayerSpecification,
  Map as MlMap,
  MapOptions,
  StyleSpecification,
  VisibilitySpecification,
} from 'maplibre-gl';
import type { Theme } from '~/lib/basemaps';
import { HEX_MAP_OPTIONS } from './hexSource';
import { boundsOf } from './recordFit';
import type { RecordPlace } from './recordPlace';
import { HEX_SLOTS, OVERLAY_SOURCES, SPREAD_LAYER, spreadFillColor } from './style';

/** The page's map, which the preview copies. */
export type PageMap = Pick<MlMap, 'getStyle' | 'getCenter' | 'getZoom' | 'getContainer'>;

const isOverlay = (layer: LayerSpecification) => 'source' in layer && OVERLAY_SOURCES.includes(String(layer.source));

/** One of our layers as the preview draws it, in a theme's colours; the hexes' ramp is the same in both. */
function inTheme(shown: LayerSpecification, themed: LayerSpecification, theme: Theme): LayerSpecification {
  if (HEX_SLOTS.some(({ layer }) => layer === shown.id)) return shown;
  const paint = shown.id === SPREAD_LAYER ? { ...shown.paint, 'fill-color': spreadFillColor(theme) } : themed.paint;
  return { ...shown, paint } as LayerSpecification;
}

/**
 * Another basemap's or theme's style made flat, keeping the preview's own data and how it is drawn.
 * @param shown The preview's style now.
 * @param basemapStyle A style built for the basemap and theme (`buildStyle`), its data empty.
 */
export function withOverlayOf(
  shown: StyleSpecification,
  basemapStyle: StyleSpecification,
  theme: Theme,
): StyleSpecification {
  const shownLayers = new Map(shown.layers.filter(isOverlay).map((layer) => [layer.id, layer]));
  const shownSources = Object.entries(shown.sources).filter(([id]) => OVERLAY_SOURCES.includes(id));
  return {
    ...basemapStyle,
    projection: { type: 'mercator' },
    sources: { ...basemapStyle.sources, ...Object.fromEntries(shownSources) },
    layers: basemapStyle.layers.map((layer) => {
      const shownLayer = shownLayers.get(layer.id);
      return shownLayer ? inTheme(shownLayer, layer, theme) : layer;
    }),
  };
}

/**
 * A style with the basemap's place names shown or hidden. Every label is the basemap's (our own layers draw no text),
 * and the image copies the preview's style, so hiding them here leaves them off the image too.
 */
export function withPlaceNames(style: StyleSpecification, isShown: boolean): StyleSpecification {
  const visibility: VisibilitySpecification = isShown ? 'visible' : 'none';
  const layers = style.layers.map((layer) =>
    layer.type === 'symbol' ? { ...layer, layout: { ...layer.layout, visibility } } : layer,
  );
  return { ...style, layers };
}

/**
 * The preview map's options: the page map's style made flat, centred as the page (or on the focus) and zoomed to cover
 * what the page shows across its narrower side, as a crop of it would; it pans and zooms, but never tilts or turns.
 * @param container The preview's element, already at its size.
 * @param focus A place to centre on (Near me's pin), or null for the page's centre.
 */
export function previewMapOptions(
  page: PageMap,
  container: HTMLElement,
  focus: { lng: number; lat: number } | null,
): MapOptions {
  const pageBox = page.getContainer();
  const scale = Math.max(container.clientWidth / pageBox.clientWidth, container.clientHeight / pageBox.clientHeight);
  return {
    container,
    style: { ...page.getStyle(), projection: { type: 'mercator' } },
    center: focus ?? page.getCenter(),
    zoom: page.getZoom() + Math.log2(scale),
    attributionControl: false,
    renderWorldCopies: true,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    maxPitch: 0,
    ...HEX_MAP_OPTIONS,
  };
}

/** Where the preview holds a record: its point, else the middle of the area it could be anywhere in. */
export function recordCentre(place: RecordPlace | null): [number, number] | null {
  if (!place) return null;
  if (place.point) return place.point.coordinates as [number, number];
  const polygon = place.area!.type === 'Polygon' ? place.area!.coordinates : place.area!.coordinates[0]!;
  const [west, south, east, north] = boundsOf(polygon[0]!);
  return [(west + east) / 2, (south + north) / 2];
}

/** The flat world's width in px at zoom 0, as MapLibre draws it. */
const WORLD_PX_AT_ZOOM_0 = 512;
const DEGREES_TO_RADIANS = Math.PI / 180;

/** A place's spot across and down the flat world, each from 0 to 1. */
function toWorld([lng, lat]: [number, number]): [number, number] {
  const down = 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * DEGREES_TO_RADIANS) / 2)) / (2 * Math.PI);
  return [(lng + 180) / 360, down];
}

/** The place at a spot across and down the flat world. */
function fromWorld([across, down]: [number, number]): [number, number] {
  const lat = (2 * Math.atan(Math.exp((0.5 - down) * 2 * Math.PI)) - Math.PI / 2) / DEGREES_TO_RADIANS;
  return [across * 360 - 180, lat];
}

/** Where a place may sit on the map, in px from its middle: left and top negative, right and bottom positive. */
export interface ScreenRange {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * The map's centre nearest the one asked for that keeps a place within a range of the middle, so the preview can move
 * and zoom freely without losing the record (or area, or hex) it is held on.
 * @param centre The centre the map is about to take, as [lng, lat].
 * @returns That centre where the place stays in range, else the one moved just far enough to bring it back.
 */
export function centreKeeping(
  place: [number, number],
  zoom: number,
  centre: [number, number],
  range: ScreenRange,
): [number, number] {
  const worldPx = WORLD_PX_AT_ZOOM_0 * 2 ** zoom;
  const [centreAcross, centreDown] = toWorld(centre);
  const [placeAcross, placeDown] = toWorld(place);
  // The flat world repeats sideways: measure to the copy of the place nearest the middle.
  const across = placeAcross - Math.round(placeAcross - centreAcross);
  const offsetX = (across - centreAcross) * worldPx;
  const offsetY = (placeDown - centreDown) * worldPx;
  const keptX = clamp(offsetX, range.left, range.right);
  const keptY = clamp(offsetY, range.top, range.bottom);
  if (keptX === offsetX && keptY === offsetY) return centre;
  const [lng, lat] = fromWorld([across - keptX / worldPx, placeDown - keptY / worldPx]);
  return [((lng + 540) % 360) - 180, lat];
}
