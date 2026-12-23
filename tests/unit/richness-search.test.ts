/** Naming and finding species groups. */
import type { TreeSnapshot } from '~/lib/data/types';
import { englishNames, nameOf, searchGroups } from '~/lib/richness/groupSearch';
import { GROUPS } from './helpers/group-maps';

const node = { k: 1, o: 1, s: 1 };
const TREE = {
  nodes: [
    // Ranked differently here, as Squamata is.
    { ...node, n: 'Strigiformes', r: 'C', c: 'owls' },
    // Shares its name with a genus.
    { ...node, n: 'Parus', r: 'O', c: 'something else' },
    { ...node, n: 'Animalia', r: 'K' },
  ],
} as TreeSnapshot;
const NAMES = englishNames(TREE);
const titles = (text: string) => searchGroups(GROUPS, NAMES, text).map(({ title }) => title);

it('names a group in English where it can, with its scientific name and rank', () => {
  expect(nameOf(GROUPS, NAMES, 4)).toEqual({ group: 4, title: 'Owls', detail: 'Strigiformes, order', species: 12 });
  expect(nameOf(GROUPS, NAMES, 5)).toMatchObject({ title: 'Paridae', detail: 'Paridae, family' });
  expect(nameOf(GROUPS, NAMES, 0)).toMatchObject({ title: 'All life', detail: '' });
});

it('knows the familiar groups without a tree', () => {
  expect(nameOf(GROUPS, englishNames(null), 3).title).toBe('Birds');
});

describe('searchGroups', () => {
  it('offers the familiar groups before anything is typed', () => {
    expect(titles(' ')).toEqual(['All life', 'Birds', 'Beetles']);
  });

  it('matches scientific and English names, larger groups first', () => {
    expect(titles('par')).toEqual(['Paridae', 'Parus']);
    expect(titles('OWL')).toEqual(['Owls']);
  });

  it('puts names that start with the text before ones with a later word that does', () => {
    expect(titles('life')).toEqual(['All life']);
    expect(titles('l')).toEqual(['All life']);
    expect(titles('nothing')).toEqual([]);
  });
});
