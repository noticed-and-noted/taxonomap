/** Opening the app's stores afresh, as a page load would. */

/**
 * Goes to an address and forgets the loaded modules, so the next import reads its stores from there.
 * @param address The path and query, such as `/?taxon=212`.
 */
export async function openAddress(address: string): Promise<void> {
  // The last stores may still have a URL write pending, which would land on this address as the fresh stores load.
  (await import('~/stores/url-sync')).__resetUrlSync();
  vi.resetModules();
  history.replaceState(null, '', address);
}
