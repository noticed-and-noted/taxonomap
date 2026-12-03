/**
 * Where Spread's heat map has cells when none are in view, for the density legend to point to. It reads the
 * whole-world picture already loaded, so it needs no request.
 */
import { computed } from 'nanostores';
import { heatCollection } from '~/lib/analyse/spread';
import type { Hex } from '~/lib/map/occGrid';
import { nearestHex, type NearestRecords } from '~/lib/map/taxonView';
import { $analyseMinRecords, $spreadYearOnly } from './analyse';
import { $mapView } from './explorer';
import { $viewCheck } from './map-messages';
import {
  $spreadHeatBaseline,
  $spreadHeatShowing,
  $spreadSummaryCells,
  $spreadTilesLoading,
  $spreadYear,
} from './spread';

/** Where the heat map's cells are when none are in view. */
export interface SpreadHeatNearest {
  /** The nearest cell drawn; null when none is drawn anywhere. */
  nearest: NearestRecords | null;
  /** Cells have records, but fewer than Fewest records, so none is drawn anywhere. */
  isHiddenByMinimum: boolean;
}

/** Whether the heat map is waiting for cells or its baseline, so an empty view means nothing yet. */
export const $spreadHeatLoading = computed(
  [$spreadTilesLoading, $spreadHeatBaseline],
  (isLoading, baseline) => isLoading || baseline === undefined,
);

/** Null unless the heat map is showing, loaded, with no cell in view. */
export const $spreadHeatNearest = computed(
  [
    $spreadHeatShowing,
    $viewCheck,
    $spreadHeatLoading,
    $mapView,
    $spreadSummaryCells,
    $spreadYear,
    $spreadYearOnly,
    $analyseMinRecords,
  ],
  (isShowing, check, isLoading, view, cells, year, isYearOnly, minRecords): SpreadHeatNearest | null => {
    if (!isShowing || !check.isEmpty || isLoading || !cells) return null;
    // Plain records: the baseline is counted only in the tiles loaded, so it would leave the rest of the world blank.
    const drawnWith = (minimum: number) => heatCollection(cells, year, isYearOnly, null, minimum).features as Hex[];
    const drawn = drawnWith(minRecords);
    return {
      nearest: nearestHex(drawn, [view.lng, view.lat]),
      isHiddenByMinimum: !drawn.length && minRecords > 1 && drawnWith(1).length > 0,
    };
  },
);
