// @vitest-environment jsdom
/** The share image's record panel: what it says about the record open in Explore's list, and how it loads it. */
import type { Occurrence } from '~/lib/gbif';
import { shareRecord } from '~/lib/share/record';

const gbif = vi.hoisted(() => ({ getOccurrence: vi.fn() }));
vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
  getOccurrence: gbif.getOccurrence,
}));
const taxa = vi.hoisted(() => ({ lookupTaxon: vi.fn() }));
vi.mock('~/stores/taxon', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/stores/taxon')>()),
  lookupTaxon: taxa.lookupTaxon,
}));

const GULL = {
  key: 9,
  species: 'Larus argentatus',
  speciesKey: 5,
  eventDate: '2024-05-06T10:00:00',
  basisOfRecord: 'HUMAN_OBSERVATION',
  recordedBy: 'Ann|Bo',
  coordinateUncertaintyInMeters: 10,
  datasetName: 'iNaturalist research-grade observations',
} as Occurrence;

describe('shareRecord', () => {
  it('names the record, its scientific name under a common one, and lists the details it has', () => {
    const record = shareRecord(GULL, 'european herring gull', null);
    expect(record).toMatchObject({
      name: 'European herring gull',
      isScientific: false,
      scientificName: 'Larus argentatus',
    });
    expect(record.details.map((detail) => detail.label)).toEqual(['Date', 'Type', 'Recorded by', 'Accuracy', 'Source']);
    expect(record.details[2]!.value).toBe('Ann, Bo');
  });

  it('falls back to the scientific name, and leaves out details the record lacks', () => {
    const record = shareRecord({ key: 1, publisher: 'A museum' } as Occurrence, undefined, null);
    expect(record).toMatchObject({ name: 'Unnamed record', isScientific: true });
    expect(record.details).toEqual([
      { label: 'Type', value: 'Unknown' },
      { label: 'Source', value: 'A museum' },
    ]);
    expect(shareRecord({ key: 1 } as Occurrence, undefined, null).details).toHaveLength(1);
  });
});

describe('loadShareRecord', () => {
  it("loads the record and its species' common name, and skips the name for a record named to no taxon", async () => {
    const { loadShareRecord } = await import('~/stores/share');
    gbif.getOccurrence.mockResolvedValue(GULL);
    taxa.lookupTaxon.mockResolvedValue({ key: 5, scientificName: 'Larus argentatus', commonName: 'herring gull' });
    expect(await loadShareRecord(9)).toMatchObject({ name: 'Herring gull', photo: null });
    expect(taxa.lookupTaxon).toHaveBeenCalledWith(5);

    taxa.lookupTaxon.mockClear();
    gbif.getOccurrence.mockResolvedValue({ key: 2 });
    expect(await loadShareRecord(2)).toMatchObject({ name: 'Unnamed record' });
    expect(taxa.lookupTaxon).not.toHaveBeenCalled();
  });
});
