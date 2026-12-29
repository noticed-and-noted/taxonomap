/** Areas and lines in the page's address. */
import { decodeItems, encodeItems, tidyName } from '~/lib/areas/codec';
import type { MapItem } from '~/lib/areas/model';

const ITEMS: MapItem[] = [
  {
    name: 'Exe_estuary',
    shape: {
      kind: 'polygon',
      corners: [
        [-3.5, 50.6],
        [-3.1234, 50.6],
        [-3.1, 50.9001],
      ],
    },
  },
  { name: 'Área B', shape: { kind: 'circle', centre: [179.5, -12.25], radiusKm: 12.34 } },
  {
    name: 'Walk',
    shape: {
      kind: 'line',
      corners: [
        [-0.5, 53.2],
        [-0.4, 53.3],
      ],
    },
  },
];

it('reads back what it writes, awkward names included', () => {
  const text = encodeItems(ITEMS);
  expect(text).not.toMatch(/[,(]/);
  expect(decodeItems(text)).toEqual(ITEMS);
});

it('leaves out what it can’t read or analyse', () => {
  const [good] = encodeItems(ITEMS).split('*');
  const bad = [
    '',
    'p_1.2.3_Odd number',
    'p_!.2_Not numbers',
    'x_1.2.3.4.5.6_No such kind',
    'c_1.2_Short circle',
    'l_1.2_One place',
    'p_1.2.3.4_Two corners',
    `${good!.split('_').slice(0, 2).join('_')}_`,
    `p_${Array.from({ length: 200 }, () => '1').join('.')}_Too many`,
  ];
  expect(decodeItems([...bad, good].join('*'))).toEqual([ITEMS[0]]);
});

it('takes five areas and five lines at most', () => {
  const [, circle, line] = ITEMS;
  const crowded = Array.from({ length: 7 }, () => encodeItems([circle!, line!])).join('*');
  expect(decodeItems(crowded).map(({ shape }) => shape.kind)).toEqual(
    Array.from({ length: 5 }, () => ['circle', 'line']).flat(),
  );
});

it('tidies names to one short line without the separator', () => {
  expect(tidyName('  a*b \n c ')).toBe('ab c');
  expect(tidyName('x'.repeat(60))).toHaveLength(40);
});
