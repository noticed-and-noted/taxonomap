import type { TreeNodeRow } from '~/lib/data/types';
import { buildTree, findNode } from '~/lib/tree/model';
import { singularOf } from '~/lib/tree/ranks';
import { treeStats } from '~/lib/tree/stats';

const rows: TreeNodeRow[] = [
  { k: 1, n: 'Animalia', r: 'K', o: 100, s: 10, c: 'Animals' },
  { k: 6, n: 'Plantae', r: 'K', o: 50, s: 5 },
  { k: 44, n: 'Chordata', r: 'P', o: 90, s: 8, p: 1 },
  { k: 212, n: 'Aves', r: 'C', o: 80, s: 2, p: 44 },
  { k: 359, n: 'Mammalia', r: 'C', o: 10, s: 6, p: 44 },
];

describe('treeStats', () => {
  const root = buildTree(rows);

  it('gives a group’s records against its parent, its species by what they fall into, and its biggest sub-group', () => {
    const [records, species, biggest] = treeStats(findNode(root, 44)!, 'records');
    expect(records).toEqual({ label: 'Records', value: '90', detail: '90% of Animals' });
    expect(species).toEqual({ label: 'Species', value: '8', detail: 'in 2 classes' });
    expect(biggest).toEqual({ label: 'Biggest', labelMore: ' class', value: 'Aves', detail: '89% of records' });
  });

  it('picks the biggest sub-group by the metric the tree is sized by', () => {
    const [, , biggest] = treeStats(findNode(root, 44)!, 'species');
    expect(biggest).toEqual({ label: 'Biggest', labelMore: ' class', value: 'Mammalia', detail: '75% of species' });
  });

  it('leaves out what a group without a parent or sub-groups lacks', () => {
    const [, , rootBiggest] = treeStats(root, 'records');
    expect(rootBiggest?.value).toBe('Animals');
    const [records, species, biggest] = treeStats(findNode(root, 212)!, 'records');
    expect(records?.detail).toBe('89% of Chordata');
    expect(species).toEqual({ label: 'Species', value: '2' });
    expect(biggest).toEqual({ label: 'Biggest', labelMore: ' order', value: 'Not loaded' });
    expect(treeStats(root, 'records')[0]).toEqual({ label: 'Records', value: '150' });
  });

  it('waits for sub-groups that are loading, and says when a group really has none', () => {
    const birds = findNode(buildTree(rows), 212)!;
    expect(treeStats(birds, 'records', true)[2]?.value).toBeNull();
    birds.loaded = true;
    birds.children = [];
    expect(treeStats(birds, 'records')[2]).toEqual({ label: 'Biggest group', value: 'None listed' });
  });

  it('gives a species its records and its place in its genus', () => {
    const genus = buildTree([
      { k: 1, n: 'Animalia', r: 'K', o: 100, s: 3 },
      { k: 2, n: 'Corvus', r: 'G', o: 100, s: 3, p: 1 },
      ...[60, 30, 10, 5].map((records, index) => ({
        k: 10 + index,
        n: `Corvus ${index}`,
        r: 'S' as const,
        o: records,
        s: 1,
        p: 2,
      })),
    ]);
    const cellsOf = (key: number) => treeStats(findNode(genus, key)!, 'records');
    expect(cellsOf(10)).toHaveLength(2);
    expect(cellsOf(10)[1]).toEqual({ label: 'Rank in genus', value: '1st', detail: 'of 4 species' });
    expect([11, 12, 13].map((key) => cellsOf(key)[1]?.value)).toEqual(['2nd', '3rd', '4th']);
    const { parent: _genus, ...alone } = findNode(genus, 10)!;
    expect(treeStats(alone, 'records')[1]).toEqual({ label: 'Rank in genus', value: '1st', detail: 'of 1 species' });
  });

  it('names a rank in the singular', () => {
    expect(singularOf('F')).toBe('family');
  });
});
