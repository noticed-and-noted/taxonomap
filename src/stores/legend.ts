/**
 * What the map's cells are coloured by: the density legend's title and bin labels, shared by the legend and the
 * share image so the two always agree.
 */
import { computed } from 'nanostores';
import {
  formatFineShare,
  formatRate,
  formatShare,
  RATE_THRESHOLDS,
  SHARE_THRESHOLDS,
  SPECIES_SHARE_THRESHOLDS,
  type RecordMeasure,
} from '~/lib/analyse/effort';
import { binLabels } from '~/lib/ramp';
import { $analyseGroup, $analyseMeasure } from './analyse';
import { $mapBaseline } from './map-filter';
import { $densityPeak, $gridLevel } from './map-messages';
import { $migrationRecordScale } from './migration';
import { $spreadHeatShowing, $spreadLevel } from './spread';

export interface LegendScale {
  title: string;
  /** The bins' lower bounds, from the first. */
  labels: string[];
  /** Whether the bins stay put as the map zooms (shares and rates). */
  isFixed: boolean;
}

/** What decides the legend's scale. */
export interface LegendInputs {
  gridLevel: number;
  /** The density the map's bins are fitted to; null for the fixed bins. */
  peak: number | null;
  /** The grid level of Spread's cells, whose bins its heat map's records per cell follow. */
  spreadLevel: number;
  /** Migration's cells coloured by their share of the group's records. */
  isMigrationShare: boolean;
  /** Migration's cells scaled to an average month. */
  isMonthScaled: boolean;
  isSpreadHeat: boolean;
  measure: RecordMeasure;
  groupName: string | undefined;
}

const SHARE_LABELS = ['0%', ...SHARE_THRESHOLDS.map(formatShare)];

/** @returns The legend's title and labels for what the cells are coloured by. */
export function legendScale(inputs: LegendInputs): LegendScale {
  const groupRecords = `Share of ${inputs.groupName ?? 'group'} records`;
  const fixed = (title: string, labels: string[]) => ({ title, labels, isFixed: true });
  if (inputs.isMigrationShare) return fixed(groupRecords, SHARE_LABELS);
  const zoomBins = binLabels(inputs.gridLevel, inputs.peak);
  if (inputs.isMonthScaled) return { title: 'Records per cell, in an average month', labels: zoomBins, isFixed: false };
  // The map's bins follow its grid level, Spread's records per cell its cells' level.
  if (!inputs.isSpreadHeat) return { title: 'Records per cell', labels: zoomBins, isFixed: false };
  if (inputs.measure === 'group') return fixed(groupRecords, SHARE_LABELS);
  if (inputs.measure === 'species')
    return fixed('Share of its records', ['0%', ...SPECIES_SHARE_THRESHOLDS.map(formatFineShare)]);
  if (inputs.measure === 'world') return fixed('Per million records', ['0', ...RATE_THRESHOLDS.map(formatRate)]);
  return { title: 'Records per cell', labels: binLabels(inputs.spreadLevel), isFixed: false };
}

/**
 * The legend's scale for what the map shows now, on a grid of any level (the share image's has its own).
 * @param gridLevel The level of the hexes the legend goes with.
 */
export function legendScaleAt(gridLevel: number): LegendScale {
  return legendScale({
    gridLevel,
    peak: $densityPeak.get(),
    // Migration has a baseline only for its group share.
    isMigrationShare: $mapBaseline.get() !== null,
    isMonthScaled: $migrationRecordScale.get() !== null,
    isSpreadHeat: $spreadHeatShowing.get(),
    spreadLevel: $spreadLevel.get(),
    measure: $analyseMeasure.get(),
    groupName: $analyseGroup.get()?.name,
  });
}

/** The legend's scale for the map as it is now. */
export const $legendScale = computed(
  [
    $gridLevel,
    $densityPeak,
    $mapBaseline,
    $analyseGroup,
    $migrationRecordScale,
    $spreadHeatShowing,
    $spreadLevel,
    $analyseMeasure,
  ],
  (gridLevel) => legendScaleAt(gridLevel),
);
