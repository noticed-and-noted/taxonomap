// @vitest-environment jsdom
/** The share image's top species: the area they are counted in, their names, photos and what can't be loaded. */
import type { SpeciesRow } from '~/lib/species/groups';
import { loadTopSpecies, shownArea, type AreaMap } from '~/lib/share/topSpecies';

const groups = vi.hoisted(() => ({ topSpecies: vi.fn(), resolveNames: vi.fn(), photosForKeys: vi.fn() }));
vi.mock('~/lib/species/groups', () => groups);

/** A map 100 px square showing `span` degrees each way from 0, 50, linear for the test. */
const mapShowing = (span: number): AreaMap => ({
  getContainer: () => ({ clientWidth: 100, clientHeight: 100 }),
  unproject: ([left, top]) => ({ lng: (left / 100) * span, lat: 50 - (top / 100) * span }),
});

const ROWS: SpeciesRow[] = [
  { key: 1, scientificName: 'Parus major', commonName: 'great tit', records: 30 },
  { key: 2, scientificName: 'Turdus merula', records: 20 },
  { key: 3, scientificName: 'Species 3', records: 10, unnamed: true },
];
const inatPhoto = (photoId: number, host = 'inaturalist-open-data.s3.amazonaws.com') => ({
  source: 'inat' as const,
  photoId,
  url: `https://${host}/photos/${photoId}/original.jpg`,
  licence: 'CC-BY' as const,
  creator: 'Sam',
});

let decode = vi.fn(async () => {});

beforeEach(() => {
  decode = vi.fn(async () => {});
  HTMLImageElement.prototype.decode = () => decode();
  groups.topSpecies.mockResolvedValue(ROWS);
  groups.resolveNames.mockResolvedValue(new Map([[3, 'Rana temporaria']]));
  groups.photosForKeys.mockResolvedValue({
    images: new Map([
      [1, inatPhoto(1)],
      [2, inatPhoto(2, 'static.inaturalist.org')],
    ]),
    names: new Map(),
    commonNames: new Map([[2, 'common blackbird']]),
  });
});

describe('shownArea', () => {
  it('is the part of the map beside the panel, or the whole world', () => {
    expect(shownArea(mapShowing(10), { across: 0.5, down: 1 })).toBe(
      'POLYGON((0 40,2.5 40,5 40,5 50,2.5 50,0 50,0 40))',
    );
    expect(shownArea(mapShowing(10), { across: 1, down: 0.5 })).toBe('POLYGON((0 45,5 45,10 45,10 50,5 50,0 50,0 45))');
    expect(shownArea(mapShowing(400), { across: 1, down: 1 })).toBeUndefined();
  });

  it('keeps every edge of a wide area under 180°, which GBIF would take the short way round', () => {
    expect(shownArea(mapShowing(300), { across: 1, down: 0.1 })).toBe(
      'MULTIPOLYGON(((0 20,150 20,180 20,180 50,150 50,0 50,0 20)),((-180 20,-60 20,-60 50,-180 50,-180 20)))',
    );
  });
});

describe('loadTopSpecies', () => {
  const load = () => loadTopSpecies({ geometry: 'area' }, new AbortController().signal);

  it('names each species, with a photo only where the host lets a canvas keep it', async () => {
    const [tit, blackbird, frog] = await load();
    expect(groups.topSpecies.mock.calls[0]![1]).toMatchObject({ limit: 5 });
    expect(tit).toMatchObject({ name: 'Great tit', isScientific: false, records: 30 });
    expect(tit!.photo).toMatchObject({ licence: 'CC-BY', creator: 'Sam' });
    expect(tit!.photo!.element.crossOrigin).toBe('anonymous');
    expect(tit!.photo!.element.src).toContain('/large.jpg');
    expect(blackbird).toMatchObject({ name: 'Common blackbird', photo: null });
    expect(frog).toMatchObject({ name: 'Rana temporaria', isScientific: true, photo: null });
  });

  it("loads a photo from GBIF's image cache through our own domain, where a canvas can keep it", async () => {
    const gbifPhoto = { occurrenceKey: 7, datasetKey: 'd', licence: 'CC-BY' as const, url: 'https://x.test/p.jpg' };
    groups.photosForKeys.mockResolvedValueOnce({
      images: new Map([[1, gbifPhoto]]),
      names: new Map(),
      commonNames: new Map(),
    });
    const { element } = (await load())[0]!.photo!;
    expect(new URL(element.src).pathname).toMatch(/^\/gbif-image\/800x\/occurrence\/7\/media\/[0-9a-f]{32}$/);
    expect(element.crossOrigin).toBeNull();
  });

  it('credits the rights holder when a photo names no creator', async () => {
    groups.photosForKeys.mockResolvedValueOnce({
      images: new Map([[1, { ...inatPhoto(1), creator: undefined, rightsHolder: 'Museum' }]]),
      names: new Map(),
      commonNames: new Map(),
    });
    expect((await load())[0]!.photo).toMatchObject({ creator: 'Museum' });
  });

  it('does without a photo that will not load, or any when the lookup fails', async () => {
    decode.mockRejectedValueOnce(new Error('broken'));
    expect((await load())[0]!.photo).toBeNull();
    groups.photosForKeys.mockRejectedValueOnce(new Error('down'));
    expect((await load()).map((species) => species.photo)).toEqual([null, null, null]);
  });
});
