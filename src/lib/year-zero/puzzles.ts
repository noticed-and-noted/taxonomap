/**
 * The species Year Zero deals from. Records grow because more people log them, so each species here passed a check
 * (`pnpm year-zero`, results in the README beside this): most hexagons it reached were already well
 * recorded for its class before it turned up. `stops` holds only years when it was clearly on the move.
 *
 * Adding, removing or reordering species changes which ones fall on every day from then on, so do it at a deal's end.
 */

/** The last full year in the prepared files. */
export const LAST_YEAR = 2025;
/** The earliest year a player can guess: the same for every species, so it says nothing about the answer. */
export const FIRST_GUESS_YEAR = 1900;

/** A species and the place its spread is watched in. */
export interface SpreadPuzzle {
  /** Names its file in public/data/year-zero. */
  id: string;
  /** GBIF taxon key. */
  key: number;
  commonName: string;
  scientificName: string;
  /** Where, worded to follow the name: "in Spain". */
  place: string;
  /** West, south, east and north. */
  box: readonly [number, number, number, number];
  /** Only this country's records (ISO code); every record in the box without it. */
  country?: string;
  /** Grid level of the hexagons: 4 is about 90 km across at the equator, 5 about 45 km. */
  level: number;
  /** Records from before this year are misdated or strays, so they are left out. */
  from: number;
  /** The first and last year the film can stop on. */
  stops: readonly [number, number];
  /** What happened, shown with the answer. */
  story: string;
}

const BRITAIN_AND_IRELAND = [-11, 49.5, 2.2, 60] as const;
const SOUTH_BRITAIN = [-6, 50, 2.2, 56] as const;
const EUROPE = [-11, 36, 32, 60] as const;
const UNITED_STATES = [-125, 24, -66, 50] as const;

