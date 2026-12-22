/** What the tree's charts, path bar and notice are drawn from. */
import type { TreeNodeRow } from '~/lib/data/types';
import type { NameUsage } from '~/lib/gbif';
import { DESKTOP_BLOCKS, layoutBlocks, PHONE_BLOCKS, type TreeBlock } from '~/lib/tree/blocks';
import { colourOf, contrast, inkOn, tintOf } from '~/lib/tree/colours';
import { foldGroups, groupTotal, shareOfParent, shareTogether, sortGroups } from '~/lib/tree/groups';
import { buildTree, findNode, type TreeNode } from '~/lib/tree/model';
import { shownWithinNotice } from '~/lib/tree/notice';
import { foldPath, pathSteps } from '~/lib/tree/path';
import { linesIn } from '~/lib/tree/label-fit';
import { smallerGroups } from '~/lib/tree/ranks';

const ANIMALS = 1;
const CHORDATES = 44;
const PHONE = { width: 376, height: 524 };
const HALF_SHEET = { width: 376, height: 230 };
const DESKTOP = { width: 984, height: 772 };
const TAP_WIDTH = 60;
const TAP_HEIGHT = 44;

/** Animals hold 900 records, 100 of them under no phylum; chordates' classes tail off from one big one. */
const rows: TreeNodeRow[] = [
  { k: ANIMALS, n: 'Animalia', r: 'K', o: 900, s: 90, c: 'Animals' },
  { k: 6, n: 'Plantae', r: 'K', o: 300, s: 200, c: 'Plants' },
  { k: 5, n: 'Fungi', r: 'K', o: 2, s: 9 },
  { k: 7, n: 'Protozoa', r: 'K', o: 1, s: 1 },
  { k: CHORDATES, n: 'Chordata', r: 'P', o: 600, s: 30, p: ANIMALS },
  { k: 54, n: 'Arthropoda', r: 'P', o: 200, s: 60, p: ANIMALS },
  ...[400, 80, 60, 30, 10, 8, 5, 4, 2, 1].map((records, index): TreeNodeRow => ({
    k: 100 + index,
    n: `Class${index}`,
    r: 'C',
    o: records,
    s: index,
    p: CHORDATES,
  })),
];
const root = buildTree(rows);
const at = (key: number) => findNode(root, key)!;
const names = (nodes: readonly TreeNode[] | undefined) => nodes?.map((node) => node.name);

/** A bare node outside the baked tree. */
const nodeWith = (fields: Partial<TreeNode>): TreeNode => ({
  key: 999,
  name: 'Bare',
  rank: 'K',
  records: 1,
  species: 1,
  children: [],
  loaded: true,
  kingdom: '',
  ...fields,
});

describe('group totals and shares', () => {
  it('counts a group by its own total, or its sub-groups’ when they come to more', () => {
    expect(groupTotal(at(ANIMALS), 'records')).toBe(900);
    expect(groupTotal(nodeWith({ records: 1, children: [at(5)] }), 'records')).toBe(2);
    expect(shareOfParent(at(CHORDATES), 'records')).toBeCloseTo(600 / 900);
    expect(shareOfParent(root, 'records')).toBe(0);
    expect(shareTogether([at(5), at(7)], 'records', 300)).toBeCloseTo(0.01);
    expect(shareTogether([at(5)], 'records', 0)).toBe(0);
  });

  it('folds the smallest away, but never just one while there is room', () => {
    const chordates = foldGroups(at(CHORDATES), 'records', 4, 0.01);
    expect(names(chordates.shown)).toEqual(['Class0', 'Class1', 'Class2', 'Class3']);
    expect(chordates.rest).toHaveLength(6);
    expect(foldGroups(at(ANIMALS), 'records', 4, 0.3).rest).toEqual([]);
    expect(foldGroups(nodeWith({ records: 0 }), 'records', 4, 0.1)).toEqual({ shown: [], rest: [] });
    const evenGroups = nodeWith({ records: 1e6, children: [at(5), at(6), at(7)] });
    expect(names(foldGroups(evenGroups, 'records', 2, 0.5).shown)).toEqual(['Plantae', 'Fungi']);
  });

  it('sorts by a count or by name, either way', () => {
    const kingdoms = root.children!;
    expect(names(sortGroups(kingdoms, { field: 'species', isDescending: true }))?.[0]).toBe('Plantae');
    expect(names(sortGroups(kingdoms, { field: 'records', isDescending: false }))?.[0]).toBe('Protozoa');
    expect(names(sortGroups(kingdoms, { field: 'name', isDescending: false }))).toEqual([
      'Animalia',
      'Fungi',
      'Plantae',
      'Protozoa',
    ]);
  });
});

