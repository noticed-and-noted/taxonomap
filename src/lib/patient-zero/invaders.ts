/** The six species to play. Climates and strengths are rough, set from what each is known for and tuned for play. */
import type { Invader, InvaderId } from './types';

export const INVADERS: readonly Invader[] = [
  {
    ...{ id: 'rat', taxonKey: 2439261, english: 'Brown rat', plural: 'brown rats', scientific: 'Rattus norvegicus' },
    nickname: 'Gary',
    pitch: 'Lives anywhere, sails well, and everybody hates it.',
    needs: { coldest: -26, summer: 6, hottest: 36, rain: 250 },
    ...{ spread: 0.2, growth: 0.24, leap: 0.01, voyage: 0.8, stealth: 0.2, toughness: 0.45 },
    starts: ['shanghai', 'tianjin', 'vladivostok'],
    hunter: 'barn owls',
    fact: 'Brown rats came out of northern China and Mongolia and sailed with people to every continent but Antarctica. South Georgia got rid of its rats: it was declared rat-free in 2018, after years of dropping bait from helicopters.',
  },
  {
    ...{ id: 'starling', taxonKey: 9809229, english: 'Common starling', plural: 'starlings' },
    scientific: 'Sturnus vulgaris',
    nickname: 'Beatrix',
    pitch: 'Crosses a continent in no time, but hates being at sea.',
    needs: { coldest: -18, summer: 11, hottest: 31, rain: 350 },
    ...{ spread: 0.3, growth: 0.2, leap: 0.05, voyage: 0.5, stealth: 0.3, toughness: 0.4 },
    starts: ['rotterdam', 'london', 'gdansk'],
    hunter: 'falcons',
    fact: 'About 60 starlings were let go in New York’s Central Park in 1890. Their descendants reached the Pacific coast within about 60 years.',
  },
  {
    ...{ id: 'toad', taxonKey: 5216933, english: 'Cane toad', plural: 'cane toads', scientific: 'Rhinella marina' },
    nickname: 'Big Trevor',
    pitch: 'Poisonous and hard to kill, as long as it is warm and wet.',
    needs: { coldest: 11, summer: 20, hottest: 36, rain: 650 },
    ...{ spread: 0.22, growth: 0.26, leap: 0.01, voyage: 0.6, stealth: 0.35, toughness: 0.5 },
    starts: ['belem', 'veracruz', 'guayaquil'],
    hunter: 'meat ants',
    fact: 'In 1935 about 100 cane toads were brought from Hawaii to Queensland to eat the beetles in the sugar cane. They ignored the beetles and took northern Australia instead.',
  },
  {
    ...{ id: 'hyacinth', taxonKey: 2765942, english: 'Water hyacinth', plural: 'water hyacinths' },
    scientific: 'Pontederia crassipes',
    nickname: 'Lady Violet',
    pitch: 'So pretty that people help it. It can double in two weeks.',
    needs: { coldest: 6, summer: 19, hottest: 36, rain: 500 },
    ...{ spread: 0.17, growth: 0.4, leap: 0.03, voyage: 0.62, stealth: 0.45, toughness: 0.15 },
    starts: ['belem', 'santos', 'buenos-aires'],
    hunter: 'weevils',
    fact: 'Water hyacinth left the Amazon as a garden flower. In the 1990s it covered so much of Lake Victoria that boats couldn’t leave harbour, until weevils brought from its home helped to clear it.',
  },
  {
    ...{ id: 'mosquito', taxonKey: 1651430, english: 'Tiger mosquito', plural: 'tiger mosquitoes' },
    scientific: 'Aedes albopictus',
    nickname: 'Tiny',
    pitch: 'Its eggs survive any voyage. Everyone it bites will notice.',
    needs: { coldest: -4, summer: 19, hottest: 35, rain: 500 },
    ...{ spread: 0.2, growth: 0.32, leap: 0.02, voyage: 0.88, stealth: 0.25, toughness: 0.35 },
    starts: ['bangkok', 'ho-chi-minh-city', 'yokohama'],
    hunter: 'sterile males',
    fact: 'Tiger mosquitoes went round the world in old car tyres. Their eggs can dry out for months inside one, then hatch in the first rain. They were found in Houston, Texas, in 1985.',
  },
  {
    ...{ id: 'mussel', taxonKey: 2287072, english: 'Zebra mussel', plural: 'zebra mussels' },
    scientific: 'Dreissena polymorpha',
    nickname: 'Clive',
    pitch: 'Slow and silent. Give it time and it blocks every pipe.',
    needs: { coldest: -20, summer: 14, hottest: 30, rain: 400 },
    ...{ spread: 0.14, growth: 0.2, leap: 0.03, voyage: 0.5, stealth: 0.5, toughness: 0.35 },
    starts: ['odesa'],
    hunter: 'mussel-killing bacteria',
    fact: 'Zebra mussels crossed the Atlantic in ships’ ballast water and were found in the Great Lakes in 1988. They clog the pipes of power stations and waterworks.',
  },
];

/** An invader by its id. */
export const invaderOf = (id: InvaderId): Invader => INVADERS.find((invader) => invader.id === id)!;
