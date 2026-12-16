import type { TreeNodeRow } from '~/lib/data/types';
import { buildTree, findNode, type TreeNode } from '~/lib/tree/model';
import { colourOf } from '~/lib/tree/colours';
import { countLine, listedRanks, listNoun, pluralOf, rankSteps } from '~/lib/tree/ranks';

const rows: TreeNodeRow[] = [
  { k: 1, n: 'Animalia', r: 'K', o: 100, s: 10, c: 'Animals' },
  { k: 6, n: 'Plantae', r: 'K', o: 50, s: 5 },
  { k: 44, n: 'Chordata', r: 'P', o: 90, s: 8, p: 1 },
  { k: 212, n: 'Aves', r: 'C', o: 80, s: 6, p: 44 },
  { k: 359, n: 'Mammalia', r: 'C', o: 5, s: 1, p: 44 },
  { k: 729, n: 'Passeriformes', r: 'O', o: 60, s: 4, p: 212 },
  // An order GBIF files straight under the phylum, with no class.
  { k: 801, n: 'Unplacedformes', r: 'O', o: 2, s: 1, p: 44 },
];

describe('tree ranks', () => {
  const root = buildTree(rows);
  const statesOf = (key: number) => rankSteps(findNode(root, key)!).map((step) => `${step.rank}:${step.state}`);

  it('marks the kingdom current at the root and every deeper rank out of reach', () => {
    expect(statesOf(0)).toEqual([
      'K:current',
      'P:disabled',
      'C:disabled',
      'O:disabled',
      'F:disabled',
      'G:disabled',
      'S:disabled',
    ]);
  });

  it('marks both ranks of a mixed list current, with the ranks above it leading back', () => {
    const steps = rankSteps(findNode(root, 44)!);
    expect(steps.slice(0, 4).map((step) => step.state)).toEqual(['passed', 'passed', 'current', 'current']);
    expect(steps[1]?.lister?.name).toBe('Animalia');
  });

  it('treats an order still loading as listing families', () => {
    expect(statesOf(729).slice(3, 5)).toEqual(['O:passed', 'F:current']);
  });

  it('counts a list by rank, mixed ranks biggest first, and while filtered', () => {
    const phylumChildren = findNode(root, 44)!.children!;
    expect(countLine(root.children!)).toBe('2 kingdoms');
    expect(countLine(phylumChildren)).toBe('2 classes, 1 order');
    expect(countLine(findNode(root, 212)!.children!, 0)).toBe('0 of 1 order');
    expect(countLine(phylumChildren, 1)).toBe('1 of 3 groups');
  });

  it('names a list by its rank, or as groups when mixed', () => {
    expect(listNoun(root.children!)).toBe('kingdoms');
    expect(listNoun(findNode(root, 44)!.children!)).toBe('groups');
  });

  it('has no rank to list under a species', () => {
    const species: TreeNode = {
      key: 9,
      name: 'Erithacus rubecula',
      rank: 'S',
      records: 1,
      species: 1,
      loaded: true,
      kingdom: '',
    };
    expect(listedRanks(species).size).toBe(0);
  });

  it('pluralises a rank', () => {
    expect(pluralOf('F')).toBe('families');
  });

  it('colours a node by its kingdom, with a fallback for the unplaced', () => {
    expect(colourOf(findNode(root, 212)!)).toBe('#E69F00');
    expect(colourOf(root)).toBe('#8a9a90');
  });
});
