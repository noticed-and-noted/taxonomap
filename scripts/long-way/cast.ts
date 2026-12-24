/**
 * Who each traveller can eat, and what might eat, rob or crowd it. GBIF says where and when each was recorded; it does
 * not say who eats whom. That part is written here by hand from general natural history, and the game says so.
 */

/** What a cast member does in the game: food, something that hunts the traveller, or something that steals its catch. */
export type Role = 'food' | 'hunter' | 'thief';

export interface CastEntry {
  scientific: string;
  english: string;
  role: Role;
  /** Food: energy a catch gives. Hunter or thief: how much trouble it is, 1 (seldom) to 3 (often). */
  value: number;
  /** Food only: the chance of catching it, 0 to 1. */
  ease?: number;
}

/** The phylum of each genus name that two groups share (a plant and a bug, say), so GBIF can tell which is meant. */
export const PHYLUM_OF: Readonly<Record<string, string>> = {
  Bidens: 'Tracheophyta',
  Vernonia: 'Tracheophyta',
  Tithonia: 'Tracheophyta',
  Phymata: 'Arthropoda',
  Polistes: 'Arthropoda',
  Arenicola: 'Annelida',
  Chrysaora: 'Cnidaria',
  Aurelia: 'Cnidaria',
  Cyanea: 'Cnidaria',
  Pelagia: 'Cnidaria',
  Cephea: 'Cnidaria',
  Physalia: 'Cnidaria',
};

const food = (scientific: string, english: string, value: number, ease: number): CastEntry => ({
  scientific,
  english,
  role: 'food',
  value,
  ease,
});
const hunter = (scientific: string, english: string, value: number): CastEntry => ({
  scientific,
  english,
  role: 'hunter',
  value,
});
const thief = (scientific: string, english: string, value: number): CastEntry => ({
  scientific,
  english,
  role: 'thief',
  value,
});

/** Small fish and krill near the surface, taken by plunge-diving. */
const TERN: CastEntry[] = [
  food('Ammodytes marinus', 'Lesser sandeel', 24, 0.7),
  food('Ammodytes tobianus', 'Small sandeel', 22, 0.72),
  food('Ammodytes hexapterus', 'Pacific sand lance', 22, 0.7),
  food('Clupea harengus', 'Young herring', 28, 0.55),
  food('Clupea pallasii', 'Young Pacific herring', 28, 0.55),
  food('Sprattus sprattus', 'Sprat', 26, 0.6),
  food('Mallotus villosus', 'Capelin', 30, 0.5),
  food('Boreogadus saida', 'Polar cod', 26, 0.55),
  food('Gasterosteus aculeatus', 'Three-spined stickleback', 14, 0.82),
  food('Pollachius virens', 'Young saithe', 20, 0.62),
  food('Engraulis encrasicolus', 'European anchovy', 26, 0.6),
  food('Engraulis anchoita', 'Argentine anchovy', 26, 0.6),
  food('Engraulis ringens', 'Peruvian anchoveta', 28, 0.62),
  food('Engraulis mordax', 'Northern anchovy', 26, 0.6),
  food('Sardina pilchardus', 'Young sardine', 28, 0.5),
  food('Sardinops sagax', 'Young Pacific sardine', 28, 0.5),
  food('Sardinella aurita', 'Young round sardinella', 26, 0.52),
  food('Scomberesox saurus', 'Atlantic saury', 32, 0.42),
  food('Exocoetidae', 'Small flying fish', 34, 0.36),
  food('Myctophidae', 'Lanternfish', 20, 0.58),
  food('Pleuragramma antarctica', 'Antarctic silverfish', 28, 0.58),
  food('Themisto', 'Swimming amphipods', 12, 0.85),
  food('Meganyctiphanes norvegica', 'Northern krill', 16, 0.8),
  food('Thysanoessa inermis', 'Arctic krill', 15, 0.8),
  food('Euphausia superba', 'Antarctic krill', 24, 0.85),
  food('Euphausia vallentini', 'Southern Ocean krill', 17, 0.8),
  food('Euphausia crystallorophias', 'Ice krill', 18, 0.8),
  thief('Stercorarius parasiticus', 'Arctic skua', 3),
  thief('Stercorarius pomarinus', 'Pomarine skua', 2),
  thief('Stercorarius longicaudus', 'Long-tailed skua', 2),
  thief('Fregata magnificens', 'Magnificent frigatebird', 2),
  thief('Fregata minor', 'Great frigatebird', 2),
  hunter('Stercorarius skua', 'Great skua', 3),
  hunter('Stercorarius maccormicki', 'South polar skua', 3),
  hunter('Stercorarius antarcticus', 'Brown skua', 2),
  hunter('Falco peregrinus', 'Peregrine falcon', 3),
  hunter('Falco rusticolus', 'Gyrfalcon', 2),
  hunter('Larus marinus', 'Great black-backed gull', 2),
  hunter('Larus hyperboreus', 'Glaucous gull', 2),
  hunter('Macronectes giganteus', 'Southern giant petrel', 2),
  hunter('Hydrurga leptonyx', 'Leopard seal', 1),
  hunter('Galeocerdo cuvier', 'Tiger shark', 1),
];

