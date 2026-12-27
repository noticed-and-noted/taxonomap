/** Draws the HDR trial's glow over the dots while it is on, in the dark theme, on a screen that can show it. */
import type { Map as MlMap } from 'maplibre-gl';
import type { Glow, GlowLook } from '~/lib/map/glowLayer';
import type { GlowScreen } from '~/lib/map/glowScreen';
import { SPREAD_LAYER } from '~/lib/map/style';
import { currentTheme } from '~/lib/theme';
import { $dotsDrawMap, $dotSet, $dotsState, $dotTileZoom } from '~/stores/dots';
import { $canShowHdr, $hdr, followHdrScreen } from '~/stores/hdr';
import { $ramp } from '~/stores/ramp';

/** The glow, once open. */
interface OpenGlow {
  glow: Glow;
  screen: GlowScreen;
}

/** The light theme's paper is near white already, which leaves a glow little to stand out from. */
const isWanted = () => $hdr.get() && $canShowHdr.get() && $dotsDrawMap.get() && currentTheme() === 'dark';

/** The dots on the map now; null while their files are not known. */
function look(): GlowLook | null {
  const { name, totals } = $dotsState.get();
  if (!totals || name !== $dotSet.get()) return null;
  return { name, share: totals.share, tileZoom: $dotTileZoom.get() };
}

/** Loads the glow's code and opens its canvas. */
async function open(map: MlMap, onLost: () => void): Promise<OpenGlow | null> {
  const [{ createGlow }, { openGlowScreen }] = await Promise.all([
    import('~/lib/map/glowLayer'),
    import('~/lib/map/glowScreen'),
  ]);
  const screen = await openGlowScreen(onLost);
  return screen && { screen, glow: createGlow(map, screen, look) };
}

/** The dots are whole without the glow, so a failure to load it leaves them as they are. */
const noGlow = () => null;

/** Follows the stores, the theme and the screen until stopped. */
export function drawGlow(map: MlMap): () => void {
  let opening: Promise<OpenGlow | null> | undefined;

  const close = async () => {
    const closing = opening;
    opening = undefined;
    const opened = await closing;
    if (!opened) return;
    if (map.getLayer(opened.glow.layer.id)) map.removeLayer(opened.glow.layer.id);
    opened.screen.close();
  };
  const sync = async () => {
    if (!isWanted()) {
      await close();
      return;
    }
    const current = (opening ??= open(map, () => void close()).catch(noGlow));
    const opened = await current;
    // Closed again meanwhile, or the style is still loading: `style.load` comes back here.
    if (!opened || opening !== current || !map.getLayer(SPREAD_LAYER) || map.getLayer(opened.glow.layer.id)) return;
    map.addLayer(opened.glow.layer);
  };
  const follow = () => void sync();

  map.on('style.load', follow);
  document.addEventListener('themechange', follow);
  const stops = [
    followHdrScreen(),
    ...[$hdr, $canShowHdr, $dotsDrawMap].map((store) => store.listen(follow)),
    $ramp.listen(() => void opening?.then((opened) => opened?.glow.paint())),
    () => map.off('style.load', follow),
    () => document.removeEventListener('themechange', follow),
  ];
  follow();

  return () => {
    stops.forEach((stop) => stop());
    void close();
  };
}
