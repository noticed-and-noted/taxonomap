/** Reads the compressed files in src/data/gis. */

/**
 * Loads and unpacks one.
 * @throws Error when it can't be loaded.
 */
export async function loadPacked(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Map data: ${url} answered ${response.status}`);
  const unpacked = response.body.pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(unpacked).arrayBuffer());
}
