/**
 * Copies baked maps (Richness's, or the dots trial's) into the built site, where a local build or the e2e build has
 * them. In CI the deploy job adds them instead (`.github/workflows/ci.yml`), so that hundreds of megabytes don't pass
 * through every build.
 */
import { cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';

/**
 * Astro integration that adds one kind of baked map to the site.
 * @param name Where the site serves them: `richness` for /richness.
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
