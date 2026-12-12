/** The Stats tab's sums: richness estimates, class blocks, recording, neighbours and species not seen lately. */
import { CELL_SPECIES_LIMIT, type CellStats } from '~/lib/gbif';
import { hexHeightKm, hexNeighbours, hexRings } from '~/lib/map/hexNeighbours';
import type { LngLat } from '~/lib/map/occGrid';
import { classBlocks } from '~/lib/stats/classBlocks';
import { recordingByGroup, sortGroups, type GroupRecording } from '~/lib/stats/groups';
import { neighbourBenchmark, underRecorded, type Neighbour } from '~/lib/stats/neighbourhood';
import { longestGaps, notSeenCandidates, sinceYear } from '~/lib/stats/notSeen';
import { recentYears, recordKinds, yearSpans, YEARS_SHOWN } from '~/lib/stats/recording';
import {
  accumulationCurve,
  canEstimate,
  chao1,
  curveExtension,
  expectedSpecies,
  finalSlope,
  recentGain,
  recordingLevel,
  recordingTier,
} from '~/lib/stats/richness';
import { summariseCell } from '~/lib/stats/summary';

describe('richness', () => {
  it('adds the species missed by the bias-corrected Chao1, from those seen once and twice', () => {
    expect(chao1([1, 1, 1, 1, 2, 2, 5])).toBeCloseTo(7 + (12 / 13) * 2);
    expect(chao1([1, 1, 1, 5])).toBeCloseTo(4 + (7 / 8) * 3);
    expect(chao1([3, 4])).toBe(2);
    expect(chao1([])).toBe(0);
  });

  it('estimates only with enough species, records per species, a species seen twice, and not all seen once', () => {
    expect(canEstimate([10, 5, 2, 1, 1, 1])).toBe(true);
    expect(canEstimate([1])).toBe(false);
    expect(canEstimate([3, 3, 3, 3, 3, 3])).toBe(false);
    expect(canEstimate([10, 2, 1, 1, 1])).toBe(false);
    expect(canEstimate([2, 2, 1, 1, 1, 1, 1, 1, 1, 1])).toBe(false);
  });

  it('puts recording in words by the curve’s final slope, the share found and records per species', () => {
    expect(finalSlope([10, 5, 2, 1, 1, 1])).toBe(3 / 20);
    // 20 records, 81% found, slope 0.15: only the low tier, which is fair.
    expect(recordingLevel([10, 5, 2, 1, 1, 1])).toBe('fairly recorded');
    expect(recordingLevel([...Array.from({ length: 20 }, () => 20), 2])).toBe('well recorded');
    // Everything found and a flat curve, but under 50 records: not the high tier.
    expect(recordingLevel([20, 10, 5, 2, 1])).toBe('fairly recorded');
    expect(recordingLevel([1, 1, 1, 1, 1, 2, 3])).toBe('poorly recorded');
    expect(recordingTier([10, 5, 2, 1, 1, 1])).toBe(1);
    expect(recordingTier([...Array.from({ length: 20 }, () => 20), 2])).toBe(3);
    expect(recordingTier([1, 1, 1, 1, 1, 2, 3])).toBe(0);
  });

  it('carries the curve on from the records found to twice as many, levelling off below Chao1', () => {
    const counts = [10, 5, 2, 1, 1, 1];
    const extension = curveExtension(counts);
    expect(extension[0]).toEqual({ records: 20, species: 6 });
    expect(extension.at(-1)!.records).toBe(40);
    expect(extension.at(-1)!.species).toBeGreaterThan(6);
    expect(extension.at(-1)!.species).toBeLessThan(chao1(counts));
  });

  it('rarefies to the species a smaller sample would hold', () => {
    expect(expectedSpecies([2, 2], 1)).toBeCloseTo(1);
    expect(expectedSpecies([3, 1], 2)).toBeCloseTo(1 + 0.5);
    expect(expectedSpecies([1, 1, 1], 5)).toBe(3);
    // Large counts take Stirling's series; a sample of all but one record still finds both species.
    expect(expectedSpecies([600, 1], 600)).toBeCloseTo(2 - 1 / 601, 6);
  });

  it('draws the curve from no records to all of them, and tells how many species the latest records added', () => {
    const counts = [10, 5, 1, 1];
    const curve = accumulationCurve(counts);
    expect(curve[0]).toEqual({ records: 0, species: 0 });
    expect(curve.at(-1)).toEqual({ records: 17, species: 4 });
    expect(recentGain(counts, 0.5)).toBeGreaterThan(0);
    expect(recentGain([5, 5], 0.1)).toBeCloseTo(0, 3);
  });
});

