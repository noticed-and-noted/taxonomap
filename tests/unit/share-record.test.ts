// @vitest-environment jsdom
/** The share image's record panel: what it says about the record open in Explore's list, and how it loads it. */
import type { Occurrence } from '~/lib/gbif';
import { shareRecord, withPhotoFocus } from '~/lib/share/record';

const gbif = vi.hoisted(() => ({ getOccurrence: vi.fn(), getOrganization: vi.fn() }));
vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
  getOccurrence: gbif.getOccurrence,
  getOrganization: gbif.getOrganization,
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
  publishingOrgKey: 'org-1',
} as Occurrence;

describe('shareRecord', () => {
  it('names the record, its scientific name under a common one, and lists the details it has', () => {
    const record = shareRecord(GULL, { commonName: 'european herring gull', publisher: 'iNaturalist.org' }, null);
    expect(record).toMatchObject({
      name: 'European herring gull',
      isScientific: false,
      scientificName: 'Larus argentatus',
    });
    expect(record.details.map((detail) => detail.label)).toEqual([
      'Date',
      'Type',
      'Recorded by',
      'Accuracy',
      'Publisher',
      'Source',
    ]);
    expect(record.details[2]!.value).toBe('Ann, Bo');
  });

  it('falls back to the scientific name, and leaves out details the record lacks or a specimen has no use for', () => {
    const record = shareRecord(
      { key: 1, publisher: 'A museum', coordinateUncertaintyInMeters: 10 } as Occurrence,
      {},
      null,
    );
    expect(record).toMatchObject({ name: 'Unnamed record', isScientific: true });
    expect(record.details).toEqual([
      { label: 'Type', value: 'Unknown' },
      { label: 'Source', value: 'A museum' },
    ]);
    expect(shareRecord({ key: 1 } as Occurrence, {}, null).details).toHaveLength(1);
  });
});

describe('withPhotoFocus', () => {
  it('crops the photo where the viewer framed it, and leaves a record with no photo as it is', () => {
    const focus = { across: 0.2, down: 0.8 };
    const photo = { element: new Image(), licence: 'CC BY' };
    expect(withPhotoFocus(shareRecord(GULL, {}, photo), focus).photo).toEqual({ ...photo, focus });

    const withoutPhoto = shareRecord(GULL, {}, null);
    expect(withPhotoFocus(withoutPhoto, focus)).toBe(withoutPhoto);
  });
});

describe('loadShareRecord', () => {
  it("loads the record and its species' common name, and skips the name for a record named to no taxon", async () => {
    const { loadShareRecord } = await import('~/stores/share');
    gbif.getOccurrence.mockResolvedValue(GULL);
    gbif.getOrganization.mockResolvedValue({ title: 'iNaturalist.org' });
    taxa.lookupTaxon.mockResolvedValue({ key: 5, scientificName: 'Larus argentatus', commonName: 'herring gull' });
    const record = await loadShareRecord(9);
    expect(record).toMatchObject({ name: 'Herring gull', photo: null });
    expect(record.details).toContainEqual({ label: 'Publisher', value: 'iNaturalist.org' });

    gbif.getOrganization.mockRejectedValueOnce(new Error('GBIF is down'));
    const withoutPublisher = await loadShareRecord(9);
    expect(withoutPublisher.details.map((detail) => detail.label)).not.toContain('Publisher');
    expect(taxa.lookupTaxon).toHaveBeenCalledWith(5);

    taxa.lookupTaxon.mockClear();
    gbif.getOccurrence.mockResolvedValue({ key: 2 });
    expect(await loadShareRecord(2)).toMatchObject({ name: 'Unnamed record' });
    expect(taxa.lookupTaxon).not.toHaveBeenCalled();
  });
});
