# Taxonomap architecture

How the code fits together, and where to make the common changes. Read this before adding a feature. `docs/design-system.md` covers how things look; `CLAUDE.md` covers the code standards.

The code is the source of truth. If this file and the code disagree, fix this file.

## The shape of the app

Taxonomap is a static site. Astro pre-renders every page at build, Vue islands handle the interactive parts, and the browser calls GBIF and the other services directly. There is no application server.

The build itself makes no external requests. `pnpm bake` fetches the data the build needs once and saves it to `.cache/baked`; `pnpm build` reads those files. CI bakes daily.

| Folder            | Holds                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------- |
| `src/pages`       | Routes: pages (`.astro`) and build-time endpoints (`.json.ts`, `.png.ts`)              |
| `src/layouts`     | Page frames: `BaseLayout`, `AppShell` (map routes), `PageShell` (content pages)        |
| `src/components`  | Vue and Astro components, by atomic level (see [Components](#components))              |
| `src/stores`      | Shared state as Nano Stores atoms, most of them synced to the URL or `localStorage`    |
| `src/composables` | Vue composables (`use*.ts`) shared by several components                               |
| `src/lib`         | Framework-free logic, one folder per concern: `gbif`, `inat`, `map`, `photos`, `bake`… |
| `src/styles`      | Design tokens and global CSS                                                           |
| `integrations`    | Astro integrations (the module preloads, the service worker, the baked maps)           |
| `functions`       | Cloudflare Pages Functions (the photo proxy for the share image)                       |
| `scripts`         | Command-line scripts (`pnpm bake`, `pnpm ioc-names`, `pnpm gis-land`)                  |
| `tests/unit`      | Vitest tests for everything in `src/**/*.ts`                                           |
| `tests/e2e`       | Playwright journeys against a fake GBIF (`tests/e2e/fake`)                             |
| `tests/contract`  | Live checks that GBIF still answers the way the client expects (weekly in CI)          |

## Pages and islands

| Route                   | Page                         | What it is                                                            |
| ----------------------- | ---------------------------- | --------------------------------------------------------------------- |
| `/`                     | `index.astro`                | The map explorer: `AppShell` plus the `ExplorerOverlay` view          |
| `/tree`                 | `tree.astro`                 | Tree of Life: `AppShell` with the map hidden, plus `TreeExplorer`     |
| `/near`                 | `near.astro`                 | What's near you                                                       |
| `/species/{key}/{slug}` | `species/[key]/[slug].astro` | The map with that species' About open (top `SPECIES_PRERENDER_COUNT`) |
| `/data/*.json`          | `data/[snapshot].json.ts`, … | Baked snapshots the browser loads                                     |
| `/og/species/{key}.png` | `og/species/[key].png.ts`    | Open Graph cards, drawn with satori at build                          |
| `/icons/*.png`          | `icons/[name].png.ts`        | App icon cuts, drawn from `docs/brand/app-icon.svg`                   |

The site uses Astro's `ClientRouter`, so moving between pages swaps the page without a reload. `AppShell` puts the map island (`MapCanvas.vue`) in a `transition:persist` slot: the map, its WebGL context and its loaded tiles survive the move from `/` to `/tree` and back. The header and the page's own content sit over it in one `.floating-layer`, which on the map casts a single shadow for everything floating (see Shadow in `design-system.md`).

Islands don't import each other. They talk through stores.

The map island is the wiring between those stores and MapLibre. What it does with the map lives in `src/lib/map` as functions that take the map (`camera.ts` for flights, `screen.ts` for what's in view, `recordZoom.ts`, `attribution.ts` and so on), so each is unit-tested with a stand-in map. Put new map behaviour there too, and keep `MapCanvas.vue` to listening and calling. The occurrence layer (`occLayer.ts`) loads the hex tiles in view, then a ring around them, and keeps them by URL; it asks nothing for a tile inside a coarser tile of the same records that came back empty (a tile and its padding lie within any coarser one's), nor, from level 4, for a tile more than two cells from any recorded cell in the records' world tile (one zoom-0 tile of about 90 km cells per filter, asked for once and shared by layers with the same tile cache; read on the hex worker into one flag per world cell; `src/lib/map/worldCells.ts`), so Explore and Near me skip oceans and places a filter has no records, and nothing at all while Spread draws the map in its place (`isIdle`, from `$spreadDrawsMap`).

### How the hexes reach the map

The hexes' cells don't pass through the page's main thread on their way to the map, as copying them there stalled frames:

1. The hex worker (`hexWorker.ts`, asked through `hexDecoder.ts`) decodes each GBIF tile. It keeps the cells to draw from, and hands the page the same cells packed in flat arrays (`HexTile` in `hexTile.ts`), which the page reads for tips, picks and colour bins.
2. MapLibre draws the hexes from vector tiles at `hexes://` URLs, a protocol of our own (`answerHexTile` in `hexSource.ts`, registered by `MapCanvas.vue`) that makes no request. The occurrence layer works out which GBIF tiles lie under the one asked for, and the worker builds it from them (`hexTileEncoder.ts`), each cell counted as its home tile counts it.
3. The style has two places for hexes (`HEX_SLOTS` in `style.ts`). When the grid level or the filters change, the new set loads unseen in one (opacity 0) while the last stays up in the other, and `HexSource` swaps them in a single frame: once the new set's tiles are all in or, for a coarser set or another filter's, after a second if it has some cells. Use `shownHexSlot` for the layer that shows now, `setHexesVisible` to hide the hexes, and `paintHexLayer` to colour both.

The grid level changes during a zoom, not only at its end, and a fast zoom out loads the level it is heading for straight away (`#levelToPassInto`), as each one it passes would be gone before it loaded. That is a guess, and may overshoot, so its hexes stay unseen until the view calls for cells that large (`levelInView` in `HexSourceOptions`): shown early, they flash at the wrong size. So that zooming out finds hexes waiting, the next coarser level's tiles over the view load last, after its ring; a flight passes only through levels whose view is loaded. A map that draws the hexes needs `HEX_MAP_OPTIONS`, or MapLibre goes on showing slices of tiles since built again. To clear the hex layer's filter pass `undefined`: MapLibre lays out every tile again on `null`, even with no filter set.

### Globe or flat

`$mapShape` (`src/stores/map-shape.ts`) says which the map is, a globe until the viewer picks flat, and `applyMapShape` (`src/lib/map/mapShape.ts`) puts it on the map as MapLibre's `globe` or `mercator` projection. Four things differ on the flat map, so allow for them in new map code:

- A zoom is one size on screen at every latitude, where the globe's grows towards the poles. Ask `isMapFlat()` before adjusting a zoom with `zoomDrop` or measuring by the globe's radius (`camera.ts`); the hexes' grid level follows the equator's (`latitude` in `OccLayerOptions`).
- The world repeats sideways, so a longitude read from the map can pass 180: `wrap()` it before storing it or looking up a cell.
- For the same reason, find where a place falls on screen with `pointOf` (`screen.ts`), which takes the copy nearest the middle, not MapLibre's `project`.
- MapLibre draws our own WebGL layers in one copy of the world only, so they draw themselves in each with `drawInEachWorld` (`hexPrograms.ts`).

### What a map frame draws

Anything on the map is drawn again on every frame it moves, so the work is kept to what shows:

- MapLibre clips each visible source to its tiles twice a frame, even an empty source. Hover, selection, Near me's circle and Spread therefore have their layers hidden while they hold nothing: set their data with `drawOverlay` (`style.ts`), or call `showOverlay` where the data is set another way.
- The atmosphere is worked out for every pixel. `trimAtmosphere` in `MapCanvas.vue` turns it off for the zooms where the globe fills the canvas, as only the rim shows it.
- Finding the tiles in view asks for hundreds of places while dragging. `viewOf` (`screen.ts`) answers from the globe's geometry (`globeView.ts`), and falls back to MapLibre's `project` and `unproject` on a flat or turned map.

## State

All shared state lives in Nano Stores atoms under `src/stores`. Components read them with `useStore` from `@nanostores/vue`.

There are three kinds:

1. **URL state** (`urlAtom` in `src/stores/url-sync.ts`). Each atom is bound to one query-string key through a codec (`codecs.int`, `codecs.setOf`, `codecs.intSet` and so on), which parses and serialises it. The URL is the source of truth, so any view can be shared as a link and the back button works.
   - `history: 'push'` (the default) makes each change a back-button step. `'replace'` (the map view) is throttled and adds none.
   - `scope: 'map'` keys belong to `/`. Other pages leave them out of their URL but keep them, and put them back on the way to the map.
   - Defaults are left out of the URL.
2. **Viewer preferences** (`ramp.ts`, `hex-opacity.ts`, `reading.ts`, `onboarding.ts`, `fit-search.ts`, `map-shape.ts` for a globe or flat map, `release-dot.ts` for the version whose release the viewer has seen). Saved in `localStorage`; wrap every read and write in `try`/`catch`, as the existing stores do.
3. **Messages between islands** (`map-messages.ts`). Plain atoms one island publishes and another listens to: the selected hex's geometry, the map bounds, one-shot requests such as `$flyTo`.

The explorer's URL state is in `src/stores/explorer.ts`, and the filter list built on it in `src/stores/filters.ts`.

The map page has four modes: Explore, Near me, Analyse and GIS (`src/stores/mode.ts`). Near me keeps its `?near=1` key so old links work, Analyse adds `?analyse=1` and GIS `?gis=1`; `$mode` reads the three as one. Switch with `setMapMode`, which resets the mode being left in the same history step. Entering Analyse or GIS clears every filter, saving them (`saveFilters`), and leaving puts them back (`restoreFilters`), except that View in Explore carries Analyse's own filters over instead. As the map opens, `settleModeLink` tidies a link in place, with no history step (`settleLink` in `url-sync.ts`): it drops Analyse's keys when `?near=1` wins, clears the filters Analyse lacks from an Analyse link, and rewrites any value the stores corrected (a backwards `?ayr=`, say). Analyse then offers only the How group (less its Citizen science only toggle, which Analyse's own Sources setting replaces) and Where's location accuracy (`ANALYSE_FILTER_GROUPS`, read by the rail and the phone Filters sheet through `$visibleFilterGroups`), and its migration queries are built from `$analyseKeptFilter` (only the filters it offers, so a filter left set elsewhere can't narrow them unseen), so those filters narrow them too. Spread offers no filter group (and `$activeFilterCount` counts only the groups on offer): it takes every record of the species, as only GBIF's plain density tiles count each cell's records year by year, and they can't apply the other filters. Whether Near me's and Analyse's panels are showing (`$nearPanelOpen`, `$analysePanelOpen`) and Near me's record total (`$nearTotal`) are plain atoms, so the phone's bottom button can reopen a panel and show its count. The Tree of Life's sheet height on phones is one too (`$treeSheetSnap` in `src/stores/tree.ts`), as Back mounts the island afresh. The page the tree was opened from is another (`$treeReturnPath` in `src/stores/tree-return.ts`, noted by BaseLayout as a link leads to the tree), which `TreeBackLink.vue` links to in the installed app.

About (`?panel=about&taxon=212`, `src/stores/about.ts`) is a view of Explore's side panel or phone sheet, not a mode: the map is filtered to that one taxon, and `?about=` holds the tab (left out on Overview). Link to it with `aboutPath(key)`: on the map such links open in place (`openAboutFromLink`), elsewhere they load the map. Opening it is one history step and remembers the map's link just before, so Back (`closeAbout`) returns to that panel, cell and filters, or to all records when a link opened it. `$tuckedAboutKey` and `$isAboutBehind` bring it back from the panel's tab and from its records or cells. Its data is loaded live (`useAboutSpecies` over `loadSpeciesData`), each part asked for as soon as what it needs is known (the figures by the key alone; the photos, sounds and name meanings by the taxon, from `loadLiveTaxon`), with its own figures, so filters such as When change the map but not About. A pre-rendered species also has an address of its own.

A species address (`/species/{key}/{slug}/`, `src/lib/map-page.ts`) is the map page under another name: it stands for `/?panel=about&taxon={key}`, and `url-sync.ts` reads and writes it that way. It lasts while About is open on that species; anything else moves to `/` with the usual params, in the same history step. The page has its own title, canonical link, share card and structured data, and `SpeciesPage.vue` puts everything About says in the HTML as the explorer island's fallback, for search engines and readers without JavaScript. The page also carries the baked data (`src/lib/species/baked.ts`), so the live About that takes over asks neither GBIF nor Wikipedia for it. Ask `isMapPath`, not `pathname === '/'`, whether a path is the map. Old links to species without a page, `/species/view/{key}` included, open their About through the 404 page: Cloudflare Pages leaves `:key` unfilled in the query of a `public/_redirects` target, so a rule there would lose the species.

Analyse has two tabs (`$analyseTab`, `?atab=richness`; Time series when left out, as in older links). `showAnalyseTab` takes the leaving tab's choices out of the URL and brings the other's back, so with Richness open there is no species, and everything Time series drives rests. Richness is described under [Richness maps](#richness-maps).

Time series' choices live in `src/stores/analyse.ts`: the species (`?ak=`), the view (`?av=migration|spread`) and its year range (`?ayr=2010-2020`, apart from the When filter; left out at the default, `ANALYSE_FIRST_YEAR` to this year). The Years slider runs from 1900 (`ANALYSE_EARLIEST_YEAR`) and spans at most 30 years (`ANALYSE_MAX_YEARS`; moving one handle past it pulls the other along, and `clampYears` holds a URL to both, keeping its last year) over a chart of the species' mapped records each year (`mappedRecordsByYear`, one `year` facet over records with coordinates), and the default starts in 2000. `setMapMode` drops them from the URL when Analyse is left, keeping them in memory (`keepAnalyse`) with the How and Where filters Analyse keeps, the map's view and whether its panel showed; coming back to Analyse in the same visit puts them all back (`restoreAnalyse`), so a trip to Explore (View in Explore on a pinned cell, say) returns to the analysis as it was. The picker opens with a hand-picked list (`src/lib/analyse/starting-species.ts`, keys matched once with `species/match`); typing narrows that list and searches every species through `useNameSearch` as it does, the GBIF hits listed below the picks. `src/data/migration/migration.json` is the static migration lookup: `src/lib/analyse/migration.ts` loads it on first use, as its own small file, to tag species found by searching (Migrates, or Partly migrates), and the results credit EOL's sources. `src/data/griis/griis.json` is the same kind of lookup for introduced and invasive countries, from the GRIIS Country Compendium: `introducedRange` in `src/lib/species/introduced.ts` loads it on first use for the species page's introduced range, Analyse's country table (a mark on each country where it is introduced or invasive) and, through `introducedTags` in `src/lib/analyse/introduced.ts`, the picker's Introduced and Invasive tags. Unit tests keep the hand-picked examples' tags in step with both tables. Migration's month is `?am=` (1 to 12). The map draws `$mapFilter` (`src/stores/map-filter.ts`), not `$occurrenceFilter`: in Analyse with a species it is that species in Analyse's years under the kept filters (`$analyseFilter`), plus the month in Migration, which the density tiles can't apply, so those tiles come from the adhoc endpoint. `$mapUpcoming` hands the occurrence layer Migration's next month (the next two while the timeline plays, `$analysePlaying`), whose view and ring tiles it loads after its own (not counted as loading), so the on button, and playing, find them waiting with nothing to fetch. A click on a cell in Analyse with a species picked (or Enter, at the crosshair) pins its tip (`AnalyseCellTip.vue`, loaded by `useAnalyseCell`: the cell's country, top sources and recorders for the step on the map, and its records by month or by year; on phones shown in Analyse's sheet instead: `MapCanvas` teleports it into the sheet's `.analyse-cell-sheet`, and `$analyseCellPinned` in `src/stores/mode.ts` tells `AnalysePanel` it is there, or the map to close it, and `$analyseCellPoint` gives the sheet's subtitle where it was picked), with View in Explore (`exploreAnalyseCell` in `src/stores/analyse-explore.ts`, which turns off Explore's Citizen science filter, `?cs=1`, as Analyse counts every source; from Spread, `MapCanvas` also flies to a zoom whose grid is the cells' level (`$spreadLevel`), so Explore draws the cell's own grid around it); with none picked, a click shows the plain count, as hovering does. Playback (`useAnalysePlayback`, run by `AnalysePanel` so it carries on as the panel closes and `AnalyseFloatingPlayer` takes over, or on phones `AnalyseDialTray`, teleported onto the bottom row's `.phone-tray` and spun by `useDialSpin`; built on `usePlayback`; the bars and their values in words come from `useMigrationMeasure` and `useSpreadMeasure`, so the panel and the player read them alike) steps once per the Playback setting's interval (`?apl=slow|normal|fast`, `PLAYBACK_SPEEDS` in `src/lib/analyse/timeline.ts`: every 2 s, 1 s or 0.5 s) and never before the map has drawn the last step; `wrapStep` in `src/lib/analyse/timeline.ts` loops the steps. Spread (`src/lib/analyse/spread.ts`) draws Explore's own cells at the map's grid level, held between `SPREAD_GRID_LEVEL` (4, about 90 km across) and `SPREAD_FINEST_LEVEL` (7, about 11 km; `spreadLevel`), so a cell opened in Explore is one of Explore's. A taxon whose tiles carry no years (`hasYearCounts` on the summary false) loads its finer cells a year at a time instead (`loadsByStep`, `loadSpreadStep`): density tiles of the records up to the year, up to each of the two years before it and up to the range's start, so each step asks for one new tile per tile in view, the rest kept; the share card stays at level 4, where the cells hold every year, for its GIFs. GBIF's density tiles carry each cell's records year by year (a property per year beside `total`, `"0"` for records with no year; ad hoc tiles carry only `total`), which `hexesOf` keeps when asked `withYears`. So Spread asks for each tile once, whatever the range, and only where it is looked at. First `loadSpreadSummary` fetches the whole-world tile (`worldTileUrl`, as many cells across as the world has at that level) into `$spreadSummary`: its cells, dated, give the bars, the timeline's range, the first-records cell counts and the nearest cell (`$spreadSummaryCells`), and they say which level-4 tiles hold records (`recordTiles`, with a margin, as the world tile snaps each record to its 512 px pixel's corner and a cell's home tile can be a cell further). Then `showSpreadTiles` (`src/stores/spread-tiles.ts`) loads Spread's own cells (`loadSpreadCells`, `hexTileUrl`, the URLs the occurrence layer asks for, each cell taken from its home tile) only for those record tiles that are in view: the map publishes its tiles at Spread's level as it moves (`$spreadViewTiles`, from `OccLayer.viewTiles`), the share preview asks for its framing at level 4 (`boundsTiles`; the map's level comes back once the card closes), a finer tile loads only under a level-4 record tile (`parentTile`), and each load covers every tile shown so far at that level (and, loading by step, that year; `useSpreadCells` asks again as the year changes) for the species and range, so only the new ones go to GBIF; a new level starts afresh, its cells replacing the last level's when they land, with their level in `$spreadLevel`, which the heat map's bins, the legend and View in Explore follow; `$spreadTilesLoading` holds playback and the legend's "no cells" until they land. GBIF leaves the years out of a common taxon's tiles (the house sparrow's, a class's); then a whole-world tile for each year, and one for the years before the range, gives the cells' years, each world cell's records shared among the cells within a cell of it, in proportion to their records over all years (`worldYearCounts`, looked for half a world pixel south-east, as the world tile snaps records to their pixel's corner; its cells are the size of Spread's but sit off them). The tiles' counts are estimates (they fall short of a live search, and a world tile places records only to within a cell), so they only colour the map; every number Spread shows is counted live or marked as an estimate. The heat map's bars count the species' mapped records each year (`mappedRecordsByYear` into `$spreadSpeciesTotals`, laid over the loaded years by `totalsOver`); a cell's tip, its change and its sparkline count the cell's years over its outline (`src/stores/spread-cell.ts`: one `year` facet per cell, and the group's there for the group share, kept for an hour, shown with a ~ until they arrive); and the first-records cell counts, which only the tiles can give, read "about" (or ~ in the legends). An empty tile, a 404 or the adhoc endpoint's 400 for an empty tile, counts as no records (`isEmptyTile`, shared with the occurrence layer). A cell's first year is when its running total reaches Analyse's minimum (`$analyseMinRecords`, `?amr=`, `MIN_RECORDS` (2) by default; `$spreadCells` recounts the loaded cells with `withMinRecords` when it changes, with no new request), which also hides heat-map cells and, through `$migrationMinRecords`, Migration's hexes (a layer filter on `total`) below it; the country table (`AnalyseCountries.vue`, placed by `AnalysePanel` under whichever view is open, so it doesn't reload as they switch) comes from one GraphQL request over all years, whatever the range (`countryYearCounts`, the `year` facet nested in each country), and a country moves the map to the species' records there. That is one world tile (and a world tile a year for a common taxon), one tile per recorded place in view, plus one GraphQL request per species. GBIF sends tiles `no-store`, so Spread keeps the tiles it has loaded (empty ones too) in memory by URL (`tileCells`), and switching view, range or measure asks for nothing new. Spread's timeline (`$spreadRange`) starts at the first year a cell appears, since a species' few early records are often one to a cell. Both views share one measure (`$analyseMeasure`, `?ame=none|group|world|species`; an old `?ame=1` reads as `group`), defined in `src/lib/analyse/effort.ts`, which sets the species' records against how much is recorded. On Migration, `useMigrationMonths` (run by `AnalysePanel`) loads the species' records each month and the measure's baseline into `$migrationMonths` (`src/stores/migration.ts`; one `month` facet each, `src/lib/analyse/months.ts`): the group share (`group`, its class as GBIF files it, `$analyseGroup`, looked up by `AnalysePanel`) turns the month bars into shares of the group's records, and `$mapBaseline` gives the occurrence layer a second filter, so each tile is fetched for the group too and every cell carries its `share`, which `shareFillColor` and the legend's share bins colour; per million (`world`, every species' records each month) and its own share (`species`, the year's records) turn the bars into rates and shares, and the map multiplies each cell's records by `$migrationRecordScale` (the months' mean total over this month's, `monthScale`) so every month is coloured as an average month on the usual record bins. Spread's map shows cells by first record or, with `?ash=1`, as a heat map of each cell's records up to the year (`heatCollection`, from the per-year counts the load keeps, binned for the cells' grid level, `$spreadLevel`, which the density legend then keys); `?asy=1` limits either to the records of the year itself (first-records cells keep their new or before colour). The heat map follows the shared measure (`?ame=`, `RECORD_MEASURES`): `group` gives each cell its `share` of the group's records there (the group's tiles where the species' cells are, and its mapped records each year counted live for the bars, `loadCountsByYear`, once the species' cells are loaded), `world` its `rate` per million mapped records of everything that year (`allRecordsByYear`, one `year` facet over records with coordinates, as the species' own totals are), and `species` its `speciesShare` of the species' own records that year (nothing to load). Adjusted, a cell counts from the range's first year, as there is no baseline for the years before it. Spread's bars follow the map's settings (`$spreadBars`): by first record, new cells on those before each year (`yearlyArrivals`) or, a year alone, the cells recorded that year (`yearlyPresence`); as a heat map, every cell's records each year or up to it, against the baseline's yearly total when adjusted (`yearlyHeat`, `totalAt`); a share of the species' own records is 100% every year, so those bars show its records. `useSpreadBaselines`, run by `AnalysePanel` beside `useSpreadCells`, loads the species' live totals, the world totals and the group counts into `$spreadSpeciesTotals`, `$spreadWorldTotals` and `$spreadGroupCounts` only while a setting needs them; until they arrive the heat map draws nothing rather than unadjusted counts. Each measure has its own bins (`SHARE_THRESHOLDS`, `RATE_THRESHOLDS`, `SPECIES_SHARE_THRESHOLDS`), set from the barn swallow's spread, and the legend titles and labels follow. `useSpreadCells`, run by `AnalysePanel` so the map keeps the spread while the phone sheet is closed, puts the summary in `$spreadSummary` and the cells in view in `$loadedSpreadCells`, which `$spreadCells` reads; `$spreadMap` (`src/stores/spread.ts`) is what the map's `spread` source draws for Spread's year (`?ay=`), sent by `drawSpreadCells` (`src/lib/map/spreadSource.ts`) as changes from the last year's cells, and while it is set the occurrence hexes are hidden, and by first record their legend gives way to `SpreadLegend.vue` (the year's new cells against all of them, as a bar split to scale, from `useSpreadMeasure`). The map's view check (`$viewCheck`) looks at the spread layer while it shows, so with no cell in view that legend finds the nearest cell from the summary's (`nearestHex`, no request) and offers `flyToNearest`, which the density legend shares (it turns the globe out to show the cell in context, or, when every cell lies within 500 km of it, `isOnlyPlace`, zooms in to 6 as a search pick does). On the heat map the density legend does the same from `$spreadHeatNearest` (`src/stores/spread-nearest.ts`, the summary's cells as plain records, as the baseline is known only where loaded), which also says when Fewest records leaves no cell drawn anywhere.

The legend's title and bins (`$legendScale` in `src/stores/legend.ts`, from `legendScale`) follow what the cells are coloured by, so `MapLegend.vue` and the share image always agree. Each occurrence hex is binned for its own grid level (`hexFillColor` in `src/lib/map/style.ts`, from the cell's `level`), not the map's, so the cells kept up while a new level loads keep their colours. With filters on outside Analyse (`$fitsColours`), `MapCanvas.vue` publishes `$densityPeak`, the busiest loaded cell's density, and the map, legend and share image fit their bins to it.

GIS mode has no filters; it is described under [GIS mode](#gis-mode).

`src/stores/map-view-mode.ts` holds the two ways to give the map more of the screen, both in Settings (`MapViewSetting.vue`) and on keys while the map has the focus (`pressViewKey`: F, H). `$isFullscreen` follows the browser's own fullscreen of the whole page. `$isMapOnly` hides everything over the map: `MapCanvas` marks itself `.map-only`, and its styles hide the floating layer and MapLibre's buttons but never the credits. Hover tips and picks are off meanwhile, as what they open is out of sight. `ShowControlsButton.vue` or Escape brings it all back.

The share card (`ShareCard.vue` in `organisms/share`, a modal dialog opened by Share this view in a side panel's title bar (`ShareButton.vue` in `molecules`, desktop only) or the phone bottom bar, both through `toggleMapShare`, or by an expanded record's Share in its actions menu (`HexRecordMenuSheet.vue`), which passes its key to `openShare` as `$shareRecord`) saves an image of the map, framed by the viewer. `src/stores/share.ts` holds whether it is open (`$shareOpen`), why there is no view to share yet (`$shareBlockedReason`, which turns the button off, with a tip, in Near me with no area and Analyse with no species), the shape (`$shareShape`, remembered in `localStorage` as `share-shape`) and the card's other settings (resolution, format, basemap, theme, UI scale, GIF speed, Top 5 species: each a `rememberedChoice` from `src/stores/remembered-choice.ts`, stored as `share-*` and bound in the card with `useRememberedChoice`; null until picked, so basemap, theme and speed follow the page's until then), the caption's words for each mode (`shareWords`, under the viewer's own title with `withTitle`), what the map shows now (`currentShareFrame`) and, in Analyse with a species (`$shareMakesGif`), the steps a GIF runs through (`shareTimeline`, each step's frame from `frameAt`: Migration's month as tiles to load, coloured with `migrationRecordScaleAt`, or Spread's cells for the year from `spreadMapAt`). `MapCanvas` publishes the page's map and MapLibre's Map class once its style is in (`$shareSource`), which the preview waits for; `SharePreview.vue` copies the page's map into a flat, draggable preview (`previewMapOptions` in `src/lib/map/sharePreview.ts`), which loads its own data as it moves (`createFrameLayers` in `src/lib/map/frameLayers.ts`: Migration's and Explore's hexes through an occurrence layer of its own, its grid level following the latitude the preview opened at (`latitude`), as a flat map's hexes keep their size as it moves, and one level finer than its zoom gives (`finerLevels`, `SHARE_FINER_LEVELS`), as the map is small, coloured with the page map's `paintHexLayer`, or Spread's cells) and plays a GIF's timeline with `usePlayback` (`shareTimeline`'s steps), so the page's map, its view and its month or year never change. Opened on a record (`$shareRecord`, set by a record's own Share, or by the map's button (`openMapShare`) when Explore or Near me has a record open (`$openRecord`), and cleared by `closeShare`), in Explore or Near me, the panel draws that record instead (`loadShareRecord` in the share store, `shareRecord` in `src/lib/share/record.ts`): the same record lookup, name lookup and photo the record list uses, no new host. In Analyse the panel draws the species likewise (`featured`, from `shareWords`: its names, its lead photo from `photosForTaxon`, looked up at the taxon's own rank, floating on the map (at the top right in square and portrait, at the left below the header in landscape), and its years; along the bottom a GIF frame adds the timeline's bars (in the header in landscape), from `stepCaption` in the share store, counted in the area the image shows by `loadShareBars` (`src/stores/share-bars.ts`): Spread's from its cells in that area, loaded for the framing first (`cellsWithin` in `src/lib/analyse/spreadWithin.ts`, then `spreadBarsOf`), Migration's from one GBIF month count with the area's polygon, and one more for a measure's baseline; on Spread's first records the legend card becomes that year's cells (`cellsLegend`)), and the header names the species, so `drawCaption` returns no title box and the preview offers no title field. Outside Explore the preview drops the page's selection (and in every mode the page's hover outline). Near me's title names the area's top country, from one GBIF `country` facet over the same circle the panel counts (`nearCountry`). In Near me it is held on the area, as it is on a record or a picked hex (`heldPlace` in `SharePreview.vue`: each pans and zooms, but `centreKeeping` in `src/lib/map/sharePreview.ts` stops any move that would take it out of the space clear of the caption) (`coveredByCaption` in `src/lib/share/compose.ts` says what to keep it clear of). The card's basemap and theme toggles restyle the preview alone (`buildStyle`, then `withOverlayOf` keeps its data and how it is drawn, in the theme's colours; `readThemeStyle` in `src/lib/theme.ts` reads a theme's tokens whichever the page is in), and the image copies the preview's style and credits that basemap (`shareWords`). Once the preview rests, `useShareImage` makes the image from its framing: `createFlatRenderer` (`src/lib/map/flatRender.ts`) draws it in a hidden map 540 px wide, its hexes at the preview's grid level (`heldLevel`) and its pixel ratio making up the image's size (`imageSize`, by shape and resolution), a frame at a time, and `drawShareImage` (`src/lib/share/compose.ts`, in the picked theme's own tokens and fonts, at the UI scale picked, `SHARE_UI_SCALES`) frames it with solid bands (`header.ts` for the mark, title and a GIF frame's step and its value, `stepCaption`'s `stepValue`; the foot for the timeline's bars, `timelineBars.ts`, or the top species or a record's details, `speciesPanel.ts`) and writes the legend and the credits on the map, its legend binned for that map's own grid level (`legendScaleAt` in `src/stores/legend.ts`), saved as a PNG or written as a GIF, a frame at a time, with the bundled `gifenc` (`startGif` in `src/lib/share/gif.ts`). With "Top 5 species" on (as it starts, for a still), the card loads the species panel's contents as the image is made (`loadTopSpecies` in `src/lib/share/topSpecies.ts`): one GBIF facet request for the area the image shows clear of the panel (`shownArea`), or the hex picked on the preview, or Near me's radius (`topSpeciesFilter` in the share store; the preview finds it with `FrameLayers.cellAt`, holds its grid level there with `FrameLayers.hold`, and outlines it in its style's `selected` source, which the image copies), then the tables' own name and lead photo lookups. When the What filter picks one species (`filtersOneSpecies` in the share store), the panel carries `isLoneSpecies`, and that species' photo goes in the header with no foot, which `coveredByCaption` and `shownBesideSpecies` take into account. Photos are drawn only from hosts that send CORS headers (`photoCrossOrigin`), as any other would stop the browser saving the canvas; the rest show initials. The preview and the hidden map share one tile cache (`shareTiles` in `frameLayers.ts`), so remaking the image after a pan or a new setting fetches only tiles neither has; the hidden map never moves, so it loads no ring around its view (`isStill`). Nothing is sent anywhere else: the files are made in the browser, downloaded, or handed to the device's share sheet (which is how the main button saves on iPhone and iPad, `savesToPhotos` in `src/lib/share/savesToPhotos.ts`, as a download there goes to Files, not Photos). `src/stores/share-hint.ts` points the button out once a view that can be shared has shown for twenty seconds, timed from when any tour closes (`startShareHint`, drawn by the control's `setHint`): "Generate a GIF" in Analyse and "Generate an image" in Explore and Near me, with a sample from `public/images` in the page's theme (`gif-preview-*` and `image-preview-*`, made with the share card itself), until it is closed or the card opens (`closeShareHint`), remembered per kind in `localStorage` (`gif-hint-closed`, `image-hint-closed`).

## Filters

Every filter is one entry in `FILTERS` in `src/stores/filters.ts`. From that list the store derives:

- `$occurrenceFilter`: every set filter as one `OccurrenceFilter`, which the map, panels and charts all query with
- `$filterPills`: the removable pills for set filters
- `$groupCounts`: the badge on each rail group
- `clearFilters()`: "clear all"

The numbers beside a group's options (`useFacetCounts`) are counted in `$countedFilter` (`src/stores/map-filter.ts`), the records the mode lists: Near me's area (`$nearFilter` in `src/stores/near-filter.ts`), Analyse's species in its years, the selected area (`$selectedAreaFilter` in `src/stores/area-filter.ts`), or the filters alone.

The helpers `list`, `flag` and `nullable` cover the common shapes (a set of values, an on/off switch, an optional single value).

An `OccurrenceFilter` becomes GBIF query parameters in one place, `filterToParams` in `src/lib/gbif/occurrence.ts`. The GraphQL queries are built from those same parameters (`toPredicate` in `graphql.ts`), and the map tiles use `tileParams` in `maps.ts`, so the three can't drift apart.

GBIF also holds records of species looked for and not found. The density tiles leave them out, so `PRESENT_ONLY` makes every search and adhoc tile do the same, and an area's counts agree with its cells.

GBIF's cheap density tiles understand only a few parameters (taxon, year, basis of record, country). Anything in `Refinements` switches the map to the slower adhoc tiles (`needsAdhoc` in `maps.ts`); that is automatic.

## The GBIF client

`src/lib/gbif` is the only code that knows GBIF addresses; a lint rule enforces it.

- Browser code imports `~/lib/gbif`. Build-time code (Astro frontmatter, endpoints, `getStaticPaths`, scripts) imports `~/lib/gbif/server`, which switches the shared client to the Node transport: User-Agent with `GBIF_CONTACT_EMAIL`, a concurrency cap and a disk cache. Never import `server` from an island.
- `http.ts` does every request: retries with backoff, an in-memory cache, and `$gbifStale` when GBIF is struggling (which shows the "GBIF is busy" notice). Requests are counted in `metrics.ts` for the request meter.
- Errors are typed (`errors.ts`): `GbifNotFoundError`, `GbifRequestError`, `GbifUnavailableError`.
- Each area of the API has its own file: `species.ts`, `occurrence.ts`, `graphql.ts`, `maps.ts`, `images.ts`, `datasets.ts`, `names.ts`.

## Other services

| Service             | Code                           | Used for                       |
| ------------------- | ------------------------------ | ------------------------------ |
| iNaturalist         | `src/lib/inat/client.ts`       | Photos, sounds, common names   |
| Geocoder (Photon)   | `src/lib/geocode.ts`           | Place search                   |
| Basemaps            | `src/lib/basemaps.ts`          | OpenFreeMap, EOX Sentinel-2    |
| Wikipedia, Wikidata | `src/lib/species/wikipedia.ts` | Species descriptions and links |
| Wiktionary          | `src/lib/species/etymology.ts` | What a scientific name means   |

Like the GBIF client, iNaturalist's has a build-time entry point, `~/lib/inat/server`, which puts the disk cache in front of it; the bakers import that, islands never do.

**Photo proxy.** GBIF's image cache sends no CORS headers, so a photo from it would taint the share image's canvas and the browser would refuse to save the image. `functions/gbif-image/[[path]].ts` serves those photos from our own domain at the cache's own path (`/gbif-image/{size}/occurrence/{key}/media/{md5}`, and nothing else), and `canvasPhotoUrl` in `src/lib/gbif/images.ts` points the share image's photos at it; the page itself still loads them straight from GBIF. In dev a Vite proxy in `astro.config.mjs` stands in for it. `astro preview` and the e2e build have neither, so those photos show initials there. iNaturalist's photo host sends CORS headers and is read directly.

Every base address can be overridden in `.env` (see `.env.example`). Adding a host, or sending user input to a new endpoint, needs the privacy and terms pages on taxonomap.com updated and, if cached, the service worker too; see `CLAUDE.md`.

## Baked data

`pnpm bake` (`scripts/bake.ts` → `bakeToDisk` in `src/lib/bake/index.ts`) runs each bake step and saves its result to `.cache/baked/{name}.json`:

| Snapshot        | Used by                                                          |
| --------------- | ---------------------------------------------------------------- |
| `years`         | The time slider's records-per-year histogram                     |
| `species-list`  | Which species get a pre-rendered page                            |
| `names`         | The search's common-name index                                   |
| `tree`          | The Tree of Life from kingdom to order (deeper levels load live) |
| `species-pages` | The data each pre-rendered species page is built from            |

`years`, `names` and `tree` are also served to the browser as `/data/{name}.json` (`src/pages/data/[snapshot].json.ts`). The browser loads them with `loadSnapshot` in `src/lib/data/load.ts`, which resolves `null` when a snapshot is missing so the caller can ask GBIF live instead. A build with nothing baked still works, just slower.

### Richness maps

The app holds, for any species group, how many species have been found in each hexagon and how well it is recorded. Every number is worked out beforehand by `scripts/richness`, in Python and C, from GBIF's monthly snapshot of all its records:

1. `count.py` counts each species' records since 1990 in every hexagon of Explore's grid (GBIF's map tiles'), at levels 2 to 6 at once, as big hexagons aren't made of whole small ones. `grid.py` numbers the hexagons, as `src/lib/richness/hexGrid.ts` does. It leaves out absence records, fossils, captive specimens, records vaguer than 10 km, those at 0°, 0° and those past 85° north or south, where the grid ends.
2. `bake.py` adds those up for each level (399, 199, 100, 50 and 25 km wide at the equator, and narrower towards the poles) and maps every group from all life down to genus that has six species in some hexagon: about 17,900 groups. `group_map.c` works out coverage (Chao and Jost 2012) and `one_pass.c` richness, from a hexagon and the 18 around it.
3. The result is about 2,100 files and 380 MB. Each file holds a run of groups; from level 5 up, for one of 272 tiles. `index.json` lists the first group in each file, so the page works out which one it needs: `src/lib/richness/groupMaps.ts` reads what `bake.py` writes, and a change to one needs the other changed, and `FORMAT` raised.

CI's `richness` job bakes when the scripts change or GBIF has a newer snapshot, keeps the result in the Actions cache, and the deploy job adds it to the site. Its CI cache is the only copy; losing it costs a new bake, unless the maps were uploaded.

Maps baked on your own machine can spare CI its first bake with new scripts. Upload them before pushing the scripts, as a draft release, which only people with write access can see:

```sh
SCRIPTS=$(cat scripts/richness/*.{py,c,txt} | shasum -a 256 | cut -c1-6)   # The version bake.py was given ends in this.
COPYFILE_DISABLE=1 tar -cf richness.tar -C .cache/richness/site .
gh release create "richness-$SCRIPTS" richness.tar --draft --title "Richness maps $SCRIPTS" --notes "Read by CI's richness job."
```

When its cache has no maps from those scripts, the `richness` job takes the upload (`.github/scripts/import-richness.sh`) and keeps it in the cache. Later snapshots are baked in CI as usual. Leave the draft unpublished: only drafts are read. It can be deleted once `main` has deployed with its maps.

For a local build, put maps in `.cache/richness/site` (`python scripts/richness/count.py SNAPSHOT .cache/richness/counts`, then `bake.py`; it needs about 10 GB of memory) and `integrations/baked-maps.ts` copies them in. Without them the Richness tab and the Stats tab's scale say they can't load.

The bake also writes each tile's main groups (birds, insects, plants and so on) together as `{tile}-main.bin`, and `index.json` gives their places in the group list. Those places shift from bake to bake, so find any other group with `findGroup`, by name, rank and the groups around it.

`src/lib/richness/recording.ts` turns the maps into the Stats tab's and the Richness tab's "how well recorded" (its steps are in `steps.ts`): the species found as a share of the estimate, in four steps (80, 60 and 40%), held down where records are thin. The cut-offs are a first proposal, not tested. It must never return the estimate itself. Groups go by the same English names in both tabs (`nameOf` in `groupSearch.ts`). The hexagon it rates goes to the map through `$ratedRing`.

Analyse's Richness tab maps a group (`src/stores/richness.ts`: the group `?rg=`, its name, rank and the group around it, as `groupRef` in `catalogue.ts` writes it; the colouring `?rc=`; the hexagons' size `?rs=`, a grid level, left out when it follows the zoom; the picked hexagon `?rh=lng,lat,level`). `drawRichness.ts` beside `MapCanvas.vue` opens and closes the maps with the tab, loading `src/lib/map/richnessHexes.ts` the first time. That asks `groupHexes.worker.ts` for the group's hexagons in view, whose outlines and steps it works out, and `src/lib/map/hexValueLayer.ts` draws them on the graphics card, under Spread's layer. They are the same hexagons Explore shows, at the same zooms, down to level 6, and stop where Explore's do, at 85°. The outlines of the hovered and picked ones are our own layer too (`hexOutlineLayer.ts`), to meet the drawn edges exactly. The shaders smooth each edge themselves, since MapLibre's canvas has no antialiasing and turning it on would slow every map. Meanwhile the occurrence hexes are hidden and `occLayer` sits idle, as it does for Spread. The map reports how it is getting on, and the size it drew, through `$richnessMap`: a picked size about 8 px wide or less on screen gives way to the next one up (`hexLevelAt` in `view.ts`), as every hexagon in view is loaded and drawn at once.

### The dots trial

Settings' "Dots, not hexagons" (`?dots=1`, `src/stores/dots.ts`) draws every place with a record in the world as a dot, in place of Explore's hexagons. It is a trial. The dots are baked, so they follow only filters baked for: a set of every record, and one for each of the What filter's quick groups. `$dotSet` names the set for the filter. With any other filter, or outside Explore, it is null and the hexagons, idle meanwhile, come back (`$dotsDrawMap`). The share image still draws hexagons.

1. `scripts/dots/places.py` reads GBIF's monthly snapshot and counts the records at each distinct place, in batches so that a stopped run can pick up, leaving out absences and records with a geospatial issue, as GBIF's own map does. Each place's records are counted apart for each kind of life (`KINDS`), by the snapshot's names, which differ from the search's: `Reptilia` there, three classes here. A quick group added to `TAXON_GROUPS` needs a kind of the same name, or it shows as hexagons. It deals the places into 128 pieces, each of whole zoom 8 tiles.
2. `scripts/dots/bake.py` writes them as vector tiles, zooms 0 to 12, several pieces at a time, and the zooms below 8 from what the pieces add up to. At 12 each place is a dot; at coarser zooms the places in a small square, 256 across a tile, share one, with their records added up, placed on the busiest of them so that no rows show. Those zooms leave out records rounded to a 1 km square or larger (over half of the UK's, `exact` in `places.py`), which sit at the squares' centres and show as a grid; the legend says so. It does the same for each group.
3. `scripts/dots/pack.py` packs the tiles into files. There are millions of tiles, too many to upload one by one, so those of one zoom near each other share a file: all those under the coarsest tile that keeps the file small. `index.json` names the files, and the folder of each group, which has an `index.json` of its own.
4. `src/lib/map/dotTiles.ts` answers MapLibre's `dots://` tiles from those files, `dotLayer.ts` draws them (tiles at half MapLibre's usual size, so the dots are twice as fine), `dotScale.ts` colours them by records and zoom, and `drawDots.ts` beside `MapCanvas.vue` follows the stores. Every tile on screen comes from one zoom (`calculateTileZoom`, and `dotTileSize` below zoom 5, where MapLibre ignores that), kept until the map is a quarter of a zoom past the step, and the files around the view load ahead: a globe picks each tile's zoom by its distance, so panning recoloured the dots. That zoom is the map's own, except on a globe centred past 50° north or south: MapLibre lowers the zoom there while the globe stays the same size, so `globeDotZoom` makes up for it by the part of the view nearest the equator. A click selects the dot's square (`dotSquare.ts`) as `$selectedHex`, and the panel asks GBIF for the records in it, so its counts are newer than the dot's and, zoomed out, include rounded records. A group with a small share of the records takes the colour steps of a finer zoom. A change to what `pack.py` writes needs `dotTiles.ts` changed, and `FORMAT` raised.

Tiles end at about 85° north and south, so the thousand or so places nearer the poles come another way. `scripts/dots/poles.py` lists them for every set in one small file, `poles.json`, and `polarDots.ts` draws them on the globe with `circleLayer.ts`, a layer of our own, as MapLibre's circles can't be placed past its square map. They take the same colours, group filter, tip and click. The flat map ends before them.

The dots are baked only on your own machine, never in CI. With Python 3.13, 60 GB of disk and time for 45 GB of downloads:

```sh
bash scripts/dots/bake.sh python3.13
```

The files, about 7 GB, are too many for the app's own site, so they are in a Cloudflare R2 bucket in western Europe, `taxonomap-dots-eu`, served at `https://dots.taxonomap.com`, which the app reads at `PUBLIC_DOTS_BASE`. `scripts/dots/upload.sh` uploads a bake, which the deployed app and every preview then read at once, so a new `FORMAT` needs an address of its own. The bucket lets any site read it (`scripts/dots/cors.json`, set with `wrangler r2 bucket cors set`), as previews have addresses of their own. CI neither bakes nor uploads the dots. `PUBLIC_DOTS_BASE` unset means `/dots`, which only a build with `DOTS_DIR` set has, as the e2e build does.

#### The HDR mode

"HDR mode" under the dots' switch (`?dots=1&hdr=1`, `src/stores/hdr.ts`) draws every dot as light, from a glimmer to well past white, in the dark theme. It is a trial. The switch shows only where the browser has WebGPU and the window is on a screen with room above white (`dynamic-range: high`), so mostly Chrome on an HDR screen. Anywhere else the dots are as they were. Its looks and effects each have a switch (`HdrSettings.vue`), kept in `localStorage` as `map-hdr-look` (`src/stores/hdr-look.ts`).

MapLibre draws with WebGL, whose canvas stops at white, so the mode has a WebGPU canvas of its own under the map's. All of it is in `src/lib/map/hdr/`, loaded only when the mode is on:

- `layer.ts` is a MapLibre custom layer, which gets it the projection of every frame. It sits under the place names. In each frame it copies what the map has drawn so far onto the WebGPU canvas, clears the map's, and MapLibre goes on to draw the names and selections there, over the light.
- `tiles.ts` and `readDots.ts` read every dot from the same tile files, on the worker the hexes use. The map's own dots stay on it, clear, so hovering and clicking work as before.
- `lights.ts` makes a table of the light for each number of records, used by the shader and by the legend.
- `screen.ts` draws a frame: the dots into a picture of light (`dotPass.ts`, with the last frame's picture dimmed under it for trails), the bloom from that picture halved seven times and added back up, the flares, then all of it with the map and the globe's rim (`effects.ts`, `effectShaders.ts`, `rim.ts`).
- `dotShader.ts` repeats MapLibre's globe projection in WebGPU's language, so check it when MapLibre is upgraded.

`drawHdr.ts` beside `MapCanvas.vue` follows the stores, the theme and the screen. `$hdrDraws` says whether the mode is drawing, and `$hdrStyle` what it needs of the map's style: `MapCanvas` builds the style again for the black background (`readMapColors`, always from the plain basemap) and the names, dimmer or hidden. Twinkle and trails redraw the last frame between the map's own, and stay off with reduced motion.

Known limits: the share image leaves the mode out. Chromium without a graphics card can't show this kind of canvas (its graphics process stops), so CI has no journey for it.

## The Stats tab

`StatsPanel.vue` is `HexPanel`'s third tab: how well recorded the picked cell is, or for one finer than the maps go the level 6 hexagon around it, which the map dashes (`useRecording`), the place's records by year and month, and how well each main group is recorded.

## GIS mode

GIS mode (`organisms/gis`, `GisExplorer.vue`) is a map workbench: layers of the richness maps' hexagons at the left, a toolbar in the header, and details of whatever is selected at the right, which widen into a table. It asks GBIF and reads the baked maps, and calls no other host.

- **What is drawn** (`src/stores/drawn.ts`): up to five areas and five measured lines, each a name and a shape (`src/lib/areas/model.ts`: a polygon's corners, a circle's centre and radius, or a line's places). `$drawn` holds them in the address (`?ag=`, written by `codec.ts`), so a view can be shared and Back undoes a change; `undo` does the same from the toolbar. An outline has at most 60 corners, so the page's address and GBIF's stay short enough. Leaving the mode drops drawings and layers from the address and keeps them in memory to come back to.
- **Drawing** is one click at a time (`draft.ts`), so the mouse, touch and Enter at the crosshair all work alike. `src/lib/map/drawnMap.ts` turns the map's clicks, keys and drags into calls to the store, and draws the `drawn` source. Names and handles are page elements over the map (`GisMarks.vue`), so no glyphs are fetched. `shapeProblem` says why a shape can't be used. Areas also come from the map's view and from GeoJSON files (`geojson.ts`). `useGisKeys` holds the mode's keys.
- **The selection** (`src/stores/gis-selection.ts`) is what the details are about: picked hexagons first, then the selected area or line, else everything in view. From it come the hexagons counted (`$countedHexes`), the size the map draws (`$drawnLevel`) and the records asked for (`$selectionFilter`). An area counts the hexagons whose centres it holds, at the finest level with at most 1,000 of them; one too small to hold any stands on the hexagon around it.
- **Layers** (`src/lib/gis/layers.ts`, `?gl=`): how well recorded a group is, or how many records there are. `drawGis.ts` beside `MapCanvas.vue` opens them with the mode, loading `src/lib/map/gisLayers.ts` the first time. Each layer that is on has a worker and a WebGL layer of its own (`gisStack.ts`), and hexagons outside the selection are drawn faintly.
- **Coverage** (`loadCoverage.ts`, `ratings.ts`, `coverage.ts`) reads the richness maps on the page for many hexagons at once. An area is rated by how many of its hexagons are on each step, never by one score, and never with an estimated species number. The gaps listed are land hexagons recorded patchily or worse.
- **What it asks GBIF** (`figures.ts`, `speciesLists.ts`): the selection's totals, a year against the average of the five before it (`yearFigures`), the species new that year (`speciesByYear`), and the Species tab's lists. Outlines, whether drawn, picked or the view's own, are sent as WKT. The view's figures load once it has held still (`useSettledLoad`), and lists load only when something shows them (`useSpeciesLists`). Past 20,000 species only the most recorded are listed.
- **Comparing areas** (`src/lib/areas/compare.ts`): the species they share, and how many each would have in the same number of records (`rarefy.ts`), as species counts rise with recording effort.
- **Coast and land** (`src/data/gis`): the coastline drawn over the hexagons, and how much of each hexagon is land, so open sea is never a gap. `pnpm gis-land` rebuilds them from Natural Earth; they are kept in the repository. Rebuild them if the hexagon grid changes.
- **Place names** are the towns in the basemap's own tiles (`src/lib/map/towns.ts`, `naming.ts`), so naming a hexagon asks no geocoder.

## A hexagon's species lists

A hexagon picked in Analyse's Richness tab lists the species worth looking at there, of the group mapped (`HexSpecies.vue`). They compare whole species counts for two areas or periods, which REST gives out only 1,000 species at a time. `src/lib/stats/speciesLists.ts` asks GBIF's GraphQL instead (`facetsBySearches` in `graphql.ts`), which gives out every species at once and takes several searches in one request, so each list is one request, and the two lists split at a year share theirs. A list loads when its section nears the screen (`useStat`), and gives up at 200,000 species rather than compare part of them. The first or last years of the rows in view in the list's scrolling box (`useRowsInView`) come together too (`useRowYears`).

- The maps know groups by name, so `groupTaxa.ts` finds the group's GBIF key with a species suggest request, by name and kingdom. GBIF files reptiles and bony fishes under other names, listed there. A group it can't find gets a message in place of the lists.
- `hexArea.ts` outlines the hexagon and those around it for GBIF, with `polygonToWkt` cutting any across the antimeridian in two.
- **Nearby** asks for the hexagons around as one place of several polygons.
- **Rare** leaves out specimens, fossils and living collections, and species GRIIS lists as introduced to the place's main country.
- They count GBIF's live records from every year, while the maps count a monthly snapshot from 1990, so the two can differ.

## Offline and caching

`integrations/service-worker.ts` writes `dist/sw.js` with Workbox after the build. Its comment lists the strategy for each kind of request (GBIF JSON, tiles, images, basemaps, pages, baked data). A new host that should work offline needs a rule there.

## Loading order

The map page starts its downloads together rather than one after another, then leaves what isn't needed yet until the map has drawn:

- `integrations/module-preloads.ts` lists every script a page's islands import in its `<head>` after the build, with MapLibre and its worker last, at low priority, where the map shows.
- `MapHeadStart.astro` preloads the basemap's style and, when the URL has no query, the opening hex tiles (`firstTileUrls` in `src/lib/map/firstRequests.ts`). Their URLs must match the map's own requests exactly, or they download twice.
- The occurrence layer asks for its first tiles once the style is in, without waiting for the basemap's tiles.
- Panels, tours and the share card load through `useLazyPanels`: when first shown, or once the map has drawn (`afterMapDrawn` in `src/lib/after-map.ts`), whichever comes first. Import a new panel of the map page that way, not statically.
- On a first visit the service worker, whose install downloads the whole app, registers after the map has drawn too.

## Components

Components sit in folders by atomic level. The level depends on how a component is built and used, not on its size:

| Level        | Folder                 | Contains other components? | Knows the domain or app state?                              |
| ------------ | ---------------------- | -------------------------- | ----------------------------------------------------------- |
| **Atom**     | `atoms/`               | No                         | No: props in, events out                                    |
| **Molecule** | `molecules/`           | Yes                        | No; reusable anywhere                                       |
| **Organism** | `organisms/{feature}/` | Yes                        | Yes; tied to one feature                                    |
| **View**     | `views/`               | Yes                        | Yes; the top-level island a page mounts, and owns its state |

- Atoms and molecules never fetch or read app stores. Pass them plain props. A molecule that needs search results takes a function as a prop (see `SuggestPicker.vue`).
- "Knows the domain" means fetching, reading app state, or belonging to one feature. Knowing GBIF's data shapes or the site's own links is fine: `ThumbImage` (a GBIF photo, with its retries) and `LicenceBadge` are atoms, and `SpeciesCard`, which holds them, is a molecule.
- A component that reads a store is an organism even when it holds no other components: the settings controls (`organisms/settings/`) and the GBIF and update notices (`organisms/site/`).
- An organism's sub-components and helpers sit beside it in its feature folder (`organisms/cell/useOpenRecord.ts`).
- Script that depends on the screen width uses the queries in `src/lib/breakpoints.ts`, which match the Tailwind breakpoints CSS uses (`sm`, `md` and `rail`). Don't write a width into a component.
- Logic that isn't markup belongs in `src/lib` (framework-free, unit-tested) or a composable. Vue files aren't counted in unit coverage, so logic left in a component is tested only by the e2e journeys.

## Testing

| Suite                   | Command              | What it covers                                                                       |
| ----------------------- | -------------------- | ------------------------------------------------------------------------------------ |
| Unit (Vitest)           | `pnpm test`          | Every `.ts` file in `src`, `functions` and `integrations`; CI requires 100% coverage |
| End to end (Playwright) | `pnpm test:e2e`      | Journeys through the built site, against the fake world                              |
| Contract                | `pnpm test:contract` | Live GBIF answers still match the client's expectations                              |

The e2e build (`pnpm build:e2e`) bakes from `tests/e2e/fake/world.ts`, a small fixed stand-in for GBIF, iNaturalist, the basemaps and the geocoder. The browser gets its answers from the same file, so baked and live data agree. The richness maps come from `tests/e2e/fake/richness.ts`, the dots trial's tiles from `tests/e2e/fake/dots.ts`. A new request the app makes needs an answer there, or the journeys will fail. `tests/unit/helpers` has fakes for the network, storage and tiles. Journeys on the drawn map share `tests/e2e/map.ts` (waiting for cells, reading a colour), and accessibility scans go through `expectNoViolations` in `tests/e2e/axe.ts`, which scans a page, or one part of it, in both themes: whole pages in `a11y.spec.ts`, what opens over them in `overlays-a11y.spec.ts`.

Unit tests run in Vitest's `vmThreads` pool, which reuses its workers, so jsdom isn't loaded again for every file. Each file still has its own globals and modules, but work a test leaves running can carry on into the next file: let it finish, or cancel it, before the test ends. Tests run in Node by default; add `// @vitest-environment jsdom` only to a file that needs the DOM.

## Recipes

### Add a filter

1. **Store**: in `src/stores/explorer.ts`, add a `urlAtom` with a new, short URL key and `scope: 'map'`.
2. **Register it**: add an entry to `FILTERS` in `src/stores/filters.ts` with its rail group and pill label.
3. **Query**: add the field to `OccurrenceFilter` (or `Refinements`, if density tiles ignore it) in `src/lib/gbif/occurrence.ts`, and map it to GBIF's parameter in `refinementParams` or `filterToParams`.
4. **Control**: add a `fieldset` to that group's section in `src/components/organisms/filters/FilterGroup.vue`.
5. **Tests**: unit-test the parameter in `tests/unit/filters.test.ts` or `params.test.ts`, and teach `tests/e2e/fake/world.ts` the parameter if a journey uses it.

The pills, badge count, "clear all", map tiles, panels and GraphQL queries follow from steps 2 and 3.

### Add a page

1. Add `src/pages/{name}.astro`, wrapped in `BaseLayout` and either `AppShell` (it needs the map) or `PageShell` (content).
2. Put its interactive part in a view under `src/components/views`, mounted with a `client:` directive.
3. If it's a content page that shouldn't be indexed, pass `noindex` and leave it out of the sitemap filter in `astro.config.mjs`.
4. If it's in the logo menu, add it to `APP_PAGES` in `src/lib/site-pages.ts`.
5. Add a journey in `tests/e2e`.

### Call a new GBIF endpoint

1. Add a typed function to the right file in `src/lib/gbif` (or a new file, exported from `index.ts`), using `http`.
2. Add its answer to `tests/e2e/fake/world.ts` and a unit test with the network fake.
3. If the response shape matters, add a case to `tests/contract/gbif.contract.test.ts`.

### Use a new outside service

1. Put its client in `src/lib`, with its base address from `.env` (`env` in `src/lib/env.ts`) and an entry in `.env.example`.
2. Update the privacy and terms pages on taxonomap.com, and add a service-worker rule if it should be cached.
3. Teach `tests/e2e/fake/world.ts` to answer it.

### Bake new data

1. Add a bake step under `src/lib/bake` and a step in `bakeToDisk`'s list in `src/lib/bake/index.ts`.
2. If the browser needs it, add it to `SNAPSHOTS` in `src/pages/data/[snapshot].json.ts` and its type to `Snapshots` in `src/lib/data/load.ts`, and make the caller cope with `null`.
