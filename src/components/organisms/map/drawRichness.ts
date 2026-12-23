/** Draws the richness maps on the page's map while Analyse's Richness tab is open, as its stores ask. */
import type { Map as MlMap } from 'maplibre-gl';
import type { RichnessHex, RichnessHexes } from '~/lib/map/richnessHexes';
import type { GridHex } from '~/lib/richness/hexGrid';
import { currentTheme, readThemeStyle } from '~/lib/theme';
import { $hexOpacity } from '~/stores/hex-opacity';
import { $richnessDrawsMap } from '~/stores/map-filter';
import { $ramp } from '~/stores/ramp';
import {
  $richnessAttempt,
  $richnessColour,
  $richnessGroup,
  $richnessHex,
  $richnessMap,
  $richnessSize,
} from '~/stores/richness';

type RichnessModule = typeof import('~/lib/map/richnessHexes');

/** The richness maps on the page's map. */
export interface RichnessDrawing {
  /** The hexagon drawn at a place; none while another tab or mode is open. */
  hexAt: (lng: number, lat: number) => RichnessHex | undefined;
  /** Outlines the hexagon under the pointer, or none. */
  outlineHover: (hex: GridHex | null) => void;
  stop: () => void;
}

/** A hexagon with too few records to tell, a colour the scale doesn't use. */
const bareColour = () =>
  readThemeStyle(currentTheme(), (style) => style.getPropertyValue('--text-subtle').trim() || '#93a79b');

/** Says how the map is getting on where the hexagons can't yet say it themselves. */
const report = (status: 'loading' | 'failed') => $richnessMap.set({ ...$richnessMap.get(), status });

/** Opens and closes the hexagons on a map. The code and maps load the first time. */
function createHolder(map: MlMap) {
  let module: RichnessModule | undefined;
  let hexes: RichnessHexes | undefined;

  function outlinePicked() {
    const point = $richnessHex.get();
    hexes?.outline('picked', point && module!.richnessHexAt(...point));
  }

  async function open() {
    report('loading');
    // A failed download reads as any other failure here: the legend offers to try again.
    module ??= await import('~/lib/map/richnessHexes').catch(() => undefined);
    if (hexes || !$richnessDrawsMap.get()) return;
    if (!module) {
      report('failed');
      return;
    }
    hexes = module.createRichnessHexes(map, {
      group: () => $richnessGroup.get(),
      colour: () => $richnessColour.get(),
      size: () => $richnessSize.get(),
      opacity: () => $hexOpacity.get(),
      bareColour,
      onState: (state) => $richnessMap.set(state),
    });
    outlinePicked();
    void hexes.refresh();
  }

  function close() {
    hexes?.stop();
    hexes = undefined;
  }

  return { current: () => hexes, outlinePicked, open, close };
}

/** Follows the stores until stopped. */
export function drawRichness(map: MlMap): RichnessDrawing {
  const { current, outlinePicked, open, close } = createHolder(map);
  const refresh = () => void current()?.refresh();
  const redraw = () => current()?.redraw();

  function retry() {
    if (current()) refresh();
    else if ($richnessDrawsMap.get()) void open();
  }

  map.on('moveend', refresh);
  map.on('style.load', redraw);
  const stops = [
    $richnessDrawsMap.subscribe((isDrawn) => (isDrawn ? void open() : close())),
    $richnessGroup.listen(refresh),
    $richnessSize.listen(refresh),
    $richnessAttempt.listen(retry),
    $richnessHex.listen(outlinePicked),
    ...[$richnessColour, $ramp, $hexOpacity].map((store) => store.listen(() => current()?.recolour())),
  ];

  return {
    hexAt: (lng, lat) => current()?.hexAt(lng, lat),
    outlineHover: (hex) => current()?.outline('hover', hex),
    stop() {
      stops.forEach((unlisten) => unlisten());
      map.off('moveend', refresh);
      map.off('style.load', redraw);
      close();
    },
  };
}
