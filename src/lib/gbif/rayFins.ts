/**
 * The ray-finned fishes' records. GBIF's backbone still has their class, but files nothing under it: their orders sit
 * straight under the chordates, so their records are asked for by order.
 */

/** Actinopterygii, which the app and its links go on using for the whole group. */
const RAY_FINS_KEY = 204;

/** Every order of the class with records, most recorded first (checked against the live backbone 2026-12-27). */
const RAY_FIN_ORDERS: readonly number[] = [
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
  537, // Characiformes
  499, // Beryciformes
  1068, // Osmeriformes
  547, // Cyprinodontiformes
  1067, // Mugiliformes
  550, // Gasterosteiformes
  773, // Syngnathiformes
  496, // Atheriniformes
  1306, // Myctophiformes
  497, // Aulopiformes
  548, // Esociformes
  498, // Beloniformes
  1162, // Elopiformes
  1305, // Lophiiformes
  1308, // Ophidiiformes
  774, // Stomiiformes
  1106, // Batrachoidiformes
  1167, // Lepisosteiformes
  888, // Zeiformes
  1163, // Gobiesociformes
  1165, // Gymnotiformes
  1069, // Osteoglossiformes
  1307, // Notacanthiformes
  1310, // Percopsiformes
  890, // Stephanoberyciformes
  1104, // Albuliformes
  889, // Synbranchiformes
  494, // Amiiformes
  1166, // Lampriformes
  1164, // Gonorynchiformes
  1312, // Saccopharyngiformes
  1311, // Polypteriformes
  589, // Polymixiiformes
  1107, // Cetomimiformes
  1105, // Ateleopodiformes
];

/** The taxa to ask GBIF's records for: the same ones, with the ray-finned fishes as their orders. */
export function withRayFinOrders(keys: number | readonly number[] | undefined): number | readonly number[] | undefined {
  const taxa = [keys ?? []].flat();
  if (!taxa.includes(RAY_FINS_KEY)) return keys;
  return [...new Set(taxa.flatMap((key) => (key === RAY_FINS_KEY ? RAY_FIN_ORDERS : [key])))];
}