describe('classBlocks', () => {
  it('merges classes of one name, shows the four with most species, and the rest as one', () => {
    const blocks = classBlocks(
      [
        { label: 'Flowering plants', species: 300 },
        { label: 'Insects', species: 400 },
        { label: 'Flowering plants', species: 200 },
        { label: 'Birds', species: 120 },
        { label: 'Mushrooms', species: 20 },
        { label: 'Mosses', species: 10 },
      ],
      1100,
    );
    expect(blocks.map((block) => [block.label, block.species, block.fits, block.isOther])).toEqual([
      ['Flowering plants', 500, 'name', false],
      ['Insects', 400, 'name', false],
      ['Birds', 120, 'count', false],
      ['Mushrooms', 20, 'none', false],
      ['Other classes', 60, 'none', true],
    ]);
    expect(blocks[0]!.share).toBe(500 / 1100);
  });

  it('has no other block when the classes hold every species, and no blocks for none', () => {
    expect(classBlocks([{ label: 'Birds', species: 5 }], 5).map((block) => block.label)).toEqual(['Birds']);
    expect(classBlocks([], 0)).toEqual([]);
  });
});

describe('recording', () => {
  it('groups records into observations, specimens and the rest, largest first', () => {
    const kinds = recordKinds([
      { name: 'HUMAN_OBSERVATION', count: 70 },
      { name: 'MACHINE_OBSERVATION', count: 10 },
      { name: 'PRESERVED_SPECIMEN', count: 15 },
      { name: 'OCCURRENCE', count: 5 },
    ]);
    expect(kinds).toEqual([
      { kind: 'observations', records: 80, share: 0.8 },
      { kind: 'specimens', records: 15, share: 0.15 },
      { kind: 'other', records: 5, share: 0.05 },
    ]);
  });

  it('fills the last twenty years, with years of no records at nought', () => {
    const years = recentYears([{ name: '2026', count: 4 }], 2026);
    expect(years).toHaveLength(YEARS_SHOWN);
    expect(years[0]).toEqual({ year: 2007, records: 0 });
    expect(years.at(-1)).toEqual({ year: 2026, records: 4 });
  });

  it('places each year in the records, oldest first, after those from before the shown years', () => {
    const spans = yearSpans(
      [
        { year: 2025, records: 3 },
        { year: 2026, records: 4 },
      ],
      17,
    );
    expect(spans).toEqual([
      { year: 2025, from: 10, to: 13 },
      { year: 2026, from: 13, to: 17 },
    ]);
  });
});

describe('summariseCell', () => {
  const stats: CellStats = {
    records: 20,
    speciesCount: 5,
    recorders: 3,
    latestYear: 2025,
    species: [10, 5, 2, 1, 1, 1].map((records, index) => ({ key: index + 1, records })),
    classes: [],
    years: [],
    basisOfRecord: [],
  };

  it('estimates richness from the whole species list', () => {
    const summary = summariseCell(stats, 2026);
    expect(summary.speciesCount).toBe(6);
    expect(summary.isTooThin).toBe(false);
    expect(summary.estimate).toMatchObject({ seenOnce: 3, level: 'fairly recorded', slope: 3 / 20 });
    expect(summary.estimate!.species).toBeCloseTo(6 + (19 / 20) * 1.5);
  });

  it('gives no estimate for a thin list, and says it is too thin', () => {
    const thin = summariseCell({ ...stats, species: [{ key: 1, records: 1 }] }, 2026);
    expect(thin).toMatchObject({ estimate: null, isTooThin: true });
  });

  it('gives no estimate for a list cut at the limit, and takes GBIF’s species count instead', () => {
    const species = Array.from({ length: CELL_SPECIES_LIMIT }, (_unused, index) => ({ key: index, records: 2 }));
    expect(summariseCell({ ...stats, species }, 2026)).toMatchObject({ speciesCount: 5, estimate: null });
    expect(summariseCell({ ...stats, species, speciesCount: null }, 2026).speciesCount).toBe(CELL_SPECIES_LIMIT);
    expect(summariseCell({ ...stats, species: [] }, 2026)).toMatchObject({ estimate: null, isTooThin: false });
  });
});

