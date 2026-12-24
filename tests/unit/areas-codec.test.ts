/** Areas in the page's address. */
import { decodeAreas, encodeAreas, tidyName } from '~/lib/areas/codec';
import type { MapArea } from '~/lib/areas/model';

const AREAS: MapArea[] = [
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
];

it('reads back what it writes, awkward names included', () => {
  const text = encodeAreas(AREAS);
  expect(text).not.toMatch(/[,(]/);
  expect(decodeAreas(text)).toEqual(AREAS);
});

it('leaves out what it can’t read or analyse', () => {
  const [good] = encodeAreas(AREAS).split('*');
  const bad = [
    '',
    'p_1.2.3_Odd number',
    'p_!.2_Not numbers',
    'x_1.2.3.4.5.6_No such kind',
    'c_1.2_Short circle',
    'p_1.2.3.4_Two corners',
    `${good!.split('_').slice(0, 2).join('_')}_`,
    `p_${Array.from({ length: 200 }, () => '1').join('.')}_Too many`,
  ];
  expect(decodeAreas([...bad, good].join('*'))).toEqual([AREAS[0]]);
});

it('takes five areas at most', () => {
  expect(decodeAreas(Array.from({ length: 7 }, () => encodeAreas([AREAS[1]!])).join('*'))).toHaveLength(5);
});

it('tidies names to one short line without the separator', () => {
  expect(tidyName('  a*b \n c ')).toBe('ab c');
  expect(tidyName('x'.repeat(60))).toHaveLength(40);
});
