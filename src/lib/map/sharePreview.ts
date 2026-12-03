/**
 * The share card's preview: a flat copy of the page's map that the viewer drags and zooms to frame the image. It
 * starts framed as the page shows it (or on Near me's pin) and loads its own data as it moves (lib/map/frameLayers.ts),
 * so the page's map never changes.
 */
import type { LayerSpecification, Map as MlMap, MapOptions, StyleSpecification } from 'maplibre-gl';
import type { Theme } from '~/lib/basemaps';
import { HEX_LAYER, OVERLAY_SOURCES, SPREAD_LAYER, spreadFillColor } from './style';

/** The page's map, which the preview copies. */
export type PageMap = Pick<MlMap, 'getStyle' | 'getCenter' | 'getZoom' | 'getContainer'>;

const isOverlay = (layer: LayerSpecification) => 'source' in layer && OVERLAY_SOURCES.includes(String(layer.source));

/** One of our layers as the preview draws it, in a theme's colours; the hexes' ramp is the same in both. */
function inTheme(shown: LayerSpecification, themed: LayerSpecification, theme: Theme): LayerSpecification {
  if (shown.id === HEX_LAYER) return shown;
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
    renderWorldCopies: false,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    maxPitch: 0,
  };
}
