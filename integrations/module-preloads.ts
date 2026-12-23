/**
 * Lists each page's island scripts in its <head> after the static build.
 *
 * Astro only names an island's own file in the HTML, so the browser finds the files that one imports a round trip at
 * a time, and MapLibre (the largest) last of all. Listing them lets every download start with the page.
 */
import { existsSync } from 'node:fs';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';

const ASSETS_FOLDER = '_astro';
const ISLAND_SCRIPT = /<astro-island[^>]*>/g;
const SCRIPT_URL = /(?:component|renderer)-url="\/_astro\/([^"]+)"/g;
const STATIC_IMPORT = /(?:\bfrom|\bimport)\s*["'`]\.\/([^"'`]+\.js)["'`]/g;
/** Drawn map pages; the tree's stays hidden and loads no MapLibre. */
const SHOWN_MAP = 'data-map="full"';
const MAPLIBRE_SCRIPT = /^maplibre-gl\.[^/]*\.js$/;
const MAPLIBRE_WORKER = /^maplibre-gl-worker\.[^/]*\.mjs$/;

/** The files a built script imports as it starts (not those it loads later with `import()`). */
const staticImports = (code: string) => [...code.matchAll(STATIC_IMPORT)].map((match) => match[1]!);

/** Reads built scripts and works out everything a set of them needs. */
function createImportGraph(assetsDir: string) {
  const imports = new Map<string, Promise<string[]>>();

  const importsOf = (file: string) => {
    let pending = imports.get(file);
    if (!pending) {
      pending = readFile(join(assetsDir, file), 'utf8').then(staticImports);
      imports.set(file, pending);
    }
    return pending;
  };

  return async function withImports(entries: Iterable<string>): Promise<string[]> {
    const found = new Set(entries);
    // A Set visits what is added to it during the loop.
    for (const file of found) for (const imported of await importsOf(file)) found.add(imported);
    return [...found];
  };
}

/** The scripts a page's islands start from. */
function islandScripts(html: string): string[] {
  const islands = html.match(ISLAND_SCRIPT) ?? [];
  return islands.flatMap((island) => [...island.matchAll(SCRIPT_URL)].map((match) => match[1]!));
}

const preloadLink = (file: string, attributes = '') =>
  `<link rel="modulepreload" href="/${ASSETS_FOLDER}/${file}"${attributes}>`;

/** MapLibre and its worker, after the page's own scripts in the queue: the controls work before the map does. */
function mapPreloads(assets: readonly string[]): string[] {
  const script = assets.find((file) => MAPLIBRE_SCRIPT.test(file));
  const worker = assets.find((file) => MAPLIBRE_WORKER.test(file));
  return [
    ...(script ? [preloadLink(script, ' fetchpriority="low"')] : []),
    ...(worker ? [preloadLink(worker, ' as="worker" fetchpriority="low"')] : []),
  ];
}

/** Astro integration that adds the module preloads to every built page with islands. */
export default function modulePreloads(): AstroIntegration {
  return {
    name: 'taxonomap:module-preloads',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const outDir = fileURLToPath(dir);
        const assetsDir = join(outDir, ASSETS_FOLDER);
        if (!existsSync(assetsDir)) return;
        const assets = await readdir(assetsDir);
        const withImports = createImportGraph(assetsDir);
        const files = await readdir(outDir, { recursive: true });
        const pages = files.filter((file) => file.endsWith('.html'));

        for (const page of pages) {
          const path = join(outDir, page);
          const html = await readFile(path, 'utf8');
          const scripts = await withImports(islandScripts(html));
          const links = scripts.map((file) => preloadLink(file));
          if (html.includes(SHOWN_MAP)) links.push(...mapPreloads(assets));
          if (links.length)
            await writeFile(
              path,
              html.replace('</head>', () => `${links.join('')}</head>`),
            );
        }

        logger.info(`checked ${pages.length} pages`);
      },
    },
  };
}
