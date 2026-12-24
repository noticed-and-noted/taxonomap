/** Fetches for the Rewild bake, a few at a time, kept on disk so a stopped bake carries on where it was. */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import pLimit from 'p-limit';

const CACHE_DIR = '.cache/rewild';
const MAX_TRIES = 6;
const FIRST_PAUSE_MS = 2000;
const TOO_MANY_REQUESTS = 429;
const SERVER_ERROR = 500;
/** iNaturalist asks for about one request a second; the others get the same courtesy, a few at once. */
const PAUSE_MS = 1000;

const limits = new Map<string, ReturnType<typeof pLimit>>();
const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function download(url: string): Promise<string> {
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const response = await fetch(url).catch(() => null);
    if (response?.ok) return response.text();
    if (response && response.status < SERVER_ERROR && response.status !== TOO_MANY_REQUESTS)
      throw new Error(`${url} answered ${response.status}`);
    await pause(FIRST_PAUSE_MS * 2 ** attempt);
  }
  throw new Error(`No answer from ${url}`);
}

/** A URL's text, from disk if it was fetched before. */
export async function cached(url: string): Promise<string> {
  const file = join(CACHE_DIR, createHash('md5').update(url).digest('hex'));
  const saved = await readFile(file, 'utf8').catch(() => null);
  if (saved !== null) return saved;
  const { host } = new URL(url);
  const limit = limits.get(host) ?? pLimit(host === 'api.inaturalist.org' ? 1 : 3);
  limits.set(host, limit);
  const body = await limit(() => download(url).finally(() => pause(PAUSE_MS)));
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(file, body);
  return body;
}

/** A URL's JSON, from disk if it was fetched before. */
export const cachedJson = async <Body>(url: string): Promise<Body> => JSON.parse(await cached(url)) as Body;
