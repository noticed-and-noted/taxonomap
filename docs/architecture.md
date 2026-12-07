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
| `integrations`    | Astro integrations (the service worker)                                                |
| `functions`       | Cloudflare Pages Functions (the photo proxy for the share image)                       |
| `scripts`         | Command-line scripts (`pnpm bake`, `pnpm ioc-names`)                                   |
| `tests/unit`      | Vitest tests for everything in `src/**/*.ts`                                           |
| `tests/e2e`       | Playwright journeys against a fake GBIF (`tests/e2e/fake`)                             |
| `tests/contract`  | Live checks that GBIF still answers the way the client expects (weekly in CI)          |

## Pages and islands

| Route                   | Page                         | What it is                                                        |
| ----------------------- | ---------------------------- | ----------------------------------------------------------------- |
| `/`                     | `index.astro`                | The map explorer: `AppShell` plus the `ExplorerOverlay` view      |
| `/tree`                 | `tree.astro`                 | Tree of Life: `AppShell` with the map hidden, plus `TreeExplorer` |
| `/near`                 | `near.astro`                 | What's near you                                                   |
| `/species/{key}/{slug}` | `species/[key]/[slug].astro` | Pre-rendered species page (the top `SPECIES_PRERENDER_COUNT`)     |
| `/species/view?key=…`   | `species/view.astro`         | Client-rendered fallback for every other species; not indexed     |
| `/data/*.json`          | `data/[snapshot].json.ts`, … | Baked snapshots the browser loads                                 |
| `/og/species/{key}.png` | `og/species/[key].png.ts`    | Open Graph cards, drawn with satori at build                      |
| `/icons/*.png`          | `icons/[name].png.ts`        | App icon cuts, drawn from `docs/brand/app-icon.svg`               |

The site uses Astro's `ClientRouter`, so moving between pages swaps the page without a reload. `AppShell` puts the map island (`MapCanvas.vue`) in a `transition:persist` slot: the map, its WebGL context and its loaded tiles survive the move from `/` to `/tree` and back.

Islands don't import each other. They talk through stores.

The map island is the wiring between those stores and MapLibre. What it does with the map lives in `src/lib/map` as functions that take the map (`camera.ts` for flights, `screen.ts` for what's in view, `recordZoom.ts`, `attribution.ts` and so on), so each is unit-tested with a stand-in map. Put new map behaviour there too, and keep `MapCanvas.vue` to listening and calling. The occurrence layer (`occLayer.ts`) loads the hex tiles in view, then a ring around them, and keeps them by URL; it asks nothing for a tile inside a coarser tile of the same records that came back empty (a tile and its padding lie within any coarser one's), nor, from level 4, for a tile more than two cells from any recorded cell in the records' world tile (one zoom-0 tile of about 90 km cells per filter, asked for once and kept in the shared tile cache; `src/lib/map/worldCells.ts`), so Explore and Near me skip oceans and places a filter has no records, and nothing at all while Spread draws the map in its place (`isIdle`, from `$spreadDrawsMap`).

## State

All shared state lives in Nano Stores atoms under `src/stores`. Components read them with `useStore` from `@nanostores/vue`.

There are three kinds:

1. **URL state** (`urlAtom` in `src/stores/url-sync.ts`). Each atom is bound to one query-string key through a codec (`codecs.int`, `codecs.setOf`, `codecs.intSet` and so on), which parses and serialises it. The URL is the source of truth, so any view can be shared as a link and the back button works.
   - `history: 'push'` (the default) makes each change a back-button step. `'replace'` (the map view) is throttled and adds none.
   - `scope: 'map'` keys belong to `/`. Other pages leave them out of their URL but keep them, and put them back on the way to the map.
   - Defaults are left out of the URL.
2. **Viewer preferences** (`ramp.ts`, `hex-opacity.ts`, `reading.ts`, `onboarding.ts`, `fit-search.ts`). Saved in `localStorage`; wrap every read and write in `try`/`catch`, as the existing stores do.
3. **Messages between islands** (`map-messages.ts`). Plain atoms one island publishes and another listens to: the selected hex's geometry, the map bounds, one-shot requests such as `$flyTo`.

The explorer's URL state is in `src/stores/explorer.ts`, and the filter list built on it in `src/stores/filters.ts`.

