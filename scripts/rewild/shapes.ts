/** Bakes a silhouette of each species from PhyloPic: its own, or its nearest relative's that may be used freely. */
import type { Shape } from '~/lib/rewild/types';
import { cached, cachedJson } from './fetch';
import type { CastEntry } from './cast';
import { lineageOf } from './species';
import { outlineOf } from './outline';

const PHYLOPIC = 'https://api.phylopic.org';
/** Licences that ask for no more than a credit, which the page gives. */
const OPEN_LICENCE = /publicdomain|licenses\/by\/\d/;
const PAGE_SIZE = 30;
const IMAGE_ID = /^[0-9a-f]{8}-/;

interface Image {
  attribution: string | null;
  _links: { license: { href: string }; vectorFile: { href: string }; self: { title: string } };
}

const isOpen = (image: Image | null | undefined): image is Image => OPEN_LICENCE.test(image?._links.license.href ?? '');

async function currentBuild(): Promise<number> {
  return (await cachedJson<{ build: number }>(`${PHYLOPIC}/`)).build;
}

/** The first usable image of a GBIF group, or undefined if PhyloPic has none. */
async function imageOf(gbifKey: number, build: number): Promise<Image | undefined> {
  const query = `build=${build}&embed_primaryImage=true`;
  const node = await cachedJson<{ uuid: string; _embedded: { primaryImage: Image | null } }>(
    `${PHYLOPIC}/resolve/gbif.org/species/${gbifKey}?${query}`,
  ).catch(() => null);
  if (!node) return undefined;
  if (isOpen(node._embedded.primaryImage)) return node._embedded.primaryImage;
  const images = await cachedJson<{ _embedded: { items: Image[] } }>(
    `${PHYLOPIC}/images?build=${build}&filter_clade=${node.uuid}&page=0&embed_items=true`,
  ).catch(() => null);
  return images?._embedded.items.slice(0, PAGE_SIZE).find(isOpen);
}

/** The image a cast entry asks for by its id, or the nearest on the tree of life to its species or chosen group. */
async function findImage({ scientific, drawnAs }: CastEntry, build: number): Promise<Image> {
  if (drawnAs && IMAGE_ID.test(drawnAs)) return cachedJson<Image>(`${PHYLOPIC}/images/${drawnAs}?build=${build}`);
  const { key, above } = await lineageOf(drawnAs ?? scientific);
  for (const group of [key, ...above]) {
    const image = await imageOf(group, build);
    if (image) return image;
  }
  throw new Error(`PhyloPic has no silhouette near ${scientific}`);
}

/** An animal's silhouette, with who drew it; null for a plant. */
export async function bakeShape(entry: CastEntry): Promise<Shape | null> {
  if (entry.form) return null;
  const image = await findImage(entry, await currentBuild());
  const outline = outlineOf(await cached(image._links.vectorFile.href));
  return { ...outline, credit: image.attribution ?? 'Unknown', licence: image._links.license.href };
}
