/** GIS mode's layers: in the address, reordered, named, and which group the panel rates. */
import { DEFAULT_DOTS, decodeDots, encodeDots } from '~/lib/gis/dotsLayer';
import { layerTitle, groupTitleIn, offeredLayers } from '~/lib/gis/layerNames';
import {
  decodeLayers,
  DEFAULT_LAYERS,
  encodeLayers,
  ratedGroup,
  showingOnly,
  subjectName,
  tableGroups,
  withLayer,
  withLayerMoved,
  type MapLayer,
} from '~/lib/gis/layers';
import { GROUPS, INDEX } from './helpers/group-maps';

const RECORDS = { kind: 'records' } as const;
const TITS = 'Paridae.family.Aves';
const namesOf = (layers: readonly MapLayer[]) => layers.map(({ subject }) => subjectName(subject));

describe('the address', () => {
  it('reads back what it writes', () => {
    const text = encodeLayers(DEFAULT_LAYERS);
    expect(text).toBe('Aves.class.Chordata_90*life~_90*records~_90');
    expect(decodeLayers(text)).toEqual(DEFAULT_LAYERS);
  });

  it('leaves out layers it can’t read, and ones it already has', () => {
    const text = 'nonsense*life_90*life~_50*not.a.group.at.all_90*records_05*records_101*records_40';
    expect(decodeLayers(text)).toEqual([
      { subject: { kind: 'recorded', group: null }, isOn: true, strength: 90 },
      { subject: RECORDS, isOn: true, strength: 40 },
    ]);
    expect(decodeLayers('nonsense')).toBeUndefined();
  });
});

describe('changing layers', () => {
  it('changes one and leaves the others', () => {
    expect(withLayer(DEFAULT_LAYERS, 1, { strength: 20 }).map(({ strength }) => strength)).toEqual([90, 20, 90]);
  });

  it('moves one up or down, but not off the end', () => {
    expect(namesOf(withLayerMoved(DEFAULT_LAYERS, 0, 1))).toEqual(['life', 'Aves.class.Chordata', 'records']);
    expect(withLayerMoved(DEFAULT_LAYERS, 2, 1)).toEqual(DEFAULT_LAYERS);
  });

  it('shows one alone, adding it on top when it is new', () => {
    const records = showingOnly(DEFAULT_LAYERS, RECORDS);
    expect(records.map(({ isOn }) => isOn)).toEqual([false, false, true]);
    const tits = showingOnly(DEFAULT_LAYERS, { kind: 'recorded', group: TITS });
    expect(namesOf(tits)[0]).toBe(TITS);
    expect(tits.map(({ isOn }) => isOn)).toEqual([true, false, false, false]);
  });
});

describe('the group rated', () => {
  it('is the top one showing, else the top one listed, else all life', () => {
    expect(ratedGroup(DEFAULT_LAYERS)).toBe('Aves.class.Chordata');
    expect(ratedGroup(showingOnly(DEFAULT_LAYERS, { kind: 'recorded', group: null }))).toBeNull();
    expect(ratedGroup(showingOnly(DEFAULT_LAYERS, RECORDS))).toBe('Aves.class.Chordata');
    expect(ratedGroup([])).toBeNull();
  });

  it('comes first in the table, beside another', () => {
    expect(tableGroups(DEFAULT_LAYERS)).toEqual(['Aves.class.Chordata', null]);
    expect(tableGroups([{ subject: RECORDS, isOn: true, strength: 90 }])).toEqual([null]);
  });
});

describe('names', () => {
  const catalogue = { index: INDEX, table: GROUPS, names: new Map([['Aves', 'Birds']]) };

  it('are the groups’ own, or the link’s until the catalogue is in', () => {
    expect(groupTitleIn(catalogue, 'Aves.class.Animalia')).toBe('Birds');
    expect(groupTitleIn(undefined, 'Aves.class.Animalia')).toBe('Aves');
    expect(groupTitleIn(undefined, null)).toBe('All life');
    expect(layerTitle(catalogue, RECORDS)).toBe('Records');
    expect(layerTitle(catalogue, { kind: 'recorded', group: null })).toBe('Life');
  });

  it('offers the familiar groups and the records that aren’t layers yet', () => {
    const titles = (layers: readonly MapLayer[]) => offeredLayers(catalogue, layers).map(({ title }) => title);
    expect(titles([])).toEqual(expect.arrayContaining(['Birds', 'Number of records']));
    const birds = { kind: 'recorded', group: 'Aves.class.Animalia' } as const;
    const shown = [birds, RECORDS].map((subject) => ({ subject, isOn: true, strength: 90 }));
    expect(titles(shown)).not.toEqual(expect.arrayContaining(['Birds']));
    expect(titles(shown)).not.toContain('Number of records');
  });
});

describe('the layer of dots in the address', () => {
  it('comes back as it was', () => {
    for (const dots of [DEFAULT_DOTS, { set: 'birds', isOn: true, strength: 40 }])
      expect(decodeDots(encodeDots(dots), ['all', 'birds'])).toEqual(dots);
  });

  it('is left out when it can’t be read', () => {
    for (const text of ['', 'birds', 'birds_5', 'birds_101', 'dragons_90'])
      expect(decodeDots(text, ['all', 'birds'])).toBeUndefined();
  });
});