describe('recordingByGroup', () => {
  const labels = new Map([
    [212, 'Birds'],
    [220, 'Flowering plants'],
    [196, 'Flowering plants'],
    [359, 'Mammals'],
  ]);

  it('gives a group for each class, sums classes sharing a label, marks thin ones and puts the most recorded first', () => {
    const groups = recordingByGroup(
      [
        { key: 212, records: 50, species: 30, speciesRecords: [] },
        { key: 220, records: 10, species: 8, speciesRecords: [] },
        { key: 196, records: 5, species: 4, speciesRecords: [] },
        { key: 999, records: 2000, species: 90, speciesRecords: [] },
      ],
      labels,
    );
    expect(groups.map((group) => group.label)).toEqual(['Class 999', 'Birds', 'Flowering plants']);
    expect(groups[1]).toMatchObject({ records: 50, species: 30, isThin: true });
    expect(groups[2]).toMatchObject({ records: 15, species: 12 });
    expect(groups[0]!.isThin).toBe(false);
  });

  it('estimates each group from its own species, across the classes it joins', () => {
    const groups = recordingByGroup(
      [
        { key: 212, records: 3, species: 3, speciesRecords: [1, 1, 1] },
        { key: 220, records: 14, species: 3, speciesRecords: [10, 2, 2] },
        { key: 196, records: 6, species: 3, speciesRecords: [3, 2, 1] },
      ],
      labels,
    );
    expect(groups.find((group) => group.label === 'Birds')!.estimate).toBeNull();
    const plants = groups.find((group) => group.label === 'Flowering plants')!.estimate!;
    expect(plants.species).toBeCloseTo(chao1([10, 2, 2, 3, 2, 1]));
    expect(plants.slope).toBe(1 / 20);
  });
});

describe('sortGroups', () => {
  const group = (label: string, records: number, likely: number | null): GroupRecording => ({
    label,
    records,
    species: records,
    isThin: false,
    estimate: likely === null ? null : { species: likely, level: 'well recorded', slope: 0 },
  });
  const groups = [group('Birds', 5, 9), group('Fish', 20, null), group('Ants', 1, 3)];
  const labelsOf = (sorted: GroupRecording[]) => sorted.map((entry) => entry.label);

  it('sorts by name and by number, either way round', () => {
    expect(labelsOf(sortGroups(groups, 'label', false))).toEqual(['Ants', 'Birds', 'Fish']);
    expect(labelsOf(sortGroups(groups, 'records', true))).toEqual(['Fish', 'Birds', 'Ants']);
  });

  it('keeps groups with no estimate last whichever way the likely column runs', () => {
    expect(labelsOf(sortGroups(groups, 'likely', false))).toEqual(['Ants', 'Birds', 'Fish']);
    expect(labelsOf(sortGroups(groups, 'likely', true))).toEqual(['Birds', 'Ants', 'Fish']);
  });
});

