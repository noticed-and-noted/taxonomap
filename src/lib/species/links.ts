/**
 * Links to a species' About on the map. A pre-rendered species also has an address of its own,
 * /species/{key}/{slug}, which opens the same About (see lib/map-page).
 */
import type { SiblingSpecies } from './data';

/** key → slug of every pre-rendered species. */
export type SpeciesManifest = Record<string, string>;

/** How every link to About on the map starts; the taxon's key follows. */
export const ABOUT_LINK_START = '/?panel=about&taxon=';

/** Link to a taxon's About in the map's side panel. */
export const aboutPath = (key: number): string => `${ABOUT_LINK_START}${key}`;

/** Path of a species' page: its pre-rendered one if the manifest lists it, else its About. */
export function speciesPath(key: number, manifest: SpeciesManifest): string {
  const slug = manifest[String(key)];
  return slug ? `/species/${key}/${slug}/` : aboutPath(key);
}

/** A similar species, and where its name links to. */
export interface SimilarItem extends SiblingSpecies {
  href: string;
}

/** Similar species with their page links. */
export function similarItems(siblings: readonly SiblingSpecies[], manifest: SpeciesManifest): SimilarItem[] {
  return siblings.map((sibling) => ({ ...sibling, href: speciesPath(sibling.key, manifest) }));
}
