/** The integration that adds baked maps to a build. */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import bakedMaps from '../../integrations/baked-maps';

let folder: string;
const logger = { info: vi.fn() };

function build(maps: string) {
  const hook = bakedMaps('dots', join(folder, maps)).hooks['astro:build:done'] as unknown as (options: object) => void;
  hook({ dir: pathToFileURL(`${folder}/dist/`), logger });
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'dots-'));
  mkdirSync(join(folder, 'dist'));
});

afterEach(() => {
  rmSync(folder, { recursive: true });
});

it('copies the maps into the site', () => {
  mkdirSync(join(folder, 'maps'));
  writeFileSync(join(folder, 'maps/index.json'), '{}');
  build('maps');
  expect(existsSync(join(folder, 'dist/dots/index.json'))).toBe(true);
});

it('says so when there are none', () => {
  build('none');
  expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('no baked dots maps'));
  expect(existsSync(join(folder, 'dist/dots'))).toBe(false);
});
