/**
 * Copies the baked richness maps into the built site, where a local build or the e2e build has them. In CI the deploy
 * job adds them instead (`.github/workflows/ci.yml`), so that hundreds of megabytes don't pass through every build.
 */
import { cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';

/**
 * Astro integration that adds the maps to the site as /richness.
 * @param folder Where `scripts/richness/bake.py` wrote them, if it has.
 */
export default function richnessData(folder: string): AstroIntegration {
  return {
    name: 'taxonomap:richness-data',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        if (!existsSync(folder)) return logger.info('no baked richness maps: /prototype/richness will say so');
        cpSync(folder, fileURLToPath(new URL('richness', dir)), { recursive: true });
        logger.info(`added the richness maps from ${folder}`);
      },
    },
  };
}
