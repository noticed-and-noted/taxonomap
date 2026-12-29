// @vitest-environment jsdom
/** The dots' colours by records, zoom and theme, where MapLibre draws them. */
import { dotColour, dotColours, dotOpacities, dotOpacity, dotStyle } from '~/lib/map/dotColours';
import { setTheme } from '~/lib/theme';

type Step = [string, unknown, unknown, ...unknown[]];

const EVERY = { name: 'all', share: 1 };

/** What a dot gets from a `match` on its tile's zoom that holds a `step` over its records. */
function valueOf(expression: unknown, { total, zoom }: { total: number; zoom: number }): unknown {
  const [, , ...branches] = expression as [string, unknown, ...unknown[]];
  const place = branches.findIndex((branch, index) => index % 2 === 0 && branch === zoom);
  const [, , first, ...steps] = (place < 0 ? branches.at(-1) : branches[place + 1]) as Step;
  const passed = steps.findLastIndex((step, index) => index % 2 === 0 && (step as number) <= total);
  return passed < 0 ? first : steps[passed + 1];
}

/** How light a colour looks, roughly. */
const lightnessOf = (colour: string) => {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
  return red! * 0.3 + green! * 0.6 + blue! * 0.1;
};

afterEach(() => setTheme('dark'));

it('goes from dark to light on black, and from light to dark on paper', () => {
  const rises = (colours: string[]) =>
    colours.slice(1).map((colour, index) => lightnessOf(colour) > lightnessOf(colours[index]!));
  setTheme('dark');
  expect(rises(dotColours(EVERY, 5))).toEqual(Array(6).fill(true));
  setTheme('light');
  expect(rises(dotColours(EVERY, 5))).toEqual(Array(6).fill(false));
});

it('draws in a theme asked for, whatever the page’s', () => {
  setTheme('dark');
  expect(dotColours({ ...EVERY, theme: 'light' }, 5)).not.toEqual(dotColours(EVERY, 5));
  expect(dotColours({ ...EVERY, theme: 'dark' }, 5)).toEqual(dotColours(EVERY, 5));
});

it('colours a dot by the steps of its own tile’s zoom', () => {
  const colour = dotColour(EVERY);
  expect(valueOf(colour, { total: 1, zoom: 12 })).toBe(dotColours(EVERY, 12)[0]);
  expect(valueOf(colour, { total: 600, zoom: 12 })).toBe(dotColours(EVERY, 12)[3]);
  expect(valueOf(colour, { total: 600, zoom: 8 })).toBe(dotColours(EVERY, 8)[5]);
  expect(dotStyle(EVERY, 8)(600)).toEqual({ colour: dotColours(EVERY, 8)[5], opacity: 1 });
});

it('gives a group a colour of its own', () => {
  expect(dotColours({ ...EVERY, name: 'birds' }, 5)[3]).not.toBe(dotColours(EVERY, 5)[3]);
});

it('fades shared dots with few records on paper only, and no exact place', () => {
  setTheme('light');
  expect(valueOf(dotOpacity(EVERY), { total: 1, zoom: 5 })).toBeLessThan(1);
  expect(valueOf(dotOpacity(EVERY), { total: 200_000, zoom: 5 })).toBe(1);
  expect(valueOf(dotOpacity(EVERY), { total: 1, zoom: 12 })).toBe(1);
  setTheme('dark');
  expect(new Set(dotOpacities(5))).toEqual(new Set([1]));
});
