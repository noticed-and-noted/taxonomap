/** The four valleys: real places, each with its own land to start from and its own kind of trouble. */
import type { Land, ValleyId } from './types';

export interface Valley {
  id: ValleyId;
  name: string;
  /** Where it is, as it reads after "in". */
  place: string;
  lat: number;
  lng: number;
  /** How far from there a record counts as nearby. */
  radiusKm: number;
  /** The land before anything comes back; it falls back towards this if everything goes. */
  land: Land;
  /** What makes this one hard, in a line. */
  challenge: string;
  /** What really happened there. */
  fact: string;
  /** Where to read more about it. */
  source: { label: string; url: string };
  hasWinter: boolean;
  /** The shape of its hills: how high, how jagged, and how wide the valley floor. */
  relief: { height: number; jaggedness: number };
}

export const VALLEYS: readonly Valley[] = [
  {
    id: 'lamar',
    name: 'Lamar Valley',
    place: 'Yellowstone, USA',
    lat: 44.9,
    lng: -110.22,
    radiusKm: 50,
    land: { soil: 0.2, water: 0.35, shade: 0 },
    challenge: 'Elk eat everything, until something eats the elk.',
    fact: 'Yellowstone had been without wolves for about 70 years when 31 were brought from Canada in 1995 and 1996. The first were held in pens in this valley. How much of the willow and aspen’s return is down to them is still argued over.',
    source: { label: 'National Park Service', url: 'https://www.nps.gov/yell/learn/nature/wolf-restoration.htm' },
    hasWinter: true,
    relief: { height: 0.5, jaggedness: 0.35 },
  },
  {
    id: 'gorongosa',
    name: 'Gorongosa',
    place: 'Mozambique',
    lat: -18.97,
    lng: 34.35,
    radiusKm: 100,
    land: { soil: 0.15, water: 0.35, shade: 0 },
    challenge: 'Big animals, big appetites, and a dry season every year.',
    fact: 'War emptied this park: more than 90% of its big animals were gone by the 1990s. A count in 2018 found over 100,000 large plant-eaters again, more than half of them waterbuck, with elephant and buffalo still catching up.',
    source: { label: 'Stalmans and others, PLOS ONE, 2019', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6415879/' },
    hasWinter: false,
    relief: { height: 0.3, jaggedness: 0.15 },
  },
  {
    id: 'coa',
    name: 'Côa Valley',
    place: 'Portugal',
    lat: 40.9,
    lng: -7.07,
    radiusKm: 100,
    land: { soil: 0.12, water: 0.28, shade: 0 },
    challenge: 'Thin soil, long droughts and fire. Everything hangs on rabbits.',
    fact: 'A real project is joining up 120,000 hectares of wild land along this river. Roe deer are spreading again, which is good news for the few wolves that hang on here.',
    source: { label: 'Rewilding Europe', url: 'https://rewildingeurope.com/landscapes/greater-coa-valley/' },
    hasWinter: false,
    relief: { height: 0.55, jaggedness: 0.2 },
  },
  {
    id: 'glen',
    name: 'Glen Affric',
    place: 'Scotland',
    lat: 57.28,
    lng: -4.95,
    radiusKm: 50,
    land: { soil: 0.12, water: 0.5, shade: 0 },
    challenge: 'There is no wolf to call on. The deer are your problem.',
    fact: 'Seven beavers were released here in October 2025, about 400 years after Scotland lost them, and more followed. There are no wolves, so keeping deer off the young trees is still up to people.',
    source: {
      label: 'Forestry and Land Scotland',
      url: 'https://forestryandland.gov.scot/news-releases/beavers-released-in-glen-affric-400-years-after-extinction-in-scotland',
    },
    hasWinter: true,
    relief: { height: 0.7, jaggedness: 0.5 },
  },
];

/** A valley by its id. */
export const valleyOf = (id: ValleyId): Valley => VALLEYS.find((valley) => valley.id === id)!;