describe('layoutBlocks', () => {
  const isTappable = ({ width, height }: TreeBlock) => width >= TAP_WIDTH && height >= TAP_HEIGHT;

  it('opens the top level’s big blocks, and leaves none too small to tap', () => {
    const blocks = layoutBlocks(root, 'records', PHONE, PHONE_BLOCKS);
    expect(blocks.find((block) => block.node.key === ANIMALS)?.isOpen).toBe(true);
    expect(blocks.filter((block) => block.depth > 0).map((block) => block.node.name)).toContain('Chordata');
    expect(blocks.every(isTappable)).toBe(true);
  });

  it('puts the groups too small to draw in a strip along the foot when they outweigh the last block', () => {
    const blocks = layoutBlocks(at(CHORDATES), 'species', HALF_SHEET, PHONE_BLOCKS);
    const strip = blocks.at(-1)!;
    expect(strip.rest?.length).toBeGreaterThan(1);
    expect(strip.width).toBe(HALF_SHEET.width);
    expect(strip.top + strip.height).toBe(HALF_SHEET.height);
    expect(blocks.every(isTappable)).toBe(true);
    const drawnCount = blocks.length - 1 + strip.rest!.length;
    expect(drawnCount).toBe(at(CHORDATES).children!.length);
  });

  it('opens several levels on desktop, each inside the last, with the small groups in a strip along the foot', () => {
    const blocks = layoutBlocks(root, 'records', DESKTOP, DESKTOP_BLOCKS);
    const byKey = (key: number) => blocks.find((block) => block.node.key === key && !block.rest)!;
    expect(byKey(CHORDATES)).toMatchObject({ depth: 1, isOpen: true });
    const inner = byKey(100);
    expect(inner.depth).toBe(2);
    expect(inner.left).toBeGreaterThan(byKey(CHORDATES).left);
    expect(inner.left + inner.width).toBeLessThan(byKey(CHORDATES).left + byKey(CHORDATES).width);

    const family = layoutBlocks(at(CHORDATES), 'records', DESKTOP, { ...DESKTOP_BLOCKS, minShare: 0.02 });
    expect(family.at(-1)).toMatchObject({ width: DESKTOP.width, height: TAP_HEIGHT });
    expect(family.at(-1)!.rest!.length).toBeGreaterThan(1);
  });

  it('leaves out a desktop block that can’t hold its name whole, but never draws nothing for a long one', () => {
    const longName = 'Pneumonoultramicroscopicsilicovolcanoconiosis';
    const groupOf = (records: number[], name: string) =>
      nodeWith({
        records: 100,
        children: records.map((count, index) => nodeWith({ key: index, name: index ? name : 'Big', records: count })),
      });
    const small = layoutBlocks(groupOf([90, 5, 5], longName), 'records', { width: 300, height: 300 }, DESKTOP_BLOCKS);
    expect(small.map((block) => block.rest?.length ?? block.node.name)).toEqual(['Big', 2]);
    const alone = nodeWith({ records: 9, children: [nodeWith({ key: 1, name: longName, records: 9 })] });
    expect(layoutBlocks(alone, 'records', { width: 200, height: 200 }, DESKTOP_BLOCKS)).toHaveLength(1);
  });

  it('leaves a desktop block closed when a name inside it can’t be shown whole', () => {
    const longName = 'Pneumonoultramicroscopicsilicovolcanoconiosis';
    const inner = nodeWith({ key: 2, name: longName, records: 9 });
    const outer = nodeWith({ key: 1, name: 'Big', records: 9, children: [inner] });
    const chart = nodeWith({ rank: 'ROOT', records: 9, children: [outer] });
    const blocks = layoutBlocks(chart, 'records', { width: 220, height: 220 }, DESKTOP_BLOCKS);
    expect(blocks.map((block) => block.node.name)).toEqual(['Big']);
  });

  it('draws nothing in a box with no room, or for a group with nothing in it', () => {
    expect(layoutBlocks(at(CHORDATES), 'records', { width: 40, height: 40 }, PHONE_BLOCKS)).toEqual([]);
    expect(layoutBlocks(nodeWith({ records: 0 }), 'records', PHONE, PHONE_BLOCKS)).toEqual([]);
    const uncounted = nodeWith({ records: 0, children: [nodeWith({ records: 0 })] });
    expect(layoutBlocks(uncounted, 'records', PHONE, PHONE_BLOCKS)).toHaveLength(1);
  });
});

