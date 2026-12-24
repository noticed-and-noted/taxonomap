/** Turf War's five groups of wildlife, and the food chain that lets each one beat the next. */

/** In food-chain order: each group beats the one after it, and the last beats the first. */
export const GROUP_IDS = ['birds', 'bugs', 'fungi', 'plants', 'beasts'] as const;

export type GroupId = (typeof GROUP_IDS)[number];

export interface WildlifeGroup {
  /** One of them, as a card's tag: "Bird". */
  label: string;
  /** What this group does to the one it beats: "Birds eat bugs". */
  beatsLine: string;
  /** GBIF keys of the taxa the group is made of. */
  taxonKeys: readonly number[];
  /** A 24×24 stroke icon. */
  icon: string;
}

/**
 * Mammals, amphibians, reptiles and fish. GBIF's backbone has no class for the bony fishes, so their orders are
 * listed: the most recorded ones.
 */
const BEAST_KEYS = [
  359, // Mammalia
  131, // Amphibia
  11592253, // Squamata
  11418114, // Testudines
  11493978, // Crocodylia
  121, // Elasmobranchii
  587, // Perciformes
  549, // Gadiformes
  590, // Scorpaeniformes
  1153, // Cypriniformes
  538, // Clupeiformes
  588, // Pleuronectiformes
  1313, // Salmoniformes
  495, // Anguilliformes
  708, // Siluriformes
  772, // Tetraodontiformes
  1103, // Acipenseriformes
  1067, // Mugiliformes
  550, // Gasterosteiformes
  773, // Syngnathiformes
  548, // Esociformes
];

export const GROUPS: Readonly<Record<GroupId, WildlifeGroup>> = {
  birds: {
    label: 'Bird',
    beatsLine: 'Birds eat bugs',
    taxonKeys: [212],
    icon: 'M16 7h.01M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20M20 7l2 .5-2 .5M10 18v3M14 17.75V21M7 18a6 6 0 0 0 3.84-10.61',
  },
  bugs: {
    label: 'Bug',
    beatsLine: 'Bugs chew fungi',
    taxonKeys: [54],
    icon: 'M8 9a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM9.5 5.5 8 3M14.5 5.5 16 3M12 9v10M8 12H4M20 12h-4M8 8.5 5 7M16 8.5 19 7M8 16l-3 2M16 16l3 2',
  },
  fungi: {
    label: 'Fungus',
    beatsLine: 'Fungi rot plants',
    taxonKeys: [5],
    icon: 'M3 12a9 8 0 0 1 18 0zM10 12v6a2 2 0 0 0 4 0v-6M9 8h.01M14 7h.01',
  },
  plants: {
    label: 'Plant',
    beatsLine: 'Plants poison beasts',
    taxonKeys: [6],
    icon: 'M12 21V11M12 11c0-4 3-6 7-6 0 4-3 6-7 6zM12 14c0-3-2.5-5-6-5 0 3 2.5 5 6 5z',
  },
  beasts: {
    label: 'Beast',
    beatsLine: 'Beasts raid birds’ nests',
    taxonKeys: BEAST_KEYS,
    icon: 'M9 5a1.5 2 0 1 0 .01 0M15 5a1.5 2 0 1 0 .01 0M5 10a1.5 2 0 1 0 .01 0M19 10a1.5 2 0 1 0 .01 0M12 12c-3 0-5 2.5-5 5a2.5 2.5 0 0 0 2.5 2.5c1 0 1.5-.5 2.5-.5s1.5.5 2.5.5A2.5 2.5 0 0 0 17 17c0-2.5-2-5-5-5z',
  },
};

/** The group that `group` beats. */
export function preyOf(group: GroupId): GroupId {
  return GROUP_IDS[(GROUP_IDS.indexOf(group) + 1) % GROUP_IDS.length]!;
}