export const PUZZLES: readonly SpreadPuzzle[] = [
  {
    id: 'asian-hornet',
    key: 1311477,
    commonName: 'Asian Hornet',
    scientificName: 'Vespa velutina',
    place: 'in western Europe',
    box: [-10, 36, 12, 54],
    level: 5,
    from: 2004,
    stops: [2009, 2022],
    story:
      'It reached south-west France by 2004, probably in a shipment of pottery from China, and hunts honeybees at their hives.',
  },
  {
    id: 'harlequin-ladybird',
    key: 4989904,
    commonName: 'Harlequin Ladybird',
    scientificName: 'Harmonia axyridis',
    place: 'in Britain and Ireland',
    box: BRITAIN_AND_IRELAND,
    level: 5,
    from: 2004,
    stops: [2005, 2012],
    story: 'It was first found in Essex in 2004, after being sold on the continent to eat greenhouse aphids.',
  },
  {
    id: 'collared-dove',
    key: 2495696,
    commonName: 'Eurasian Collared Dove',
    scientificName: 'Streptopelia decaocto',
    place: 'in the United States',
    box: UNITED_STATES,
    country: 'US',
    level: 4,
    from: 1980,
    stops: [1994, 2012],
    story: 'The American birds descend from doves that got loose in the Bahamas in the 1970s, then crossed to Florida.',
  },
  {
    id: 'house-finch',
    key: 8323485,
    commonName: 'House Finch',
    scientificName: 'Haemorhous mexicanus',
    place: 'in eastern North America',
    box: [-100, 24, -60, 50],
    level: 4,
    from: 1940,
    stops: [1966, 2002],
    story:
      'It is native to the west. Birds sold as “Hollywood finches” were let go on Long Island, New York, around 1940.',
  },
  {
    id: 'cattle-egret',
    key: 2480830,
    commonName: 'Cattle Egret',
    scientificName: 'Bubulcus ibis',
    place: 'in the United States',
    box: UNITED_STATES,
    country: 'US',
    level: 4,
    from: 1950,
    stops: [1962, 2004],
    story:
      'It crossed the Atlantic from Africa to South America by itself, and had reached Florida by the early 1940s.',
  },
  {
    id: 'box-tree-moth',
    key: 4532122,
    commonName: 'Box Tree Moth',
    scientificName: 'Cydalima perspectalis',
    place: 'in Europe',
    box: EUROPE,
    level: 4,
    from: 2007,
    stops: [2011, 2022],
    story:
      'It came from East Asia on imported box plants, and was first noticed in Germany in 2007. Its caterpillars strip box hedges bare.',
  },
  {
    id: 'spotted-lanternfly',
    key: 5157899,
    commonName: 'Spotted Lanternfly',
    scientificName: 'Lycorma delicatula',
    place: 'in the eastern United States',
    box: [-86, 36, -69, 45],
    country: 'US',
    level: 5,
    from: 2014,
    stops: [2018, 2024],
    story:
      'It was found in Berks County, Pennsylvania, in 2014. It lays eggs on almost anything, so it travels by car and train.',
  },
  {
    id: 'little-egret',
    key: 2480876,
    commonName: 'Little Egret',
    scientificName: 'Egretta garzetta',
    place: 'in Britain and Ireland',
    box: BRITAIN_AND_IRELAND,
    level: 5,
    from: 1980,
    stops: [1989, 2015],
    story: 'Once a rare visitor, it first nested in Britain in 1996, on Brownsea Island in Dorset.',
  },
  {
    id: 'egyptian-goose',
    key: 2498252,
    commonName: 'Egyptian Goose',
    scientificName: 'Alopochen aegyptiaca',
    place: 'in north-west Europe',
    box: [-6, 42, 18, 57],
    level: 5,
    from: 1970,
    stops: [1986, 2018],
    story:
      'It is an African bird. Geese that escaped from collections began nesting in the Netherlands in the late 1960s.',
  },
  {
    id: 'rose-ringed-parakeet',
    key: 2479226,
    commonName: 'Rose-ringed Parakeet',
    scientificName: 'Psittacula krameri',
    place: 'in Europe',
    box: [-11, 36, 20, 56],
    level: 4,
    from: 1969,
    stops: [1985, 2018],
    story:
      'Escaped pets began nesting around London in about 1969. Brussels has its parakeets because a zoo let some go in 1974.',
  },
  {
    id: 'stink-bug-usa',
    key: 4485843,
    commonName: 'Brown Marmorated Stink Bug',
    scientificName: 'Halyomorpha halys',
    place: 'in the United States',
    box: UNITED_STATES,
    country: 'US',
    level: 4,
    from: 1998,
    stops: [2012, 2022],
    story:
      'It came from East Asia and was first collected in Allentown, Pennsylvania, in 1998. It winters in people’s houses.',
  },
  {
    id: 'great-egret',
    key: 9752617,
    commonName: 'Great Egret',
    scientificName: 'Ardea alba',
    place: 'in western and central Europe',
    box: [-11, 42, 20, 60],
    level: 4,
    from: 1970,
    stops: [1984, 2015],
    story:
      'Hunted for its plumes, it was pushed back to the south-east. It returned west, and nested in the Netherlands from 1978.',
  },
  {
    id: 'red-kite',
    key: 5229168,
    commonName: 'Red Kite',
    scientificName: 'Milvus milvus',
    place: 'in Britain and Ireland',
    box: BRITAIN_AND_IRELAND,
    level: 5,
    from: 1985,
    stops: [1992, 2018],
    story: 'It had been wiped out everywhere but Wales. From 1989, young birds were released in England and Scotland.',
  },
  {
    id: 'tree-bumblebee',
    key: 1340513,
    commonName: 'Tree Bumblebee',
    scientificName: 'Bombus hypnorum',
    place: 'in Britain and Ireland',
    box: BRITAIN_AND_IRELAND,
    level: 5,
    from: 2001,
    stops: [2009, 2018],
    story:
      'It crossed from the continent by itself and was first found in Wiltshire in 2001. It likes to nest in bird boxes.',
  },
  {
    id: 'tiger-mosquito',
    key: 1651430,
    commonName: 'Asian Tiger Mosquito',
    scientificName: 'Aedes albopictus',
    place: 'in Europe',
    box: EUROPE,
    level: 4,
    from: 1990,
    stops: [2008, 2022],
    story: 'It reached Italy around 1990 in used tyres, which hold just enough rainwater for its eggs.',
  },
  {
    id: 'lionfish',
    key: 2334438,
    commonName: 'Red Lionfish',
    scientificName: 'Pterois volitans',
    place: 'in the western Atlantic and Caribbean',
    box: [-98, 8, -60, 42],
    level: 4,
    from: 1985,
    stops: [2005, 2015],
    story:
      'It belongs in the Pacific. One was seen off Florida in 1985, most likely an aquarium fish, and it has few enemies there.',
  },
  {
    id: 'nine-banded-armadillo',
    key: 2440779,
    commonName: 'Nine-banded Armadillo',
    scientificName: 'Dasypus novemcinctus',
    place: 'in the United States',
    box: [-108, 24, -75, 45],
    country: 'US',
    level: 4,
    from: 1900,
    stops: [1955, 2010],
    story: 'It crossed the Rio Grande into Texas in the 1800s and has been working its way north and east ever since.',
  },
  {
    id: 'emerald-ash-borer',
    key: 5878492,
    commonName: 'Emerald Ash Borer',
    scientificName: 'Agrilus planipennis',
    place: 'in North America',
    box: [-105, 28, -66, 50],
    level: 4,
    from: 2002,
    stops: [2012, 2023],
    story:
      'It was found near Detroit in 2002, and has since killed tens of millions of ash trees. Moving firewood helps it along.',
  },
  {
    id: 'conifer-seed-bug',
    key: 5156102,
    commonName: 'Western Conifer Seed Bug',
    scientificName: 'Leptoglossus occidentalis',
    place: 'in Europe',
    box: [-11, 36, 32, 64],
    level: 4,
    from: 1999,
    stops: [2008, 2021],
    story: 'It is from western North America, and was first seen in Europe near Vicenza, Italy, in 1999.',
  },
  {
    id: 'roesels-bush-cricket',
    key: 4402879,
    commonName: 'Roesel’s Bush-cricket',
    scientificName: 'Roeseliana roeselii',
    place: 'in Britain and Ireland',
    box: BRITAIN_AND_IRELAND,
    level: 5,
    from: 1950,
    stops: [1986, 2018],
    story:
      'It once kept to the south-east coast. In hot summers more of them grow long wings, and rough roadside verges led them inland.',
  },
  {
    id: 'reevess-muntjac',
    key: 2440946,
    commonName: 'Reeves’s Muntjac',
    scientificName: 'Muntiacus reevesi',
    place: 'in Britain and Ireland',
    box: BRITAIN_AND_IRELAND,
    level: 5,
    from: 1925,
    stops: [1965, 2012],
    story:
      'This small deer from China escaped from Woburn Park in Bedfordshire in the early 1900s, and was moved about by people since.',
  },
  {
    id: 'common-myna',
    key: 2489005,
    commonName: 'Common Myna',
    scientificName: 'Acridotheres tristis',
    place: 'in eastern Australia',
    box: [138, -40, 155, -15],
    country: 'AU',
    level: 5,
    from: 1950,
    stops: [1968, 2018],
    story: 'It was brought from Asia to Melbourne in the 1860s to eat insects in market gardens.',
  },
  {
    id: 'willow-emerald',
    key: 5865098,
    commonName: 'Willow Emerald Damselfly',
    scientificName: 'Chalcolestes viridis',
    place: 'in England and Wales',
    box: SOUTH_BRITAIN,
    level: 5,
    from: 2007,
    stops: [2010, 2022],
    story:
      'It crossed the North Sea by itself, and began to settle in Suffolk from 2007. It lays its eggs in the bark of trees.',
  },
  {
    id: 'monk-parakeet',
    key: 2479407,
    commonName: 'Monk Parakeet',
    scientificName: 'Myiopsitta monachus',
    place: 'in Spain and Portugal',
    box: [-10, 35.5, 5, 44],
    level: 5,
    from: 1975,
    stops: [1996, 2020],
    story:
      'It is a South American pet that got loose in Barcelona in about 1975. It builds huge shared nests of sticks.',
  },
  {
    id: 'small-red-eyed-damselfly',
    key: 1423011,
    commonName: 'Small Red-eyed Damselfly',
    scientificName: 'Erythromma viridulum',
    place: 'in England and Wales',
    box: SOUTH_BRITAIN,
    level: 5,
    from: 1999,
    stops: [2001, 2015],
    story: 'It crossed the North Sea by itself and was first found in Essex in 1999.',
  },
  {
    id: 'cettis-warbler',
    key: 2493012,
    commonName: 'Cetti’s Warbler',
    scientificName: 'Cettia cetti',
    place: 'in England and Wales',
    box: [-6, 49.5, 2.2, 56],
    level: 5,
    from: 1970,
    stops: [1979, 2017],
    story: 'It spread north through France and began nesting in Kent in the early 1970s. Hard winters knock it back.',
  },
  {
    id: 'narrow-leaved-ragwort',
    key: 3109086,
    commonName: 'Narrow-leaved Ragwort',
    scientificName: 'Senecio inaequidens',
    place: 'in western and central Europe',
    box: [-6, 42, 20, 60],
    level: 4,
    from: 1950,
    stops: [1982, 2014],
    story: 'It is from southern Africa and came as seeds in wool. It took off along motorways and railways.',
  },
];