describe('neighbourhood', () => {
  /** A neighbouring cell with one class of birds. */
  const neighbour = (records: number, species: [number, number][], speciesCount = species.length): Neighbour => ({
    records,
    speciesCount,
    classes: [{ key: 212, records, species: species.map(([key, count]) => ({ key, records: count })) }],
  });

  it('gives the neighbours’ median and most species, leaving out cells with no records', () => {
    const counts = [neighbour(10, [], 40), neighbour(10, [], 10), neighbour(10, [], 25), neighbour(10, [], 30)];
    expect(neighbourBenchmark([...counts, neighbour(0, [], 0)])).toEqual({ high: 40, median: 27.5, cells: 4 });
    expect(neighbourBenchmark(counts.slice(0, 3))).toEqual({ high: 40, median: 25, cells: 3 });
    expect(neighbourBenchmark(counts.slice(0, 2))).toBeNull();
    // Twenty cells: the 90th percentile is the 18th, so the two richest don't set it.
    const twenty = Array.from({ length: 20 }, (_unused, index) => ({ records: 1, speciesCount: (index + 1) * 10 }));
    expect(neighbourBenchmark(twenty)!.high).toBe(180);
  });

  it('finds species common around the cell but rare in it, scaled by its records of their class', () => {
    const around = [
      neighbour(1000, [
        [1, 300],
        [2, 10],
      ]),
      neighbour(1000, [
        [1, 300],
        [3, 400],
      ]),
      neighbour(1000, [
        [1, 400],
        [3, 5],
      ]),
      neighbour(0, []),
    ];
    const cell = { classRecords: new Map([[212, 1000]]), speciesRecords: new Map([[3, 1]]) };
    // Species 1 is in all three cells but none here; species 3 is in two of three, the fewest that counts.
    expect(underRecorded(cell, around)).toEqual([
      { key: 1, here: 0, expected: 333, nearbyCells: 3 },
      { key: 3, here: 1, expected: 135, nearbyCells: 2 },
    ]);
  });

  it('judges nothing from fewer than three neighbours with records, or a class not recorded here', () => {
    const cell = { classRecords: new Map<number, number>(), speciesRecords: new Map<number, number>() };
    expect(underRecorded(cell, [neighbour(10, [[1, 10]])])).toEqual([]);
    const around = [1, 2, 3].map(() => neighbour(100, [[1, 100]]));
    expect(underRecorded(cell, around)).toEqual([]);
  });
});

describe('notSeen', () => {
  it('starts lately the given number of years back, this year included', () => {
    expect(sinceYear(10, 2026)).toBe(2017);
  });

  it('picks the best recorded species missing lately, then lists them longest gap first', () => {
    const all = [
      { key: 1, records: 5 },
      { key: 2, records: 50 },
      { key: 3, records: 9 },
      { key: 4, records: 20 },
    ];
    expect(notSeenCandidates(all, new Set([3])).map((species) => species.key)).toEqual([2, 4, 1]);
    const gaps = longestGaps([
      { key: 2, records: 50, lastYear: 2010 },
      { key: 4, records: 20, lastYear: 1990 },
      { key: 1, records: 5, lastYear: 2010 },
      { key: 5, records: 9, lastYear: null },
    ]);
    expect(gaps.map((species) => species.key)).toEqual([4, 2, 1]);
  });
});

describe('hexNeighbours', () => {
  /** A flat-topped hex in Mercator degrees around a centre, closed like GBIF's rings. */
  function hex([centreLng, centreLat]: LngLat, radius: number): LngLat[] {
    const corners = Array.from({ length: 6 }, (_unused, index): LngLat => {
      const angle = (Math.PI / 3) * index;
      return [centreLng + radius * Math.cos(angle), centreLat + radius * Math.sin(angle) * 0.6];
    });
    return [...corners, corners[0]!];
  }

  it('moves the hex across each of its six edges', () => {
    const neighbours = hexNeighbours(hex([0, 0], 1));
    expect(neighbours).toHaveLength(6);
    for (const ring of neighbours) {
      expect(ring).toHaveLength(6);
      const centreLng = ring.reduce((sum, [lng]) => sum + lng, 0) / 6;
      expect(Math.abs(centreLng)).toBeLessThan(2);
    }
  });

  it('builds rings of 6, 12 and 18 more hexes, each counted once', () => {
    const cell = hex([0, 0], 1);
    expect(hexRings(cell, 1)).toHaveLength(6);
    expect(hexRings(cell, 2)).toHaveLength(18);
    expect(hexRings(cell, 3)).toHaveLength(36);
  });

  it('measures a hex’s height in kilometres', () => {
    expect(hexHeightKm(hex([0, 0], 1))).toBeCloseTo(2 * Math.sin(Math.PI / 3) * 0.6 * 111.32);
  });

  it('gives none for a ring that isn’t a whole hex, and leaves out neighbours past the map’s edge', () => {
    expect(hexNeighbours(hex([0, 0], 1).slice(0, 4))).toEqual([]);
    expect(hexNeighbours(hex([0, 84.9], 1)).length).toBeLessThan(6);
  });
});
