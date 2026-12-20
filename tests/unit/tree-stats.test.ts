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
    expect(biggest).toEqual({ label: 'Biggest group', value: 'None listed' });
    expect(treeStats(root, 'records')[0]).toEqual({ label: 'Records', value: '150' });
  });

  it('names a rank in the singular', () => {
    expect(singularOf('F')).toBe('family');
  });
});
