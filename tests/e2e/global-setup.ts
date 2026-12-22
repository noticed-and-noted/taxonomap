/** Refuse to run against a build of the live site: the journeys expect the fake world's data. */
import { existsSync } from 'node:fs';
import { MCR } from 'monocart-coverage-reports';
import { coverageOptions, isCoverageOn } from './coverage';

export default async function globalSetup() {
  if (!existsSync('dist/species/2490719/turdus-merula/index.html')) {
    throw new Error('dist/ is not an e2e build. Run `pnpm build:e2e` first (it builds against tests/e2e/fake).');
  }
  if (isCoverageOn) MCR(coverageOptions).cleanCache();
}