/** Insects caught on the wing. */
const SWALLOW: CastEntry[] = [
  food('Muscidae', 'House flies and kin', 18, 0.72),
  food('Calliphoridae', 'Blowflies', 24, 0.6),
  food('Syrphidae', 'Hoverflies', 22, 0.62),
  food('Tabanidae', 'Horseflies', 30, 0.46),
  food('Tipulidae', 'Craneflies', 20, 0.74),
  food('Chironomidae', 'Non-biting midges', 13, 0.86),
  food('Culicidae', 'Mosquitoes', 10, 0.88),
  food('Simuliidae', 'Blackflies', 10, 0.86),
  food('Bibionidae', 'March flies', 18, 0.76),
  food('Stratiomyidae', 'Soldier flies', 20, 0.64),
  food('Aphididae', 'Drifting aphids', 9, 0.92),
  food('Cicadellidae', 'Leafhoppers', 12, 0.8),
  food('Formicidae', 'Flying ants', 26, 0.66),
  food('Termitidae', 'Swarming termites', 32, 0.6),
  food('Braconidae', 'Braconid wasps', 14, 0.7),
  food('Ichneumonidae', 'Ichneumon wasps', 17, 0.66),
  food('Aphodius', 'Small dung beetles', 24, 0.56),
  food('Staphylinidae', 'Rove beetles', 15, 0.7),
  food('Ephemeroptera', 'Mayflies', 18, 0.8),
  food('Coenagrionidae', 'Damselflies', 30, 0.4),
  food('Neuroptera', 'Lacewings', 18, 0.66),
  food('Trichoptera', 'Caddisflies', 18, 0.72),
  hunter('Falco subbuteo', 'Eurasian hobby', 3),
  hunter('Falco eleonorae', "Eleonora's falcon", 3),
  hunter('Falco concolor', 'Sooty falcon', 3),
  hunter('Falco cuvierii', 'African hobby', 3),
  hunter('Falco biarmicus', 'Lanner falcon', 2),
  hunter('Falco peregrinus', 'Peregrine falcon', 2),
  hunter('Falco columbarius', 'Merlin', 2),
  hunter('Falco chicquera', 'Red-necked falcon', 2),
  hunter('Accipiter nisus', 'Eurasian sparrowhawk', 3),
  hunter('Accipiter minullus', 'Little sparrowhawk', 2),
  hunter('Macheiramphus alcinus', 'Bat hawk', 2),
  hunter('Larus michahellis', 'Yellow-legged gull', 1),
  hunter('Felis catus', 'Cat', 1),
];

