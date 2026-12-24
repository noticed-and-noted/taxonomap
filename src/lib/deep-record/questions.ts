/**
 * The questions Deep Record asks, by theme. A dive takes one from each theme, in this order, so it runs from
 * familiar mammals to plants and fungi.
 *
 * Each question's answers are the species GBIF has at least MIN_RECORDS records of under its taxa, counted by
 * `pnpm deep-record` into src/data/deep-record/{id}.json. A question about one country also collects escapees and
 * misidentifications, so read its list after a rebuild and add any to `strays`.
 */

/** A question, and the GBIF records that answer it. */
export interface Question {
  /** Names its answer list's file, and its saved answers: never reuse one. */
  id: string;
  prompt: string;
  /** What counts, where the prompt leaves it open. */
  hint?: string;
  /** GBIF keys of the taxa whose species fit. */
  taxa: readonly number[];
  /** ISO code of the one country whose records count; worldwide without it. */
  country?: PlaceCode;
  /** Species recorded there that don't fit: pets, escapees, mistaken records, second entries for one species. */
  strays?: readonly number[];
}

/** Countries the questions ask about: their names in a sentence, and the map's `view` of each (longitude, latitude, zoom). */
export const PLACES = {
  AU: { name: 'Australia', view: '134,-27,3' },
  GB: { name: 'the UK', view: '-3,55,4.5' },
  US: { name: 'the USA', view: '-98,39,3' },
  ZA: { name: 'South Africa', view: '25,-29,4.5' },
} as const;

type PlaceCode = keyof typeof PLACES;

const MAMMALS: readonly Question[] = [
  {
    id: 'uk-mammals',
    prompt: 'a wild mammal recorded in the UK',
    hint: 'Seals and whales offshore count too.',
    taxa: [359],
    country: 'GB',
    strays: [
      2435035, 2436436, 2436736, 2440196, 2440433, 2440886, 2440938, 2440943, 2441022, 2441056, 2441110, 4409270,
      5218786, 5219007, 5219173,
    ],
  },
  { id: 'cats', prompt: 'a species of cat', hint: 'Big or small.', taxa: [9703] },
  { id: 'whales-dolphins', prompt: 'a whale, dolphin or porpoise', taxa: [733] },
  { id: 'deer', prompt: 'a species of deer', taxa: [5298] },
  {
    id: 'australia-mammals',
    prompt: 'a wild mammal recorded in Australia',
    hint: 'Introduced animals living wild count too.',
    taxa: [359],
    country: 'AU',
    strays: [2436436, 2436736, 2440196, 2440495, 2441110, 4825928, 5219702],
  },
  { id: 'dogs-foxes', prompt: 'a wild dog, wolf or fox', hint: 'Any member of the dog family.', taxa: [9701] },
  { id: 'seals', prompt: 'a seal, sea lion or walrus', taxa: [5310, 5309, 9680] },
  { id: 'monkeys-apes', prompt: 'a monkey, ape or lemur', hint: 'Any primate counts.', taxa: [798] },
  { id: 'weasels', prompt: 'a member of the weasel family', hint: 'Badgers and otters are in it.', taxa: [5307] },
  {
    id: 'south-africa-mammals',
    prompt: 'a wild mammal recorded in South Africa',
    taxa: [359],
    country: 'ZA',
    strays: [2435035, 2440886, 2440891, 2441005, 2441022, 2441056, 2441110, 2441205, 5219173, 5220185],
  },
  {
    id: 'squirrels',
    prompt: 'a member of the squirrel family',
    hint: 'Marmots and chipmunks are in it.',
    taxa: [9456],
  },
  { id: 'marsupials', prompt: 'a marsupial', taxa: [1452, 736, 783, 794] },
  {
    id: 'cattle-antelope',
    prompt: 'an antelope, or a wild sheep, goat or ox',
    hint: 'Any member of the cattle family.',
    taxa: [9614],
  },
  {
    id: 'us-mammals',
    prompt: 'a wild mammal recorded in the USA',
    hint: 'Seals and whales offshore count too.',
    taxa: [359],
    country: 'US',
    strays: [
      2433470, 2433736, 2435035, 2435238, 2435270, 2435451, 2436424, 2436441, 2436482, 2436652, 2440012, 2440301,
      2440792, 2440880, 2440892, 2441022, 2441044, 2441046, 2441056, 2441110, 2441212, 2441225, 4267277, 4969230,
      4972388, 5218781, 5219317, 5219404, 5219416, 5219461, 5219534, 5219963, 5220111, 5220165, 5220190, 5707420,
      5786666, 7515593, 7571319, 8888736, 9569570,
    ],
  },
  { id: 'rabbits-hares', prompt: 'a rabbit, hare or pika', taxa: [785] },
  { id: 'bats', prompt: 'a species of bat', taxa: [734] },
];

