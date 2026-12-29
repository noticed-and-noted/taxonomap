/** Draws the dots in the HDR mode while it is on, in the dark theme, on a screen that can show it. */
import type { CustomLayerInterface, Map as MlMap } from 'maplibre-gl';
import { DOT_LAYER } from '~/lib/map/dotLayer';
import { HDR_LAYER } from '~/lib/map/hdr/layerId';
import type { HdrView } from '~/lib/map/hdr/layer';
import { dotLights } from '~/lib/map/hdr/lights';
import type { HdrScreen } from '~/lib/map/hdr/screen';
import { parseHexColour } from '~/lib/map/hexValueLayer';
import { readMapColors } from '~/lib/map/mapColors';
import { POLAR_DOTS } from '~/lib/map/polarDots';
import { HOVER_LAYER, SPREAD_LAYER } from '~/lib/map/style';
import { rampColors } from '~/lib/ramp';
import { currentTheme } from '~/lib/theme';
import { $dotInk, $dotsDrawMap, $dotSet, $dotsState, $dotTileZoom } from '~/stores/dots';
import { $canShowHdr, $hdr, $hdrDraws, $hdrStyle, followHdrScreen } from '~/stores/hdr';
import { $hdrLook, type HdrLook } from '~/stores/hdr-look';
import { $ramp } from '~/stores/ramp';
import { $reading, prefersReducedMotion } from '~/stores/reading';

/** The mode, once open. */
interface OpenHdr {
  layer: CustomLayerInterface;
  screen: HdrScreen;
}

/** Times the mode opens again after the graphics card drops it, as on waking from sleep. More, and it can't be relied on. */
const MOST_LOSSES = 2;

/** The light theme's paper is near white already, which leaves light little to stand out from. */
const isWanted = () => $hdr.get() && $canShowHdr.get() && $dotsDrawMap.get() && currentTheme() === 'dark';

/** The look, as strong as the layer is in GIS mode, and still where the viewer asks for less motion. */
function lookNow(): HdrLook {
  const chosen = $hdrLook.get();
  const look = { ...chosen, strength: chosen.strength * $dotInk.get().strength };
  return prefersReducedMotion() ? { ...look, hasTwinkle: false, hasTrails: false } : look;
}

/** What to draw now. The lights and colours are worked out again only once `refresh` is called or the zoom of the tiles changes. */
function createView() {
  let made: { key: string; parts: Pick<HdrView, 'lights' | 'look' | 'space'> } | undefined;

  const partsFor = (name: string, tileZoom: number, share: number) => {
    const key = `${name}/${tileZoom}/${share}`;
    if (made?.key === key) return made.parts;
    const look = lookNow();
    const lights = dotLights({ look, name, tileZoom, share, ramp: rampColors() });
    const space = parseHexColour(readMapColors('dark', $hdrStyle.get()).bg);
    made = { key, parts: { look, lights, space } };
    return made.parts;
  };

  return {
    /** Null while the dots' files are not known. */
    now(): HdrView | null {
      const { name, totals } = $dotsState.get();
      if (!totals || name !== $dotSet.get()) return null;
      const { share, poles } = totals;
      const tileZoom = $dotTileZoom.get();
      return { name, share, tileZoom, poles, ...partsFor(name, tileZoom, share) };
    },
    refresh: () => (made = undefined),
  };
}

/** Loads the mode's code and opens its canvas. */
async function open(map: MlMap, viewNow: () => HdrView | null, onLost: () => void): Promise<OpenHdr | null> {
  const [{ createHdrLayer }, { openHdrScreen }] = await Promise.all([
    import('~/lib/map/hdr/layer'),
    import('~/lib/map/hdr/screen'),
  ]);
  const screen = await openHdrScreen(onLost);
  return screen && { screen, layer: createHdrLayer(map, screen, viewNow) };
}

/** The dots are whole without the mode, so a failure to load it leaves them as they are. */
const noHdr = () => null;

/** The layer the light goes under: the first place name, or with names under the light, the first of our selections. */
function layerAbove(map: MlMap): string | undefined {
  if (!$hdrLook.get().hasClearNames) return HOVER_LAYER;
  const order = map.getLayersOrder();
  const last = Math.max(...[SPREAD_LAYER, DOT_LAYER, POLAR_DOTS].map((id) => order.indexOf(id)));
  return order.slice(last + 1).find((id) => id !== HDR_LAYER);
}

/** Opens the mode, puts it on the map and takes it off, as it is wanted. */
function createSwitch(map: MlMap, viewNow: () => HdrView | null) {
  let opening: Promise<OpenHdr | null> | undefined;
  let losses = 0;

  const close = async () => {
    const closing = opening;
    opening = undefined;
    const opened = await closing;
    if (!opened) return;
    if (map.getLayer(HDR_LAYER)) map.removeLayer(HDR_LAYER);
    opened.screen.close();
    if (!opening) $hdrDraws.set(false);
  };
  const onLost = () => {
    losses += 1;
    void close();
  };
  const place = ({ layer }: OpenHdr) => {
    if (!map.getLayer(SPREAD_LAYER)) return;
    const above = layerAbove(map);
    if (map.getLayer(HDR_LAYER)) map.moveLayer(HDR_LAYER, above);
    else map.addLayer(layer, above);
  };
  const sync = async () => {
    if (!isWanted() || losses > MOST_LOSSES) {
      await close();
      return;
    }
    const current = (opening ??= open(map, viewNow, onLost).catch(noHdr));
    const opened = await current;
    if (!opened || opening !== current) return;
    // Asks for the mode's own style, whose `style.load` comes back here.
    $hdrDraws.set(true);
    place(opened);
  };
  return { sync, close };
}

/** Follows the stores, the theme and the screen until stopped. */
export function drawHdr(map: MlMap): () => void {
  const view = createView();
  const { sync, close } = createSwitch(map, view.now);
  const follow = () => void sync();
  const relook = () => {
    view.refresh();
    follow();
    map.triggerRepaint();
  };

  map.on('style.load', follow);
  document.addEventListener('themechange', follow);
  const stops = [
    followHdrScreen(),
    ...[$hdr, $canShowHdr, $dotsDrawMap].map((store) => store.listen(follow)),
    ...[$ramp, $hdrLook, $reading, $hdrStyle, $dotInk].map((store) => store.listen(relook)),
    () => map.off('style.load', follow),
    () => document.removeEventListener('themechange', follow),
  ];
  follow();

  return () => {
    stops.forEach((stop) => stop());
    void close();
  };
}