/** Autumn flowers for nectar. */
const MONARCH: CastEntry[] = [
  food('Asclepias syriaca', 'Common milkweed', 20, 0.7),
  food('Asclepias incarnata', 'Swamp milkweed', 22, 0.72),
  food('Asclepias tuberosa', 'Butterfly weed', 20, 0.74),
  food('Asclepias curassavica', 'Tropical milkweed', 20, 0.74),
  food('Solidago canadensis', 'Canada goldenrod', 24, 0.78),
  food('Solidago altissima', 'Tall goldenrod', 24, 0.78),
  food('Symphyotrichum novae-angliae', 'New England aster', 24, 0.74),
  food('Symphyotrichum ericoides', 'White heath aster', 18, 0.8),
  food('Liatris', 'Blazing star', 28, 0.64),
  food('Eutrochium', 'Joe-Pye weed', 24, 0.7),
  food('Eupatorium serotinum', 'Late boneset', 20, 0.78),
  food('Echinacea purpurea', 'Purple coneflower', 18, 0.72),
  food('Helianthus annuus', 'Common sunflower', 18, 0.76),
  food('Rudbeckia hirta', 'Black-eyed Susan', 13, 0.8),
  food('Bidens', 'Beggarticks', 17, 0.76),
  food('Verbesina virginica', 'Frostweed', 30, 0.72),
  food('Verbesina encelioides', 'Golden crownbeard', 18, 0.76),
  food('Lantana camara', 'Lantana', 20, 0.74),
  food('Baccharis', 'Groundsel bush', 22, 0.68),
  food('Conoclinium', 'Mistflower', 24, 0.72),
  food('Vernonia', 'Ironweed', 22, 0.7),
  food('Cirsium', 'Thistles', 20, 0.7),
  food('Trifolium pratense', 'Red clover', 14, 0.82),
  food('Medicago sativa', 'Alfalfa', 16, 0.78),
  food('Buddleja', 'Butterfly bush', 20, 0.74),
  food('Cosmos bipinnatus', 'Garden cosmos', 15, 0.8),
  food('Tithonia', 'Mexican sunflower', 26, 0.7),
  food('Salvia', 'Sages', 16, 0.74),
  hunter('Icterus abeillei', 'Black-backed oriole', 3),
  hunter('Pheucticus melanocephalus', 'Black-headed grosbeak', 3),
  hunter('Tenodera sinensis', 'Chinese mantis', 3),
  hunter('Mantis religiosa', 'European mantis', 2),
  hunter('Stagmomantis carolina', 'Carolina mantis', 2),
  hunter('Argiope aurantia', 'Yellow garden spider', 2),
  hunter('Argiope trifasciata', 'Banded garden spider', 2),
  hunter('Misumena vatia', 'Goldenrod crab spider', 2),
  hunter('Phymata', 'Ambush bug', 2),
  hunter('Polistes', 'Paper wasp', 1),
];

/** What lives in mudflats, and berries on the tundra. */
const GODWIT: CastEntry[] = [
  food('Empetrum nigrum', 'Crowberries', 16, 0.9),
  food('Vaccinium uliginosum', 'Bog bilberries', 16, 0.9),
  food('Rubus chamaemorus', 'Cloudberries', 18, 0.84),
  food('Tipulidae', 'Cranefly larvae', 18, 0.78),
  food('Limecola balthica', 'Baltic clam', 24, 0.72),
  food('Mya arenaria', 'Young softshell clam', 26, 0.62),
  food('Arenicola', 'Lugworms', 28, 0.62),
  food('Nereididae', 'Ragworms', 26, 0.7),
  food('Glyceridae', 'Bloodworms', 24, 0.66),
  food('Nephtyidae', 'Catworms', 22, 0.7),
  food('Ocypodidae', 'Fiddler and ghost crabs', 28, 0.5),
  food('Macrophthalmidae', 'Stalk-eyed mud crabs', 24, 0.62),
  food('Varunidae', 'Shore crabs', 24, 0.6),
  food('Mictyridae', 'Soldier crabs', 26, 0.62),
  food('Austrovenus stutchburyi', 'New Zealand cockle', 22, 0.68),
  food('Macomona liliana', 'Large wedge shell', 24, 0.66),
  food('Donacidae', 'Wedge clams', 20, 0.66),
  food('Corophiidae', 'Mud shrimps', 14, 0.86),
  hunter('Falco peregrinus', 'Peregrine falcon', 3),
  hunter('Falco rusticolus', 'Gyrfalcon', 2),
  hunter('Haliaeetus leucocephalus', 'Bald eagle', 2),
  hunter('Haliaeetus leucogaster', 'White-bellied sea eagle', 2),
  hunter('Circus approximans', 'Swamp harrier', 2),
  hunter('Vulpes vulpes', 'Red fox', 2),
  hunter('Vulpes lagopus', 'Arctic fox', 2),
  hunter('Felis catus', 'Cat', 1),
  hunter('Galeocerdo cuvier', 'Tiger shark', 1),
  thief('Larus glaucescens', 'Glaucous-winged gull', 2),
  thief('Chroicocephalus novaehollandiae', 'Silver gull', 2),
  thief('Larus dominicanus', 'Kelp gull', 2),
];

