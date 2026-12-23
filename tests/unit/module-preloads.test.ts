/** The module preloads the build adds: every script a page's islands need, and MapLibre where the map shows. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import modulePreloads from '../../integrations/module-preloads';

let outDir: string;

/** Writes the built files, runs the integration's build hook over them, and returns each page's preloaded files. */
async function build(files: Record<string, string>) {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(outDir, file)), { recursive: true });
    writeFileSync(join(outDir, file), content);
  }
  const hook = modulePreloads().hooks['astro:build:done'] as (options: object) => Promise<void>;
  await hook({ dir: pathToFileURL(`${outDir}/`), logger: { info: vi.fn() } });
  return (page: string) => readFileSync(join(outDir, page), 'utf8');
}

const preloaded = (html: string) =>
  [...html.matchAll(/modulepreload" href="\/_astro\/([^"]+)"/g)].map(([, file]) => file);

const island = (component: string) =>
  `<astro-island component-url="/_astro/${component}" renderer-url="/_astro/client.js"></astro-island>`;
const page = (body: string) => `<html><head><title>Page</title></head><body>${body}</body></html>`;

const SCRIPTS = {
  '_astro/Map.js': 'import{a}from"./shared.js";import"./side.js";const later=()=>import("./later.js");',
  '_astro/client.js': 'import{b}from"./shared.js";',
  '_astro/shared.js': 'import{c}from"./Map.js";export{c as d}from"./deep.js";',
  '_astro/side.js': '',
  '_astro/deep.js': '',
  '_astro/later.js': '',
};
const MAPLIBRE = { '_astro/maplibre-gl.ab-1.js': '', '_astro/maplibre-gl-worker.cd_2.mjs': '' };

beforeEach(() => (outDir = mkdtempSync(join(tmpdir(), 'preloads-'))));
afterEach(() => rmSync(outDir, { recursive: true, force: true }));

describe('module preloads', () => {
  it('lists what each page’s islands import, but not what they load later', async () => {
    const read = await build({
      ...SCRIPTS,
      ...MAPLIBRE,
      'tree/index.html': page(`<div data-map="hidden">${island('Map.js')}</div>`),
      'near/index.html': page(island('Map.js')),
      'plain/index.html': page('<p>No islands</p>'),
    });
    const files = preloaded(read('tree/index.html'));
    expect(files.toSorted()).toEqual(['Map.js', 'client.js', 'deep.js', 'shared.js', 'side.js']);
    expect(preloaded(read('near/index.html'))).toEqual(files);
    expect(read('plain/index.html')).toBe(page('<p>No islands</p>'));
  });

  it('adds MapLibre and its worker, at low priority, where the map shows', async () => {
    const files = { ...SCRIPTS, 'index.html': page(`<div data-map="full">${island('Map.js')}</div>`) };
    expect(preloaded((await build(files))('index.html'))).toHaveLength(5);

    const html = (await build({ ...files, ...MAPLIBRE }))('index.html');
    expect(html).toContain('href="/_astro/maplibre-gl.ab-1.js" fetchpriority="low">');
    expect(html).toContain('href="/_astro/maplibre-gl-worker.cd_2.mjs" as="worker" fetchpriority="low"></head>');
  });

  it('leaves a build with no scripts alone', async () => {
    const html = page(island('Map.js'));
    expect((await build({ 'index.html': html }))('index.html')).toBe(html);
  });
});