The map page has three modes: Explore, Near me and Analyse (`src/stores/mode.ts`). Near me keeps its `?near=1` key so old links work, and Analyse adds `?analyse=1`; `$mode` reads the two as one. Switch with `setMapMode`, which resets the mode being left in the same history step. Entering Analyse clears every filter, saving them (`saveFilters`), and leaving it puts them back (`restoreFilters`), except that View in Explore carries Analyse's own filters over instead. As the map opens, `settleModeLink` tidies a link in place, with no history step (`settleLink` in `url-sync.ts`): it drops Analyse's keys when `?near=1` wins, clears the filters Analyse lacks from an Analyse link, and rewrites any value the stores corrected (a backwards `?ayr=`, say). Analyse then offers only the How group (less its Citizen science only toggle, which Analyse's own Sources setting replaces) and Where's location accuracy (`ANALYSE_FILTER_GROUPS`, read by the rail and the phone Filters sheet through `$visibleFilterGroups`), and its migration queries are built from `$analyseKeptFilter` (only the filters it offers, so a filter left set elsewhere can't narrow them unseen), so those filters narrow them too. Spread offers no filter group (and `$activeFilterCount` counts only the groups on offer): it takes every record of the species, as only GBIF's plain density tiles count each cell's records year by year, and they can't apply the other filters. Whether Near me's and Analyse's panels are showing (`$nearPanelOpen`, `$analysePanelOpen`) and Near me's record total (`$nearTotal`) are plain atoms, so the phone's bottom button can reopen a panel and show its count.

Analyse's own choices live in `src/stores/analyse.ts`: the species (`?ak=`), the view (`?av=migration|spread`) and its year range (`?ayr=2010-2020`, apart from the When filter; left out at the default, `ANALYSE_FIRST_YEAR` to this year). The Years slider runs from 1900 (`ANALYSE_EARLIEST_YEAR`) and spans at most 30 years (`ANALYSE_MAX_YEARS`; moving one handle past it pulls the other along, and `clampYears` holds a URL to both, keeping its last year) over a chart of the species' mapped records each year (`mappedRecordsByYear`, one `year` facet over records with coordinates), and the default starts in 2000. `setMapMode` drops them from the URL when Analyse is left, keeping them in memory (`keepAnalyse`) with the How and Where filters Analyse keeps, the map's view and whether its panel showed; coming back to Analyse in the same visit puts them all back (`restoreAnalyse`), so a trip to Explore (View in Explore on a pinned cell, say) returns to the analysis as it was. The picker opens with a hand-picked list (`src/lib/analyse/starting-species.ts`, keys matched once with `species/match`); typing narrows that list and searches every species through `useNameSearch` as it does, the GBIF hits listed below the picks. `src/data/migration/migration.json` is the static migration lookup: `src/lib/analyse/migration.ts` loads it on first use, as its own small file, to tag species found by searching (Migrates, or Partly migrates), and the results credit EOL's sources. `src/data/griis/griis.json` is the same kind of lookup for introduced and invasive countries, from the GRIIS Country Compendium: `introducedRange` in `src/lib/species/introduced.ts` loads it on first use for the species page's introduced range, Analyse's country table (a mark on each country where it is introduced or invasive) and, through `introducedTags` in `src/lib/analyse/introduced.ts`, the picker's Introduced and Invasive tags. Unit tests keep the hand-picked examples' tags in step with both tables. Migration's month is `?am=` (1 to 12). The map draws `$mapFilter` (`src/stores/map-filter.ts`), not `$occurrenceFilter`: in Analyse with a species it is that species in Analyse's years under the kept filters (`$analyseFilter`), plus the month in Migration, which the density tiles can't apply, so those tiles come from the adhoc endpoint. `$mapUpcoming` hands the occurrence layer Migration's next month (the next two while the timeline plays, `$analysePlaying`), whose view and ring tiles it loads after its own (not counted as loading), so the on button, and playing, find them waiting with nothing to fetch. A click on a cell in Analyse with a species picked (or Enter, at the crosshair) pins its tip (`AnalyseCellTip.vue`, loaded by `useAnalyseCell`: the cell's country, top sources and recorders for the step on the map, and its records by month or by year), with View in Explore (`exploreAnalyseCell` in `src/stores/analyse-explore.ts`, which turns off Explore's Citizen science filter, `?cs=1`, as Analyse counts every source; from Spread, `MapCanvas` also flies to a zoom whose grid is the cells' level (`$spreadLevel`), so Explore draws the cell's own grid around it); with none picked, a click shows the plain count, as hovering does. Playback (`useAnalysePlayback`, run by `AnalysePanel` so it carries on as the panel closes and `AnalyseFloatingPlayer` takes over; built on `usePlayback`; the bars and their values in words come from `useMigrationMeasure` and `useSpreadMeasure`, so the panel and the player read them alike) steps once per the Playback setting's interval (`?apl=slow|normal|fast`, `PLAYBACK_SPEEDS` in `src/lib/analyse/timeline.ts`: every 2 s, 1 s or 0.5 s) and never before the map has drawn the last step; `wrapStep` in `src/lib/analyse/timeline.ts` loops the steps. Spread (`src/lib/analyse/spread.ts`) draws Explore's own cells at the map's grid level, held between `SPREAD_GRID_LEVEL` (4, about 90 km across) and `SPREAD_FINEST_LEVEL` (7, about 11 km; `spreadLevel`), so a cell opened in Explore is one of Explore's. A taxon whose tiles carry no years (`hasYearCounts` on the summary false) loads its finer cells a year at a time instead (`loadsByStep`, `loadSpreadStep`): density tiles of the records up to the year, up to each of the two years before it and up to the range's start, so each step asks for one new tile per tile in view, the rest kept; the share card stays at level 4, where the cells hold every year, for its GIFs. GBIF's density tiles carry each cell's records year by year (a property per year beside `total`, `"0"` for records with no year; ad hoc tiles carry only `total`), which `hexesOf` keeps when asked `withYears`. So Spread asks for each tile once, whatever the range, and only where it is looked at. First `loadSpreadSummary` fetches the whole-world tile (`worldTileUrl`, as many cells across as the world has at that level) into `$spreadSummary`: its cells, dated, give the bars, the timeline's range, the first-records cell counts and the nearest cell (`$spreadSummaryCells`), and they say which level-4 tiles hold records (`recordTiles`, with a margin, as the world tile snaps each record to its 512 px pixel's corner and a cell's home tile can be a cell further). Then `showSpreadTiles` (`src/stores/spread-tiles.ts`) loads Spread's own cells (`loadSpreadCells`, `hexTileUrl`, the URLs the occurrence layer asks for, each cell taken from its home tile) only for those record tiles that are in view: the map publishes its tiles at Spread's level as it moves (`$spreadViewTiles`, from `OccLayer.viewTiles`), the share preview asks for its framing at level 4 (`boundsTiles`; the map's level comes back once the card closes), a finer tile loads only under a level-4 record tile (`parentTile`), and each load covers every tile shown so far at that level (and, loading by step, that year; `useSpreadCells` asks again as the year changes) for the species and range, so only the new ones go to GBIF; a new level starts afresh, its cells replacing the last level's when they land, with their level in `$spreadLevel`, which the heat map's bins, the legend and View in Explore follow; `$spreadTilesLoading` holds playback and the legend's "no cells" until they land. GBIF leaves the years out of a common taxon's tiles (the house sparrow's, a class's); then a whole-world tile for each year, and one for the years before the range, gives the cells' years, each world cell's records shared among the cells within a cell of it, in proportion to their records over all years (`worldYearCounts`, looked for half a world pixel south-east, as the world tile snaps records to their pixel's corner; its cells are the size of Spread's but sit off them). The tiles' counts are estimates (they fall short of a live search, and a world tile places records only to within a cell), so they only colour the map; every number Spread shows is counted live or marked as an estimate. The heat map's bars count the species' mapped records each year (`mappedRecordsByYear` into `$spreadSpeciesTotals`, laid over the loaded years by `totalsOver`); a cell's tip, its change and its sparkline count the cell's years over its outline (`src/stores/spread-cell.ts`: one `year` facet per cell, and the group's there for the group share, kept for an hour, shown with a ~ until they arrive); and the first-records cell counts, which only the tiles can give, read "about" (or ~ in the legends). An empty tile, a 404 or the adhoc endpoint's 400 for an empty tile, counts as no records (`isEmptyTile`, shared with the occurrence layer). A cell's first year is when its running total reaches Analyse's minimum (`$analyseMinRecords`, `?amr=`, `MIN_RECORDS` (2) by default; `$spreadCells` recounts the loaded cells with `withMinRecords` when it changes, with no new request), which also hides heat-map cells and, through `$migrationMinRecords`, Migration's hexes (a layer filter on `total`) below it; the country table (`AnalyseCountries.vue`, placed by `AnalysePanel` under whichever view is open, so it doesn't reload as they switch) comes from one GraphQL request over all years, whatever the range (`countryYearCounts`, the `year` facet nested in each country), and a country moves the map to the species' records there. That is one world tile (and a world tile a year for a common taxon), one tile per recorded place in view, plus one GraphQL request per species. GBIF sends tiles `no-store`, so Spread keeps the tiles it has loaded (empty ones too) in memory by URL (`tileCells`), and switching view, range or measure asks for nothing new. Spread's timeline (`$spreadRange`) starts at the first year a cell appears, since a species' few early records are often one to a cell. Both views share one measure (`$analyseMeasure`, `?ame=none|group|world|species`; an old `?ame=1` reads as `group`), defined in `src/lib/analyse/effort.ts`, which sets the species' records against how much is recorded. On Migration, `useMigrationMonths` (run by `AnalysePanel`) loads the species' records each month and the measure's baseline into `$migrationMonths` (`src/stores/migration.ts`; one `month` facet each, `src/lib/analyse/months.ts`): the group share (`group`, its class as GBIF files it, `$analyseGroup`, looked up by `AnalysePanel`) turns the month bars into shares of the group's records, and `$mapBaseline` gives the occurrence layer a second filter, so each tile is fetched for the group too and every cell carries its `share`, which `shareFillColor` and the legend's share bins colour; per million (`world`, every species' records each month) and its own share (`species`, the year's records) turn the bars into rates and shares, and the map multiplies each cell's records by `$migrationRecordScale` (the months' mean total over this month's, `monthScale`) so every month is coloured as an average month on the usual record bins. Spread's map shows cells by first record or, with `?ash=1`, as a heat map of each cell's records up to the year (`heatCollection`, from the per-year counts the load keeps, binned for the cells' grid level, `$spreadLevel`, which the density legend then keys); `?asy=1` limits either to the records of the year itself (first-records cells keep their new or before colour). The heat map follows the shared measure (`?ame=`, `RECORD_MEASURES`): `group` gives each cell its `share` of the group's records there (the group's tiles where the species' cells are, and its mapped records each year counted live for the bars, `loadCountsByYear`, once the species' cells are loaded), `world` its `rate` per million mapped records of everything that year (`allRecordsByYear`, one `year` facet over records with coordinates, as the species' own totals are), and `species` its `speciesShare` of the species' own records that year (nothing to load). Adjusted, a cell counts from the range's first year, as there is no baseline for the years before it. Spread's bars follow the map's settings (`$spreadBars`): by first record, new cells on those before each year (`yearlyArrivals`) or, a year alone, the cells recorded that year (`yearlyPresence`); as a heat map, every cell's records each year or up to it, against the baseline's yearly total when adjusted (`yearlyHeat`, `totalAt`); a share of the species' own records is 100% every year, so those bars show its records. `useSpreadBaselines`, run by `AnalysePanel` beside `useSpreadCells`, loads the species' live totals, the world totals and the group counts into `$spreadSpeciesTotals`, `$spreadWorldTotals` and `$spreadGroupCounts` only while a setting needs them; until they arrive the heat map draws nothing rather than unadjusted counts. Each measure has its own bins (`SHARE_THRESHOLDS`, `RATE_THRESHOLDS`, `SPECIES_SHARE_THRESHOLDS`), set from the barn swallow's spread, and the legend titles and labels follow. `useSpreadCells`, run by `AnalysePanel` so the map keeps the spread while the phone sheet is closed, puts the summary in `$spreadSummary` and the cells in view in `$loadedSpreadCells`, which `$spreadCells` reads; `$spreadMap` (`src/stores/spread.ts`) is what the map's `spread` source draws for Spread's year (`?ay=`), and while it is set the occurrence hexes are hidden, and by first record their legend gives way to `SpreadLegend.vue` (the year's new cells against all of them, as a bar split to scale, from `useSpreadMeasure`). The map's view check (`$viewCheck`) looks at the spread layer while it shows, so with no cell in view that legend finds the nearest cell from the summary's (`nearestHex`, no request) and offers `flyToNearest`, which the density legend shares (it turns the globe out to show the cell in context, or, when every cell lies within 500 km of it, `isOnlyPlace`, zooms in to 6 as a search pick does). On the heat map the density legend does the same from `$spreadHeatNearest` (`src/stores/spread-nearest.ts`, the summary's cells as plain records, as the baseline is known only where loaded), which also says when Fewest records leaves no cell drawn anywhere.

The legend's title and bins (`$legendScale` in `src/stores/legend.ts`, from `legendScale`) follow what the cells are coloured by, so `MapLegend.vue` and the share image always agree.

The share card (`ShareCard.vue` in `organisms/share`, a modal dialog opened by the map's share button, `createShareControl` in `src/lib/map/shareControl.ts`, or by an expanded record's Share in `HexRecordDetails.vue`, which passes its key to `openShare` as `$shareRecord`) saves an image of the map, framed by the viewer. `src/stores/share.ts` holds whether it is open (`$shareOpen`), why there is no view to share yet (`$shareBlockedReason`, which turns the button off, with a tip, in Near me with no area and Analyse with no species), the shape (`$shareShape`, remembered in `localStorage` as `share-shape`), the caption's words for each mode (`shareWords`, under the viewer's own title with `withTitle`), what the map shows now (`currentShareFrame`) and, in Analyse with a species (`$shareMakesGif`), the steps a GIF runs through (`shareTimeline`, each step's frame from `frameAt`: Migration's month as tiles to load, coloured with `migrationRecordScaleAt`, or Spread's cells for the year from `spreadMapAt`). `MapCanvas` publishes the page's map and MapLibre's Map class once its style is in (`$shareSource`), which the preview waits for; `SharePreview.vue` copies the page's map into a flat, draggable preview (`previewMapOptions` in `src/lib/map/sharePreview.ts`), which loads its own data as it moves (`createFrameLayers` in `src/lib/map/frameLayers.ts`: Migration's and Explore's hexes through an occurrence layer of its own, its grid level following the latitude the preview opened at (`latitude`), as a flat map's hexes keep their size as it moves, and one level finer than its zoom gives (`finerLevels`, `SHARE_FINER_LEVELS`), as the map is small, coloured with the page map's `paintHexLayer`, or Spread's cells) and plays a GIF's timeline with `usePlayback` (`shareTimeline`'s steps), so the page's map, its view and its month or year never change. Opened on a record (`$shareRecord`, set only by a record's own Share and cleared by `closeShare`; the map's button shares the view even with a record open), in Explore or Near me, the panel draws that record instead (`loadShareRecord` in the share store, `shareRecord` in `src/lib/share/record.ts`): the same record lookup, name lookup and photo the record list uses, no new host. In Analyse the panel draws the species likewise (`featured`, from `shareWords`: its names, its lead photo from `photosForTaxon`, looked up at the taxon's own rank, and its years; along the bottom a GIF frame adds the timeline's bars (under the years in landscape's side panel), from `stepCaption` in the share store, counted in the area the image shows by `loadShareBars` (`src/stores/share-bars.ts`): Spread's from its cells in that area, loaded for the framing first (`cellsWithin` in `src/lib/analyse/spreadWithin.ts`, then `spreadBarsOf`), Migration's from one GBIF month count with the area's polygon, and one more for a measure's baseline; on Spread's first records the legend card becomes that year's cells (`cellsLegend`)), and the title card holds the logo alone, so `drawCaption` returns no title box and the preview offers no title field. Outside Explore the preview drops the page's selection (and in every mode the page's hover outline). Near me's title names the area's top country, from one GBIF `country` facet over the same circle the panel counts (`nearCountry`). In Near me it is held on the area (`coveredByCaption` in `src/lib/share/compose.ts` says what to keep it clear of). The card's basemap and theme toggles restyle the preview alone (`buildStyle`, then `withOverlayOf` keeps its data and how it is drawn, in the theme's colours; `readThemeStyle` in `src/lib/theme.ts` reads a theme's tokens whichever the page is in), and the image copies the preview's style and credits that basemap (`shareWords`). Once the preview rests, `useShareImage` makes the image from its framing: `createFlatRenderer` (`src/lib/map/flatRender.ts`) draws it in a hidden map 540 px wide, its hexes at the preview's grid level (`heldLevel`) and its pixel ratio making up the image's size (`imageSize`, by shape and resolution), a frame at a time, and `drawShareImage` (`src/lib/share/compose.ts`, in the picked theme's own tokens and fonts, at the UI scale picked, `SHARE_UI_SCALES`) floats the title, the logo, the legend and the credits over it, its legend binned for that map's own grid level (`legendScaleAt` in `src/stores/legend.ts`), saved as a PNG or written as a GIF, a frame at a time, with the bundled `gifenc` (`startGif` in `src/lib/share/gif.ts`). With "Top 5 species" on (as it starts, for a still), the card loads the species panel's contents as the image is made (`loadTopSpecies` in `src/lib/share/topSpecies.ts`): one GBIF facet request for the area the image shows clear of the panel (`shownArea`), or the hex picked on the preview, or Near me's radius (`topSpeciesFilter` in the share store; the preview finds it with `FrameLayers.cellAt`, holds its grid level there with `FrameLayers.hold`, and outlines it in its style's `selected` source, which the image copies), then the tables' own name and lead photo lookups. When the What filter picks one species (`filtersOneSpecies` in the share store), the panel carries `isLoneSpecies` and `drawLoneSpecies` draws that species alone on its own card, which `coveredByCaption` and `shownBesideSpecies` take into account. Photos are drawn only from hosts that send CORS headers (`photoCrossOrigin`), as any other would stop the browser saving the canvas; the rest show initials. The preview and the hidden map share one tile cache (`shareTiles` in `frameLayers.ts`), so remaking the image after a pan or a new setting fetches only tiles neither has; the hidden map never moves, so it loads no ring around its view (`isStill`). Nothing is sent anywhere else: the files are made in the browser, downloaded, or handed to the device's share sheet (which is how the main button saves on iPhone and iPad, `savesToPhotos` in `src/lib/share/savesToPhotos.ts`, as a download there goes to Files, not Photos). `src/stores/share-hint.ts` points the button out once a view that can be shared has shown for twenty seconds, timed from when any tour closes (`startShareHint`, drawn by the control's `setHint`): "Generate a GIF" in Analyse and "Generate an image" in Explore and Near me, with a sample from `public/images` in the page's theme (`gif-preview-*` and `image-preview-*`, made with the share card itself), until it is closed or the card opens (`closeShareHint`), remembered per kind in `localStorage` (`gif-hint-closed`, `image-hint-closed`).

## Filters

Every filter is one entry in `FILTERS` in `src/stores/filters.ts`. From that list the store derives:

- `$occurrenceFilter`: every set filter as one `OccurrenceFilter`, which the map, panels and charts all query with
- `$filterPills`: the removable pills for set filters
- `$groupCounts`: the badge on each rail group
- `clearFilters()`: "clear all"

The helpers `list`, `flag` and `nullable` cover the common shapes (a set of values, an on/off switch, an optional single value).

An `OccurrenceFilter` becomes GBIF query parameters in one place, `filterToParams` in `src/lib/gbif/occurrence.ts`. The GraphQL queries are built from those same parameters (`toPredicate` in `graphql.ts`), and the map tiles use `tileParams` in `maps.ts`, so the three can't drift apart.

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

## Offline and caching

`integrations/service-worker.ts` writes `dist/sw.js` with Workbox after the build. Its comment lists the strategy for each kind of request (GBIF JSON, tiles, images, basemaps, pages, baked data). A new host that should work offline needs a rule there.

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

The e2e build (`pnpm build:e2e`) bakes from `tests/e2e/fake/world.ts`, a small fixed stand-in for GBIF, iNaturalist, the basemaps and the geocoder. The browser gets its answers from the same file, so baked and live data agree. A new request the app makes needs an answer there, or the journeys will fail. `tests/unit/helpers` has fakes for the network, storage and tiles.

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
4. If it's in the header nav, add it to `SiteHeader.astro`.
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