/** Krill and shoaling fish, taken by the mouthful. */
const HUMPBACK: CastEntry[] = [
  food('Engraulis ringens', 'Peruvian anchoveta', 24, 0.56),
  food('Strangomera bentincki', 'Araucanian herring', 24, 0.56),
  food('Sardinops sagax', 'Pacific sardine', 24, 0.52),
  food('Scomber japonicus', 'Chub mackerel', 26, 0.4),
  food('Trachurus murphyi', 'Young jack mackerel', 24, 0.42),
  food('Euphausia mucronata', 'Humboldt Current krill', 20, 0.74),
  food('Nyctiphanes simplex', 'Subtropical krill', 16, 0.72),
  food('Pleuroncodes monodon', 'Red squat lobster', 20, 0.62),
  food('Grimothea gregaria', 'Lobster krill', 26, 0.72),
  food('Sprattus fuegensis', 'Fuegian sprat', 28, 0.62),
  food('Euphausia vallentini', 'Southern Ocean krill', 22, 0.74),
  food('Euphausia lucens', 'Southern krill', 20, 0.72),
  food('Thysanoessa macrura', 'Big-eyed krill', 20, 0.76),
  food('Euphausia superba', 'Antarctic krill', 36, 0.82),
  food('Pleuragramma antarctica', 'Antarctic silverfish', 26, 0.6),
  hunter('Orcinus orca', 'Orca', 3),
  hunter('Pseudorca crassidens', 'False killer whale', 2),
  hunter('Carcharodon carcharias', 'Great white shark', 1),
  hunter('Galeocerdo cuvier', 'Tiger shark', 1),
  hunter('Carcharhinus longimanus', 'Oceanic whitetip shark', 1),
  hunter('Isistius brasiliensis', 'Cookiecutter shark', 2),
];

/** Jellyfish and other drifting jelly. */
const LEATHERBACK: CastEntry[] = [
  food('Chrysaora fuscescens', 'Pacific sea nettle', 34, 0.74),
  food('Chrysaora', 'Sea nettles', 26, 0.7),
  food('Aurelia', 'Moon jellies', 20, 0.8),
  food('Phacellophora camtschatica', 'Fried egg jellyfish', 28, 0.7),
  food('Cyanea', "Lion's mane jellies", 30, 0.62),
  food('Pelagia', 'Mauve stingers', 18, 0.72),
  food('Aequorea', 'Crystal jellies', 14, 0.8),
  food('Rhizostomatidae', 'Barrel jellies', 30, 0.62),
  food('Catostylidae', 'Blubber jellies', 28, 0.66),
  food('Cephea', 'Crown jellies', 26, 0.62),
  food('Mastigiidae', 'Spotted jellies', 22, 0.7),
  food('Thysanostoma', 'Purple jellies', 24, 0.62),
  food('Pyrosomatidae', 'Pyrosomes', 24, 0.7),
  food('Salpidae', 'Salps', 16, 0.8),
  food('Physalia', "Portuguese man o' war", 22, 0.58),
  food('Velella', 'By-the-wind sailors', 14, 0.84),
  food('Porpita', 'Blue buttons', 11, 0.86),
  food('Beroe', 'Comb jellies', 12, 0.82),
  hunter('Galeocerdo cuvier', 'Tiger shark', 3),
  hunter('Carcharodon carcharias', 'Great white shark', 3),
  hunter('Orcinus orca', 'Orca', 3),
  hunter('Crocodylus porosus', 'Saltwater crocodile', 2),
  hunter('Carcharhinus leucas', 'Bull shark', 2),
  hunter('Carcharhinus longimanus', 'Oceanic whitetip shark', 1),
];

export interface JourneyBake {
  /** The traveller itself, whose own records show where its kind goes. */
  traveller: string;
  /** Months the journey can last into, 1 to 12. */
  months: number[];
  /** The part of the world it plays in: west, south, east, north. West of 180° may run below -180. */
  bounds: [number, number, number, number];
  cast: CastEntry[];
}

/** What to fetch for each journey. */
export const JOURNEY_BAKES: Record<string, JourneyBake> = {
  tern: { traveller: 'Sterna paradisaea', months: [8, 9, 10, 11, 12], bounds: [-85, -85, 50, 80], cast: TERN },
  swallow: { traveller: 'Hirundo rustica', months: [9, 10, 11, 12], bounds: [-30, -40, 60, 65], cast: SWALLOW },
  monarch: { traveller: 'Danaus plexippus', months: [8, 9, 10, 11, 12], bounds: [-125, 10, -60, 56], cast: MONARCH },
  godwit: { traveller: 'Limosa lapponica', months: [8, 9, 10, 11], bounds: [-245, -55, -120, 72], cast: GODWIT },
  humpback: {
    traveller: 'Megaptera novaeangliae',
    months: [1, 2, 8, 9, 10, 11, 12],
    bounds: [-125, -80, -40, 20],
    cast: HUMPBACK,
  },
  leatherback: {
    traveller: 'Dermochelys coriacea',
    months: [1, 2, 3, 4, 7, 8, 9, 10, 11, 12],
    bounds: [-240, -25, -100, 60],
    cast: LEATHERBACK,
  },
};
