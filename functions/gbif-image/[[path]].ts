/**
 * A photo from GBIF's image cache, served from our own domain at /gbif-image/{size}/occurrence/{key}/media/{md5}.
 * GBIF's cache sends no CORS headers, so the share image's canvas can't read its photos; from here they are
 * same-origin. Only paths shaped like the cache's own pass, so this fetches nothing else.
 */
const GBIF_IMAGE_CACHE = 'https://api.gbif.org/v1/image/cache/';

/** A thumbnail size ("800x", "1200x800"), then the record's key and the md5 of the photo's URL. */
const CACHED_PHOTO_PATH = /^\d+x\d*\/occurrence\/\d+\/media\/[0-9a-f]{32}$/;

/** A photo never changes under one path, so the browser keeps it for 30 days. */
const PHOTO_CACHE_CONTROL = 'public, max-age=2592000';

const NOT_FOUND = 404;
const BAD_GATEWAY = 502;

interface Context {
  /** Pages gives a catch-all route's segments as an array. */
  params: { path?: string | string[] };
}

/**
 * Pages Function passing a cached photo on from GBIF.
 * @returns The photo, 404 for a path that isn't one (or a photo GBIF lacks), or 502 when GBIF fails or sends no image.
 */
export async function onRequestGet({ params }: Context): Promise<Response> {
  const path = [params.path ?? []].flat().join('/');
  if (!CACHED_PHOTO_PATH.test(path)) return new Response('Not found', { status: NOT_FOUND });

  // Unreachable: null, answered as any other failure of GBIF's.
  const upstream = await fetch(GBIF_IMAGE_CACHE + path).catch(() => null);
  if (!upstream) return new Response('Photo not available', { status: BAD_GATEWAY });
  const contentType = upstream.headers.get('Content-Type') ?? '';
  if (!upstream.ok || !contentType.startsWith('image/')) {
    const status = upstream.status === NOT_FOUND ? NOT_FOUND : BAD_GATEWAY;
    return new Response('Photo not available', { status });
  }
  return new Response(upstream.body, {
    headers: { 'Content-Type': contentType, 'Cache-Control': PHOTO_CACHE_CONTROL },
  });
}
