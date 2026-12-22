/**
 * The map page's addresses: `/`, and each pre-rendered species' own `/species/{key}/{slug}`, which is the map with that
 * species' About open. The species address holds what `/?panel=about&taxon={key}` would, for as long as About is on it.
 */
export const MAP_PATH = '/';
export const MAP_TITLE = 'Taxonomap app';
export const MAP_HEADING = 'Global map of species occurrence records';
/** The map page's (visually hidden) `h1`. */
export const MAP_HEADING_ID = 'map-heading';

const SPECIES_ADDRESS = /^\/species\/(\d+)\/[^/]+\/?$/;

/** The taxon key a species address is for, or null for any other path. */
export function speciesAddressKey(path: string): string | null {
  return SPECIES_ADDRESS.exec(path)?.[1] ?? null;
}

/** Whether a path shows the map. */
export function isMapPath(path: string): boolean {
  return path === MAP_PATH || speciesAddressKey(path) !== null;
}

/** The map params an address asks for: its query, plus the open About that a species address stands for. */
export function addressParams({ pathname, search }: Pick<URL, 'pathname' | 'search'>): URLSearchParams {
  const params = new URLSearchParams(search);
  const taxonKey = speciesAddressKey(pathname);
  if (taxonKey) {
    params.set('panel', 'about');
    params.set('taxon', taxonKey);
  }
  return params;
}

/**
 * The address for the map's params: the species address it is on while they still have its About open, else `/`.
 * @param path The map path the browser is on.
 */
export function addressFor(path: string, params: URLSearchParams): { pathname: string; search: string } {
  const rest = new URLSearchParams(params);
  const isStillAbout = params.get('panel') === 'about' && params.get('taxon') === speciesAddressKey(path);
  if (isStillAbout) {
    rest.delete('panel');
    rest.delete('taxon');
  }
  return { pathname: isStillAbout ? path : MAP_PATH, search: rest.toString() };
}

/** Names the page as the map's own, once it leaves a species address without loading a page. */
export function nameMapPage(): void {
  document.title = MAP_TITLE;
  const heading = document.getElementById(MAP_HEADING_ID);
  if (heading) heading.textContent = MAP_HEADING;
}