const BIRDS: readonly Question[] = [
  { id: 'penguins', prompt: 'a species of penguin', taxa: [7190978] },
  { id: 'owls', prompt: 'a species of owl', taxa: [1450] },
  {
    id: 'uk-birds',
    prompt: 'a bird recorded in the UK',
    hint: 'Rare visitors count too.',
    taxa: [212],
    country: 'GB',
    strays: [
      2473341, 2473477, 2474029, 2474416, 2474936, 2479798, 2479977, 2480350, 2480410, 2480542, 2480764, 2480800,
      2481110, 2482519, 2490273, 2490277, 2493633, 2494097, 2494303, 2498007, 2498010, 2498034, 2498046, 2498090,
      2498163, 2498181, 2498345, 2498384, 2498387, 2498393, 2498396, 2498402, 4352332, 5229055, 5229204, 5231640,
      5232445, 5232470, 8323485, 9326020, 9345027, 9451184, 9476062, 9496048, 9508460, 9691034,
    ],
  },
  { id: 'ducks-geese', prompt: 'a duck, goose or swan', taxa: [1108] },
  {
    id: 'eagles-hawks',
    prompt: 'an eagle, hawk, kite or vulture',
    hint: 'Falcons and New World vultures are in families of their own.',
    taxa: [7191147],
  },
  { id: 'parrots', prompt: 'a species of parrot', hint: 'Cockatoos, macaws and parakeets count too.', taxa: [1445] },
  { id: 'crows', prompt: 'a member of the crow family', hint: 'Jays and magpies are in it.', taxa: [5235] },
  { id: 'hummingbirds', prompt: 'a species of hummingbird', taxa: [5289] },
  { id: 'gulls-terns', prompt: 'a gull or tern', taxa: [9316] },
  { id: 'woodpeckers', prompt: 'a species of woodpecker', taxa: [9333] },
  { id: 'kingfishers', prompt: 'a species of kingfisher', taxa: [2984] },
  { id: 'albatrosses-petrels', prompt: 'an albatross, petrel or shearwater', taxa: [7192755] },
  { id: 'pigeons-doves', prompt: 'a pigeon or dove', taxa: [5233] },
  {
    id: 'pheasants-grouse',
    prompt: 'a pheasant, partridge, grouse or quail',
    hint: 'Turkeys, guineafowl and other gamebirds count too.',
    taxa: [723],
  },
  {
    id: 'australia-birds',
    prompt: 'a bird recorded in Australia',
    taxa: [212],
    country: 'AU',
    strays: [2474029, 2494303, 2498034, 2498388, 5229055, 5959231, 9770031],
  },
  { id: 'finches', prompt: 'a member of the finch family', taxa: [5242] },
];

const WATER: readonly Question[] = [
  { id: 'sharks', prompt: 'a species of shark', taxa: [887, 885, 769, 883, 770, 886, 882, 767] },
  { id: 'octopus-squid', prompt: 'an octopus, squid or cuttlefish', hint: 'Any cephalopod counts.', taxa: [136] },
  { id: 'salmon-trout', prompt: 'a salmon, trout, char or whitefish', taxa: [8615] },
  { id: 'seahorses', prompt: 'a seahorse, pipefish or seadragon', taxa: [5901] },
  {
    id: 'jellyfish',
    prompt: 'a species of jellyfish',
    hint: 'True jellyfish only, so no Portuguese Man o’ War.',
    taxa: [352],
  },
  { id: 'rays-skates', prompt: 'a ray or skate', taxa: [8214029, 884] },
  {
    id: 'uk-crabs-lobsters',
    prompt: 'a crab, lobster, prawn or shrimp recorded in or around the UK',
    taxa: [637],
    country: 'GB',
  },
  { id: 'tuna-mackerel', prompt: 'a tuna or mackerel', hint: 'Any member of their family.', taxa: [8596] },
  { id: 'starfish', prompt: 'a species of starfish', taxa: [214] },
  { id: 'flatfish', prompt: 'a flatfish', hint: 'Such as a plaice or a sole.', taxa: [588] },
  { id: 'cod', prompt: 'a member of the cod family', taxa: [3701] },
  { id: 'damselfish', prompt: 'a clownfish or damselfish', taxa: [4499] },
  { id: 'eels', prompt: 'a species of eel', hint: 'Morays and congers count too.', taxa: [495] },
  { id: 'wrasses', prompt: 'a species of wrasse', taxa: [8535] },
  {
    id: 'carp',
    prompt: 'a carp, minnow or barb',
    hint: 'Any member of the carp or minnow families.',
    taxa: [7336, 10307246],
  },
  { id: 'surgeonfish-butterflyfish', prompt: 'a surgeonfish, tang or butterflyfish', taxa: [4233, 8517] },
];

