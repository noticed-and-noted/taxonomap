/**
 * Adjusting for recording effort. More records can mean more people looking rather than more of a species, so
 * Migration can show the species as a share of its group's records (all birds, for a swallow), month by month and
 * cell by cell, and Spread can show new cells per million records of everything that year.
 */
import type { HigherKeys } from '~/lib/gbif';
import { compact, full } from '~/lib/format';

/** The group a species' records are compared with: its class, or the nearest rank above it GBIF has. */
export interface RecordingGroup {
  key: number;
  /** Plain words where there are some, as they read before "records" ("bird"), else the scientific name. */
  name: string;
}

/** Plain names for the classes most species in Analyse belong to, as they read before "records". */
const GROUP_NAMES: Readonly<Record<number, string>> = {
  212: 'bird',
  216: 'insect',
  359: 'mammal',
  131: 'amphibian',
  11592253: 'reptile',
  204: 'ray-finned fish',
  220: 'flowering plant',
  196: 'flowering plant',
  367: 'arachnid',
  225: 'snail and slug',
  229: 'crustacean',
  137: 'bivalve',
  186: 'mushroom',
};

/**
 * Upper bounds of the map's share bins: the share of the group's records a cell's lightest to darkest colours
 * stand for, on a log scale like the record bins.
 */
export const SHARE_THRESHOLDS = [0.001, 0.003, 0.01, 0.03, 0.1, 0.3] as const;

/**
 * How Analyse adjusts for recording effort, in both views: not at all, by share of the group's records, per million
 * records of every species, or by share of the species' own records (in each year for Spread, each month for
 * Migration).
 */
export const RECORD_MEASURES = ['none', 'group', 'world', 'species'] as const;
export type RecordMeasure = (typeof RECORD_MEASURES)[number];

/**
 * Upper bounds of Spread's heat map bins for a cell's records per million records of everything that year. Set from
 * the barn swallow on Spread's 100 km cells: half its cells under 0.01, the busiest 1% over about 8.
 */
export const RATE_THRESHOLDS = [0.001, 0.01, 0.1, 1, 3, 10] as const;

/**
 * Upper bounds of Spread's heat map bins for a cell's share of the species' own records: over thousands of 100 km
 * cells, most hold far under 0.1% (the barn swallow's busiest 1% over about 0.16%).
 */
export const SPECIES_SHARE_THRESHOLDS = [0.0000003, 0.000003, 0.00003, 0.0001, 0.0003, 0.001] as const;

/** Records of a million, for Spread's rate. */
const MILLION = 1_000_000;

/** The group a species is compared with: its class, else its phylum, else its kingdom; null with none. */
export function recordingGroup(usage: HigherKeys): RecordingGroup | null {
  const ranks = [
    [usage.classKey, usage.class],
    [usage.phylumKey, usage.phylum],
    [usage.kingdomKey, usage.kingdom],
  ] as const;
  const found = ranks.find(([key]) => key !== undefined);
  if (!found) return null;
  const [key, scientificName] = found;
  return { key: key!, name: GROUP_NAMES[key!] ?? scientificName ?? 'related species’' };
}

/** A count as a share of its baseline, 0 when there's no baseline. */
export function shareOf(count: number, baseline: number): number {
  return baseline > 0 ? Math.min(1, count / baseline) : 0;
}

/** A share as a percentage, to two significant figures ("0.42%", "12%"), or "<0.01%" for a sliver. */
export function formatShare(share: number): string {
  if (share === 0) return '0%';
  if (share < 0.0001) return '<0.01%';
  return `${Number((share * 100).toPrecision(2))}%`;
}

/** A share as a percentage to two significant figures however small ("0.00038%"), for shares of thousands of cells. */
export function formatFineShare(share: number): string {
  return `${Number((share * 100).toPrecision(2))}%`;
}

/** How many there are per million of `total`, 0 when there's no total. */
export function perMillion(count: number, total: number): number {
  return total > 0 ? (count / total) * MILLION : 0;
}

/** A rate to two significant figures below 10 ("0.42", "3.1"), whole above ("27"). */
export function formatRate(rate: number): string {
  return rate < 10 ? String(Number(rate.toPrecision(2))) : Math.round(rate).toLocaleString('en');
}

/** What Spread's bars measure, as the map does: cells by first record, records, a share of a baseline or a rate. */
export type SpreadBarMeasure = 'cells' | 'records' | 'share' | 'rate';

/** A count of records in words ("1 record", "1,240 records"). */
const recordsText = (value: number) => `${compact(value)} record${value === 1 ? '' : 's'}`;

/**
 * A Migration month's value in the words of its measure ("12% of bird records").
 * @param groupName The species' group as it reads before "records" ("bird").
 */
export function migrationValueText(measure: RecordMeasure, groupName: string, value: number): string {
  if (measure === 'group') return `${formatShare(value)} of ${groupName} records`;
  if (measure === 'world') return `${formatRate(value)} per million records`;
  if (measure === 'species') return `${formatFineShare(value)} of its records`;
  return recordsText(value);
}

/**
 * A Spread year's value in the words of its measure ("about 340 cells").
 * @param groupName The species' group as it reads before "records" ("bird").
 */
export function spreadValueText(measure: SpreadBarMeasure, groupName: string, value: number): string {
  if (measure === 'share') return `${formatShare(value)} of ${groupName} records`;
  if (measure === 'rate') return `${formatRate(value)} per million records`;
  if (measure === 'records') return recordsText(value);
  // Cells come from GBIF's tiles, whose counts are estimates, so their numbers say so.
  return `about ${full(value)} cell${value === 1 ? '' : 's'}`;
}

/** A value split for a compact readout: the figure, then what it counts ("242K" over "records"). */
export interface ValueReadout {
  amount: string;
  unit: string;
}

/** A count of records as a compact readout ("242K" over "records"). */
const recordsReadout = (value: number): ValueReadout => ({
  amount: compact(value),
  unit: value === 1 ? 'record' : 'records',
});

/**
 * A Migration month's value as a compact readout, in the words of its measure.
 * @param groupName The species' group as it reads before "records" ("bird").
 */
export function migrationReadout(measure: RecordMeasure, groupName: string, value: number): ValueReadout {
  if (measure === 'group') return { amount: formatShare(value), unit: `of ${groupName} records` };
  if (measure === 'world') return { amount: formatRate(value), unit: 'per million records' };
  if (measure === 'species') return { amount: formatFineShare(value), unit: 'of its records' };
  return recordsReadout(value);
}

/**
 * A Spread year's value as a compact readout, in the words of its measure; by first record, the year's new cells.
 * @param groupName The species' group as it reads before "records" ("bird").
 * @param freshCells The year's newly recorded cells, which the cells measure reads out.
 */
export function spreadReadout(
  measure: SpreadBarMeasure,
  groupName: string,
  value: number,
  freshCells: number,
): ValueReadout {
  if (measure === 'share') return { amount: formatShare(value), unit: `of ${groupName} records` };
  if (measure === 'rate') return { amount: formatRate(value), unit: 'per million records' };
  if (measure === 'records') return recordsReadout(value);
  // Cells come from GBIF's tiles, whose counts are estimates, so their numbers say so.
  return { amount: `~${compact(freshCells)}`, unit: freshCells === 1 ? 'new cell' : 'new cells' };
}
