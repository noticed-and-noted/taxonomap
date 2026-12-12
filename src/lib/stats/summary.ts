/** One cell's figures from GBIF, worked into what the Stats tab shows. */
import { CELL_SPECIES_LIMIT, type CellStats } from '~/lib/gbif';
import { recentYears, recordKinds, type RecordKindShare, type YearRecords } from './recording';
import {
  accumulationCurve,
  chao1,
  completeness,
  completenessLevel,
  recentGain,
  type CompletenessLevel,
  type CurvePoint,
} from './richness';

/** The share of the latest records the curve's "new species lately" covers. */
export const RECENT_RECORDS_SHARE = 0.1;

/** What the Stats tab shows about one cell's richness and recording. */
export interface CellSummary {
  records: number;
  speciesCount: number;
  /**
   * The richness estimate and what follows from it, null when the species list was cut short, as the estimate
   * rests on the rarest species.
   */
  estimate: {
    species: number;
    completeness: number;
    level: CompletenessLevel;
    curve: CurvePoint[];
    recentGain: number;
    seenOnce: number;
  } | null;
  recorders: number | null;
  latestYear: number | null;
  years: YearRecords[];
  kinds: RecordKindShare[];
}

/** The richness estimate, or null when the species list is empty or was cut at GBIF's limit. */
function estimateOf(recordCounts: readonly number[]): CellSummary['estimate'] {
  const isWholeList = recordCounts.length > 0 && recordCounts.length < CELL_SPECIES_LIMIT;
  if (!isWholeList) return null;
  const species = chao1(recordCounts);
  const share = completeness(recordCounts.length, species);
  return {
    species,
    completeness: share,
    level: completenessLevel(share),
    curve: accumulationCurve(recordCounts),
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
    recorders: stats.recorders,
    latestYear: stats.latestYear,
    years: recentYears(stats.years, thisYear),
    kinds: recordKinds(stats.basisOfRecord),
  };
}
