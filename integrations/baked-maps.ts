/**
 * Copies baked map files (the dots') into the built site, for the e2e build and any local build with `DOTS_DIR` set.
 * The deployed app reads them from storage of their own instead (`PUBLIC_DOTS_BASE`).
 */
import { cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';

/**
 * Astro integration that adds one kind of baked map to the site.
 * @param name Where the site serves them: `dots` for /dots.
 * @param folder Where the bake wrote them, if it has.
 */
export default function bakedMaps(name: string, folder: string): AstroIntegration {
  return {
    name: `taxonomap:baked-maps-${name}`,
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        if (!existsSync(folder)) return logger.info(`no baked ${name} maps: the page will say so`);
        cpSync(folder, fileURLToPath(new URL(name, dir)), { recursive: true });
        logger.info(`added the ${name} maps from ${folder}`);
      },
    },
  };
}