const SMALL_AND_SCALY: readonly Question[] = [
  {
    id: 'uk-butterflies',
    prompt: 'a butterfly recorded in the UK',
    hint: 'Skippers count too.',
    taxa: [9417, 7017, 5481, 5473, 6953, 1933999],
    country: 'GB',
    strays: [1899433, 1907920, 5140265],
  },
  { id: 'turtles', prompt: 'a turtle, tortoise or terrapin', taxa: [11418114] },
  { id: 'crocodiles', prompt: 'a crocodile, alligator or caiman', taxa: [11493978] },
  { id: 'frogs-toads', prompt: 'a frog or toad', taxa: [952] },
  { id: 'uk-dragonflies', prompt: 'a dragonfly or damselfly recorded in the UK', taxa: [789], country: 'GB' },
  { id: 'pythons-boas', prompt: 'a python or boa', hint: 'Anacondas are boas.', taxa: [4287591, 2464897] },
  { id: 'ladybirds', prompt: 'a species of ladybird', hint: 'Also known as ladybugs.', taxa: [7782] },
  { id: 'salamanders', prompt: 'a newt or salamander', taxa: [953] },
  { id: 'bumblebees', prompt: 'a species of bumblebee', taxa: [1340278] },
  { id: 'vipers', prompt: 'a viper or rattlesnake', hint: 'Any member of the viper family.', taxa: [5024] },
  { id: 'monitors-iguanas', prompt: 'a monitor lizard or iguana', taxa: [5023, 6935] },
  { id: 'hawk-moths', prompt: 'a hawk-moth', hint: 'Also known as sphinx moths.', taxa: [8868] },
  { id: 'uk-spiders', prompt: 'a spider recorded in the UK', taxa: [1496], country: 'GB' },
  {
    id: 'cobras',
    prompt: 'a cobra, mamba, coral snake or sea snake',
    hint: 'Any member of the cobra family.',
    taxa: [9455],
  },
  { id: 'geckos', prompt: 'a gecko or chameleon', taxa: [5666, 9453] },
  {
    id: 'australia-reptiles',
    prompt: 'a reptile recorded in Australia',
    hint: 'Snakes, lizards, turtles and crocodiles.',
    taxa: [11592253, 11418114, 11493978],
    country: 'AU',
    strays: [2455615],
  },
];

const PLANTS_AND_FUNGI: readonly Question[] = [
  { id: 'oaks', prompt: 'a species of oak', taxa: [2877951] },
  {
    id: 'uk-orchids',
    prompt: 'a wild orchid recorded in the UK',
    taxa: [7689],
    country: 'GB',
    strays: [7856604],
  },
  { id: 'maples', prompt: 'a species of maple', hint: 'Sycamores are maples in Britain.', taxa: [3189834] },
  { id: 'pines', prompt: 'a pine, spruce, fir, larch or cedar', hint: 'Any member of the pine family.', taxa: [3925] },
  { id: 'carnivorous-plants', prompt: 'a sundew, flytrap or pitcher plant', taxa: [5399, 6682, 2426] },
  {
    id: 'uk-mushrooms',
    prompt: 'a mushroom or toadstool recorded in the UK',
    hint: 'Boletes, puffballs and other gilled kinds. No brackets.',
    taxa: [1499, 1063],
    country: 'GB',
  },
  { id: 'cacti', prompt: 'a species of cactus', taxa: [2519] },
  {
    id: 'uk-buttercups',
    prompt: 'a member of the buttercup family recorded in the UK',
    hint: 'Anemones and hellebores are in it.',
    taxa: [2410],
    country: 'GB',
  },
  { id: 'eucalyptus', prompt: 'a species of eucalyptus', hint: 'Many are called gums.', taxa: [7493935] },
  { id: 'uk-ferns', prompt: 'a fern or horsetail recorded in the UK', taxa: [7228684], country: 'GB' },
  {
    id: 'uk-pea-family',
    prompt: 'a clover, vetch or other member of the pea family recorded in the UK',
    taxa: [5386],
    country: 'GB',
  },
  { id: 'birch-alder-hazel', prompt: 'a birch, alder, hazel or hornbeam', taxa: [4688] },
  { id: 'primroses', prompt: 'a primrose, cowslip or other primula', taxa: [8026112] },
  {
    id: 'uk-mint-family',
    prompt: 'a member of the mint family recorded in the UK',
    hint: 'Thyme and dead-nettles are in it.',
    taxa: [2497],
    country: 'GB',
  },
  { id: 'willows', prompt: 'a species of willow', hint: 'Sallows and osiers count too.', taxa: [3039576] },
  { id: 'palms', prompt: 'a species of palm', taxa: [7681] },
];

/** The themes in the order a dive visits them, each with the same number of questions. */
export const THEMES: readonly (readonly Question[])[] = [MAMMALS, BIRDS, WATER, SMALL_AND_SCALY, PLANTS_AND_FUNGI];

/** Every question. */
export const QUESTIONS: readonly Question[] = THEMES.flat();