it('wraps a name to a width, and gives up on a word too long for it', () => {
  expect(linesIn('New World Sparrows', 80, 14)).toBe(2);
  expect(linesIn('Pneumonoultramicroscopic', 80, 14)).toBeNull();
});

describe('fills', () => {
  it('reads on every kingdom’s colour and its tint', () => {
    const kingdoms = ['Animalia', 'Plantae', 'Fungi', 'Bacteria', 'Archaea', 'Protozoa', 'Chromista', 'Viruses', ''];
    const colours = kingdoms.map((kingdom) => colourOf(nodeWith({ kingdom })));
    for (const fill of colours.flatMap((colour) => [0, 1, 2, 3, 4].map((depth) => tintOf(colour, depth)))) {
      expect(contrast(fill, inkOn(fill))).toBeGreaterThanOrEqual(4.5);
    }
    expect(inkOn('#ffffff')).not.toBe(inkOn('#000000'));
  });
});

describe('the path bar', () => {
  const family = nodeWith({ key: 5235, name: 'Corvidae', rank: 'F', common: 'Crows', parent: at(100) });
  const genus = nodeWith({ key: 2482468, name: 'Corvus', rank: 'G', common: 'Crows', parent: family });

  it('gives a group its scientific name when the next one has the same English name', () => {
    const steps = pathSteps(genus);
    expect(steps.at(-2)).toMatchObject({ label: 'Corvidae', isScientific: true });
    expect(steps.at(-1)).toMatchObject({ label: 'Crows', isScientific: false });
    expect(steps[0]).toMatchObject({ label: 'Life', isScientific: false });
  });

  it('folds the middle of a long path', () => {
    const { before, after } = foldPath(pathSteps(genus));
    expect([...before, ...after].map((step) => step.label)).toEqual(['Life', 'Corvidae', 'Crows']);
    expect(foldPath(pathSteps(genus), 900).after).toEqual([]);
    expect(foldPath(pathSteps(at(CHORDATES)))).toMatchObject({ after: [], before: { length: 3 } });
  });
});

describe('shownWithinNotice', () => {
  const usage = (fields: Partial<NameUsage>) => ({ scientificName: 'Vulpes', ...fields }) as NameUsage;

  it('says what the taxon asked for is, by its best name', () => {
    const fox = usage({ rank: 'SUBSPECIES', vernacularName: 'kenai Red Fox' });
    expect(shownWithinNotice(fox, at(5))).toBe('Kenai Red Fox is a subspecies, so it’s shown within Fungi.');
    const infraorder = usage({ rank: 'INFRAORDER', canonicalName: 'Cetacea' });
    expect(shownWithinNotice(infraorder, at(ANIMALS))).toBe('Cetacea is an infraorder, so it’s shown within Animals.');
    expect(shownWithinNotice(usage({ rank: 'GENUS' }), at(5))).toBe(
      'The tree doesn’t list Vulpes, so it’s shown within Fungi.',
    );
    expect(shownWithinNotice(undefined, at(5))).toBe('The tree doesn’t list that group, so it’s shown within Fungi.');
  });
});

describe('smallerGroups', () => {
  it('counts what a chart leaves out, in the singular for one', () => {
    expect(smallerGroups([at(100), at(101)])).toBe('2 smaller classes');
    expect(smallerGroups([at(100)])).toBe('1 smaller class');
  });
});
