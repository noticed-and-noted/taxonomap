/** One cell's figures from GBIF, worked into what the Stats tab shows. */
import { CELL_SPECIES_LIMIT, type CellStats } from '~/lib/gbif';
import { recentYears, recordKinds, type RecordKindShare, type YearRecords } from './recording';
import { recordingByGroup, type GroupRecording } from './groups';
import {
  accumulationCurve,
  canEstimate,
  chao1,
  curveExtension,
  finalSlope,
  recentGain,
  recordingLevel,
  recordingTier,
  type CurvePoint,
  type RecordingLevel,
} from './richness';

/** The share of the latest records the curve's "new species lately" covers. */
export const RECENT_RECORDS_SHARE = 0.1;

/** What the Stats tab shows about one cell's richness and recording. */
export interface CellSummary {
  records: number;
  speciesCount: number;
  /**
   * The richness estimate and what follows from it, null when the species list was cut short (the estimate rests on
   * the rarest species) or is too thin to estimate from.
   */
  estimate: {
    /** Chao1: the fewest species the cell likely holds. */
    species: number;
    level: RecordingLevel;
    /** Troia & McManamay's tier met, 0 to `RECORDING_TIERS`, which the ring fills by. */
    tier: number;
    /** New species per record, now. */
    slope: number;
    curve: CurvePoint[];
    /** The curve carried on to twice the records. */
    extension: CurvePoint[];
    recentGain: number;
    seenOnce: number;
  } | null;
  /** True when the whole species list is here but too thin to say how many species are missing. */
  isTooThin: boolean;
  /** True when the cell has more species than one query returns, so its rarest, which an estimate needs, are cut. */
  isTooMany: boolean;
  /** Records in each group of life most cells are recorded for, those with none included. */
  groups: GroupRecording[];
  recorders: number | null;
  latestYear: number | null;
  years: YearRecords[];
  kinds: RecordKindShare[];
}

/** True when the species list is whole: not empty and not cut at GBIF's limit. */
function isWholeList(recordCounts: readonly number[]): boolean {
  return recordCounts.length > 0 && recordCounts.length < CELL_SPECIES_LIMIT;
}

/** The richness estimate, or null when the species list isn't whole or is too thin to estimate from. */
function estimateOf(recordCounts: readonly number[]): CellSummary['estimate'] {
  if (!isWholeList(recordCounts) || !canEstimate(recordCounts)) return null;
  return {
    species: chao1(recordCounts),
    level: recordingLevel(recordCounts),
    tier: recordingTier(recordCounts),
    slope: finalSlope(recordCounts),
    curve: accumulationCurve(recordCounts),
    extension: curveExtension(recordCounts),
    recentGain: recentGain(recordCounts, RECENT_RECORDS_SHARE),
    seenOnce: recordCounts.filter((count) => count === 1).length,
  };
}

/** Works a cell's figures into the Stats tab's. */
export function summariseCell(stats: CellStats, thisYear: number): CellSummary {
  const recordCounts = stats.species.map((species) => species.records);
  const isCut = recordCounts.length >= CELL_SPECIES_LIMIT;
  return {
    records: stats.records,
    speciesCount: isCut ? (stats.speciesCount ?? recordCounts.length) : recordCounts.length,
    estimate: estimateOf(recordCounts),
    isTooThin: isWholeList(recordCounts) && !canEstimate(recordCounts),
    isTooMany: isCut,
    groups: recordingByGroup(stats.classes),
    recorders: stats.recorders,
    latestYear: stats.latestYear,
    years: recentYears(stats.years, thisYear),
    kinds: recordKinds(stats.basisOfRecord),
  };
}
