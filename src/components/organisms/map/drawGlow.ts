/** Draws the dots as light in Dots mode, in the dark theme, in a browser with WebGPU. */
import type { CustomLayerInterface, Map as MlMap } from 'maplibre-gl';
import { DOT_LAYER } from '~/lib/map/dotLayer';
import { HDR_LAYER } from '~/lib/map/hdr/layerId';
import type { HdrView } from '~/lib/map/hdr/layer';
import { dotLights } from '~/lib/map/hdr/lights';
import type { HdrScreen } from '~/lib/map/hdr/screen';
import { parseHexColour } from '~/lib/map/hexColour';
import { readMapColors } from '~/lib/map/mapColors';
import { POLAR_DOTS } from '~/lib/map/polarDots';
import { SPREAD_LAYER } from '~/lib/map/style';
import { currentTheme } from '~/lib/theme';
import { $dotLook } from '~/stores/dot-look';
import { $dotMapLook, $dotsDrawMap, $dotSet, $dotsState, $dotTileZoom } from '~/stores/dots';
import { $glowDraws, $isHdrCanvas, followHdrScreen } from '~/stores/hdr';

/** The glow, once open. */
interface OpenGlow {
  layer: CustomLayerInterface;
  screen: HdrScreen;
}

/** Times the glow opens again after the graphics card drops it, as on waking from sleep. More, and it can't be relied on. */
const MOST_LOSSES = 2;

/** The light theme's paper is near white already, which leaves light little to stand out from. */
const isWanted = () => $dotsDrawMap.get() && currentTheme() === 'dark' && 'gpu' in navigator;

/** What to draw now. The lights are worked out again only once the set of dots or the zoom of its tiles changes. */
function createView() {
  let made: { key: string; parts: Pick<HdrView, 'lights' | 'space'> } | undefined;

  const partsFor = (name: string, tileZoom: number, share: number) => {
    const key = `${name}/${tileZoom}/${share}`;
    if (made?.key !== key) {
      const space = parseHexColour(readMapColors('dark', $dotMapLook.get()).bg);
      made = { key, parts: { lights: dotLights({ name, tileZoom, share }), space } };
    }
    return made.parts;
  };

  /** Null while the dots' files are not known. */
  return (): HdrView | null => {
    const { name, totals } = $dotsState.get();
    if (!totals || name !== $dotSet.get()) return null;
    const { share, poles } = totals;
    const tileZoom = $dotTileZoom.get();
    return { name, share, tileZoom, poles, look: $dotLook.get(), ...partsFor(name, tileZoom, share) };
  };
}

/** Loads the glow's code and opens its canvas. */
async function open(map: MlMap, viewNow: () => HdrView | null, onLost: () => void): Promise<OpenGlow | null> {
  const [{ createHdrLayer }, { openHdrScreen }] = await Promise.all([
    import('~/lib/map/hdr/layer'),
    import('~/lib/map/hdr/screen'),
  ]);
  const screen = await openHdrScreen(onLost);
  if (screen) $isHdrCanvas.set(screen.isPastWhite);
  return screen && { screen, layer: createHdrLayer(map, screen, viewNow) };
}

/** MapLibre's own dots stay when the glow can't be loaded. */
const noGlow = () => null;

/** The layer the light goes under, so that names and our selections stay over it. */
function layerAbove(map: MlMap): string | undefined {
  const order = map.getLayersOrder();
  const last = Math.max(...[SPREAD_LAYER, DOT_LAYER, POLAR_DOTS].map((id) => order.indexOf(id)));
  return order.slice(last + 1).find((id) => id !== HDR_LAYER);
}

/** Whether the light is already right under a layer, or on top when there is none. */
function isUnder(map: MlMap, above: string | undefined): boolean {
  const order = map.getLayersOrder();
  return order[order.indexOf(HDR_LAYER) + 1] === above;
}

/** Opens the glow, puts it on the map and takes it off, as it is wanted. */
function createSwitch(map: MlMap, viewNow: () => HdrView | null) {
  let opening: Promise<OpenGlow | null> | undefined;
  let losses = 0;

  const close = async () => {
    const closing = opening;
    opening = undefined;
    const opened = await closing;
    if (!opened) return;
    if (map.getLayer(HDR_LAYER)) map.removeLayer(HDR_LAYER);
    opened.screen.close();
    if (!opening) $glowDraws.set(false);
  };
  const onLost = () => {
    losses += 1;
    void close().then(sync);
  };
  const place = ({ layer }: OpenGlow) => {
    if (!map.getLayer(SPREAD_LAYER)) return;
    const above = layerAbove(map);
    if (!map.getLayer(HDR_LAYER)) map.addLayer(layer, above);
    // Moving a layer has the map work its style out again, even to where it was.
    else if (!isUnder(map, above)) map.moveLayer(HDR_LAYER, above);
  };
  const sync = async () => {
    if (!isWanted() || losses > MOST_LOSSES) {
      await close();
      return;
    }
    const current = (opening ??= open(map, viewNow, onLost).catch(noGlow));
    const opened = await current;
    if (!opened || opening !== current) return;
    place(opened);
    $glowDraws.set(true);
  };
  return { sync, close };
}

/** Follows the stores, the theme and the screen until stopped. */
export function drawGlow(map: MlMap): () => void {
  const { sync, close } = createSwitch(map, createView());
  const follow = () => void sync();

  map.on('style.load', follow);
  document.addEventListener('themechange', follow);
  const stops = [
    followHdrScreen(),
    $dotsDrawMap.listen(follow),
    // Another set's dots are added afresh, over the light.
    $dotsState.listen(follow),
    $dotLook.listen(() => map.triggerRepaint()),
    () => map.off('style.load', follow),
    () => document.removeEventListener('themechange', follow),
  ];
  follow();

  return () => {
    stops.forEach((stop) => stop());
    void close();
  };
}
