# Taxonomap design system

The rules for how Taxonomap looks. Read this before changing anything visual: colours, type, the logo, or a new component.

The code is the source of truth. This file explains it and names where each part lives; if they disagree, fix this file.

| Part                         | Lives in                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Colour, radius, motion       | `src/styles/tokens.css`                                                                                                              |
| Fonts, Tailwind theme, bases | `src/styles/global.css`                                                                                                              |
| Map density ramps            | `src/lib/ramp.ts` (choice stored by `src/stores/ramp.ts`)                                                                            |
| Logo                         | `docs/brand/wordmark-light.svg` (the master artwork); paths in `src/lib/wordmark.ts`, drawn by `src/components/atoms/Wordmark.astro` |
| Favicon                      | `public/favicon.svg`                                                                                                                 |
| Logo artwork                 | `docs/brand/` (mark, app icon, light and one-colour cuts, logo with outlined letters, README banners)                                |
| Brand board                  | Claude artifact "Taxonomap brand" (canvas, for reference)                                                                            |

## Principles

- **The data is the colour.** Chrome stays quiet (forest and paper neutrals) so the density hexes and photos carry the page. One accent, used sparingly.
- **Field notebook, not dashboard.** Serif headings, a soft serif wordmark, warm paper in light mode. Avoid glossy gradients, glows and neon.
- **Two equal themes.** Dark "forest" is the default; light "paper" is a full theme, not an afterthought. Every change is checked in both.
- **Accessible by default.** Text meets WCAG 2.2 AA (4.5:1) on `--bg` and `--surface` in both themes. Never rely on hue alone.

## Colour

Always use the tokens (`var(--accent)`, or Tailwind's `bg-surface`, `text-muted`, `border-border` and so on). Don't write hex values in components. The exceptions are places that can't read CSS: the satori Open Graph card and MapLibre fallbacks. Keep those in step with the tokens by hand.

### Dark theme (default)

| Token               | Value                    | Name   | Use                               |
| ------------------- | ------------------------ | ------ | --------------------------------- |
| `--bg`              | `#0c120f`                | Spruce | Page background, app-icon tile    |
| `--surface`         | `#121a16`                | Canopy | Panels, pills, cards              |
| `--surface-2`       | `#18231e`                |        | Hover, nested surfaces            |
| `--surface-3`       | `#202d26`                |        | Pressed, deepest nesting          |
| `--border`          | `#2b3c33`                | Moss   | Hairlines                         |
| `--border-strong`   | `#3e5247`                |        | Emphasised dividers               |
| `--text`            | `#f2ede2`                | Bone   | Body text, wordmark (16.2:1)      |
| `--text-muted`      | `#a8b8ae`                | Lichen | Secondary text (9.1:1)            |
| `--text-subtle`     | `#93a79b`                |        | Captions, metadata (7.4:1)        |
| `--accent`          | `#e89141`                | Amber  | Selection, focus, the fern's coil |
| `--accent-contrast` | `#1d1404`                |        | Text on an accent fill            |
| `--accent-soft`     | `rgb(232 145 65 / 0.16)` |        | Selected-row and active tints     |
| `--focus`           | `#f2a865`                |        | Focus ring                        |
| `--danger`          | `#ff8a7a`                |        | Errors                            |

### Light theme (`[data-theme='light']` on `<html>`, or on the share card's preview)

| Token               | Value                   | Name   | Use                               |
| ------------------- | ----------------------- | ------ | --------------------------------- |
| `--bg`              | `#f5efe3`               | Paper  | Page background                   |
| `--surface`         | `#fdfaf3`               | Vellum | Panels, pills, cards              |
| `--surface-2`       | `#efe7d7`               |        | Hover, nested surfaces            |
| `--surface-3`       | `#e5dbc6`               |        | Pressed                           |
| `--border`          | `#d8ccb5`               | Sand   | Hairlines                         |
| `--border-strong`   | `#b9a989`               |        | Emphasised dividers               |
| `--text`            | `#0e1813`               | Forest | Body text, wordmark (15.8:1)      |
| `--text-muted`      | `#3f5c4c`               | Fern   | Secondary text (6.4:1)            |
| `--text-subtle`     | `#556159`               |        | Captions, metadata (5.7:1)        |
| `--accent`          | `#a45710`               | Rust   | Selection, focus, the fern's coil |
| `--accent-contrast` | `#fffaf0`               |        | Text on an accent fill            |
| `--accent-soft`     | `rgb(164 87 16 / 0.12)` |        | Selected-row and active tints     |
| `--danger`          | `#b3261e`               |        | Errors                            |

`--leaf` (`#27553a`, Leaf) colours the leaf on the fern mark in both themes. It is decoration, not text: on forest it sits low (2.2:1), as drawn.

**Accent rules.** The accent marks what is selected, active or focused, plus the fern in the logo. It is not a decoration colour and not a second button style. Text on an accent fill uses `--accent-contrast`.

### IUCN Red List

`--iucn-{lc,nt,vu,en,cr,ew,ex}` fill the code square in the species page's Red List chip, each with a matching `-text` colour (4.5:1 or better). Threat levels rise in hue and lightness from amber (Near threatened and Vulnerable share one colour) to coral in forest, and from bright amber (with dark text) to brick red on paper. Extinct uses the text colour. The chip always shows the category name too, so the colour is never the only cue. Species GBIF lists as "not evaluated" or "data deficient" get no chip.

### Range dots

`--range-introduced` (the `--iucn-en` orange) and `--range-invasive` (the `--iucn-cr` coral) mark the rows of the species page's "Introduced range" list. They sit beside a text label, so they never carry meaning alone.

### Spread cells

`--spread-new` colours Spread's newly recorded cells, in the map, the chart and the legend: the ramp's lightest stop (`--ramp-7`) on forest and a mid stop (`--ramp-5`) on paper, where the lightest fades into the page. Cells recorded before use `--ramp-2` in both. The map reads the same stops (`NEW_CELL_STOP` in `src/lib/map/style.ts`), so both follow the viewer's ramp.

### Basemap land

`--map-land` fills the plain basemap's land: `#2b3c33` (Moss) on forest, lifted off `--bg` so the map shows under the hexes, and `--bg` on paper. On the dark style, water drops to `--bg` so land reads lighter than sea, as on paper.

### Map density ramps

The hexes are shaded on a log scale through 8 stops, `--ramp-0` to `--ramp-7`. The map bins use stops 1 to 7. Charts that want a single data colour use `var(--ramp-4)`.

- The default is **Lichen to fern** (deep teal to pale straw), set in `tokens.css` and as `DEFAULT_RAMP` in `src/lib/ramp.ts`. A unit test keeps the two in step.
- Viewers can pick another ramp under Settings on the map's left rail (or in the phone filters sheet). The choice is saved in `localStorage` (`map-colours`) and written onto `<html>` as `--ramp-*` overrides.
- Below the ramps, Hexagon opacity (`HexOpacitySetting.vue`) sets how opaque the hexes are zoomed out, from 20% to 100% (78% by default); closer in they fade 15% further, as before. It is saved in `localStorage` (`map-hex-opacity`, `src/stores/hex-opacity.ts`) and repaints the Explore and Spread layers; share images copy the page map, so they follow it.
- Choices: Lichen to fern, Viridis, Forest to pollen, Cividis, Plasma, Mako, Batlow, Bamako.
- A new ramp needs 8 stops that rise steadily in lightness from dark (few records) to light (many), so the order reads in greyscale. Its end stops must stay visible on both basemaps.

## Typography

| Role               | Font                        | Token / class                            | Notes                                                  |
| ------------------ | --------------------------- | ---------------------------------------- | ------------------------------------------------------ |
| Interface and body | Lexend (variable)           | `--font-sans` (the default)              | Everything that isn't a heading                        |
| Headings, display  | Source Serif 4 (variable)   | `--font-serif`, `h1–h3`, `.font-display` | Optical sizing on, tracking −1%                        |
| Scientific names   | Source Serif 4 italic       | `.sci-name`                              | Every Latin binomial, everywhere                       |
| Wordmark only      | Fraunces SemiBold, outlined | none (artwork, not a loaded font)        | The letters are drawn shapes; the font is never loaded |

- Fonts are self-hosted through `@fontsource` packages. Don't add Google Fonts links. The sans and serif files are preloaded in `BaseLayout.astro`.
- Use sentence case for headings, buttons and labels.
- Use `tabular-nums` wherever counts sit in columns or change live.

## Logo

The logo is a **fiddlehead fern** (a frond unfurling: life still being discovered) to the left of the word **Taxonomap** in Fraunces SemiBold.

- **The wordmark**: Fraunces SemiBold, optical size 70, softness 20, no wonky letters, letter spacing 0.045em. Capital T, the rest lowercase. In the artwork the mark is about as tall as the type size and sits 0.17em from the T. Never retype the wordmark, and never show the plain word as a logo. In running text the name is plain "Taxonomap".
- **The mark**: a coil ending in a ball, on a stem that sweeps down to the left, with one leaf. Coil, stem and ball use `--accent`; the leaf uses `--leaf`. The letters use `--text`. So the logo follows the theme with no extra artwork.
- **The artwork is the master.** `docs/brand/wordmark-light.svg` is the logo as designed on the brand board (exported from it, letters outlined); `wordmark-dark.svg` is the same artwork recoloured. Never retype the wordmark. Change the master, then update its copies: the paths in `src/lib/wordmark.ts` (`LOCKUP`, drawn by `Wordmark.astro`; the mark alone as `BALL`, `COIL` and `LEAF`, drawn by `Wordmark.astro` on phones, `WebglNotice.vue` and `ChecklistFinish.vue`), the README banners, the mark files, the app icon and the favicon. The Open Graph card reads `wordmark-dark.svg` directly. The artwork is 104.78 units to the em: `Wordmark.astro` draws it with the word at 1em, so the logo sizes from the parent's font-size (22 px in the header pill).
- **Small screens**: below 640 px the header shows the mark alone (the letters are hidden). The link keeps its "Taxonomap home" label for screen readers.
- **Clear space**: keep at least half the coil's width clear around the logo. The bare mark stays at least 24 px tall; below that, use the app tile.
- **Colourways**: on forest, Amber mark and Bone letters. On paper, Rust mark and Forest letters. The leaf is Leaf on both. One colour: all Forest on paper or Amber.

### Icons

- **Favicon** (`public/favicon.svg`): the app icon as is (the mark on a Spruce rounded square, rx 14 of 64), so the browser tab matches the logo. At 16 px the leaf merges into the tile; that is accepted.
- **App icon** (`docs/brand/app-icon.svg`): the mark on the tile, for 32 px and up (social avatars, home screens). `src/pages/icons/[name].png.ts` renders the PNG cuts from it at build: 192 and 512 px for the web app manifest, a full-bleed 180 px `apple-touch-icon` (iOS rounds the corners itself), and a full-bleed maskable 512 px with the mark shrunk into Android's safe zone.
- **Browser bar**: `theme-color` follows the chosen theme (`--bg`: Spruce or Paper). Its two values sit on the meta tag in `BaseLayout.astro`.
- Don't add other logo variants; derive from these files.

## Shape, depth and motion

- **Radius**: `--radius-sm` 6 px (chips, small controls), `--radius` 10 px (pills, inputs, buttons; Tailwind `rounded-md`), `--radius-lg` 16 px (panels, flyouts, cards).
- **Shadow**: one shadow, `--shadow` (`shadow-panel`), only on things floating over the map (header pills, rail, panels, legend). Content inside a panel is flat and uses borders.
- **Borders**: 1 px `--border` hairlines. Use `--border-strong` only for emphasis.
- **Motion**: `--ease` with `--dur-fast` (200 ms) for hovers, `--dur` for panels, `--dur-slow` (300 ms) for flyouts. All drop to 0 under `prefers-reduced-motion`.

## Layout and components

- **The map is the page.** The header, rail, panels and legend float over it as separate pills with gaps (`--header-gap`), never as a solid bar. Wrappers are `pointer-events: none` so the gaps pass clicks through to the map; only the floating pieces are clickable.
- **Header** (`SiteHeader.astro`): wordmark pill, search, nav pill (Map, Tree of Life), theme toggle. Height `--header-height` (44 px).
- **Footer** (`SiteFooter.astro`, content pages only): the wordmark linking home beside the privacy and terms links (the pages live on the main site, taxonomap.com), at the species page width. A page's data credit (`.page-credit`) sits directly above it as one block under a single rule.
- **Mode switch**: Explore, Near me and Analyse. From 768 px it's a `SegmentedControl` at the top right of the map, as tall as the basemap switch beside it (2rem), the selected mode in accent, its corners concentric with the container's (`--radius` less the 1px border and 2px padding, as in the basemap switch); below that, one accent `ModeMenu.vue` button names the mode and drops the other two out beneath it, one after the other.
- **Analyse panel**: with no species, two numbered steps under an intro that says the numbers are records sent to GBIF, not counts of the species: 1 Choose a view, Migration or Spread as two cards side by side (`AnalyseViewChoice.vue`, the house selected state), then 2 Pick a species: a search box, the count, then the starting list (until you type, migrants first for Migration and invasive species first for Spread) (with "More species in GBIF" below it once you type), which scrolls inside the panel (most of the screen in the phone sheet), each row a 44 px photo (`SpeciesThumb.vue`), its names, small dotted tags (Migrates in `--ramp-4`, Introduced and Invasive in the range colours) and a chevron, the whole row one button that opens the species in the chosen view; with one, the species card with Change, Settings (`AnalyseSettings.vue`, for both views, in the house `SettingsCard.vue`: a closed 40 px row (44 px on touch screens), the sliders icon, Settings, then Change and the chevron, that opens to one card of hairline-divided rows: Years first, the range in words over the species' mapped records each year as bars from 1900 (accent inside the range, `--border-strong` outside, on a square-root scale with a hover tip, as the When filter), a two-handle slider along their foot; a press or drag on the chart moves the nearer handle, as the When filter does, and the bars and track follow a drag as it goes, the range stored when it ends, then a label, with an `InfoTip` where it needs explaining, on the left of each control) and underlined Migration and Spread tabs, as in Near me. Migration shows the month in the serif display face with its record count, 12 month bars in `--ramp-4` with the picked one in accent (each a button), then a 44 px accent Play and 40 px back and on buttons. Spread is the same frame by year, its bars matching the map's settings: by first record, each bar stacks the cells first recorded that year (`--spread-new`) on those recorded before (`--ramp-2`), the map's spread cells use the same two colours (keyed in the legend dock, in place of the density legend, as "Cells in" the year over a bar split to scale between the two, the new count and the total beside their colours, each with a ~, as they are estimates from GBIF's tiles (the panel's line reads "About 12 new cells"); with no cell in view it greys the bar and says how far the nearest is, with Fly to nearest, as the density legend does); as a heat map, the map shades records per cell on the ramp with the density legend following the measure, and the bars are the year's records (or share, or rate) in `--ramp-4`, keyed by the density legend alone; both views' charts sit in the same 7rem slot (`h-28`), so switching views moves nothing below them; the chart itself is the year control (click or drag along it; no separate slider), and, under both views' play controls, the countries as a table (`AnalyseCountries.vue`, one table the two views share, so it stays as it is when they switch, over every year whatever the range), filling the panel's remaining height down to a 15rem minimum, so open Settings scroll the panel rather than squash it, and scrolling under a sticky header with a Load all button at the bottom, sortable by country, first record and records (house sort headers, as in the species tables); each country name is a button to its records on the map, turning accent on hover, with "Pick a country to see its records on the map." under the table, outside its scroll, so touch screens, which have no hover, are told too. Records with no known country (GBIF's `ZZ`) are plain text. With the panel closed, a floating player (`AnalyseFloatingPlayer.vue`, one shadowed `--radius-lg` surface) holds back and on as quiet icon buttons either side of the 44 px accent Play, a hairline, the month or year in the display face over its value in `--text-muted`, and from 1100 px the view's bars as a 32 px strip (`AnalyseMigrationBars.vue`, `AnalyseSpreadBars.vue`, the panel's charts at a smaller height, which pick a step the same way); it sits bottom centre from 768 px, its chart narrowing to keep clear of the legend dock, and below that sits inside the legend dock, above the legend with a hairline between, the dock taking a fixed width beside the zoom buttons (up to 22rem) so it holds still as the count changes (the bars are left out there), and shares the panel's playback, so playing carries on as the panel opens or closes. Each view's explanation sits in an `InfoTip` (a small info button beside the month or year that shows it on hover, focus or tap) rather than as text above the chart. Settings' other rows are Sources for Migration only (All records | Citizen science, with an `InfoTip` naming the platforms; Spread takes every record, and the rail offers no filters on it), Measure for both views (a select of Records, Share of bird records, Per million records and Share of its records; faded, not hidden, on Spread's first-records map, so the card doesn't jump), Fewest records for both views (a number box, 2 by default: hexagons with fewer records aren't drawn, and Spread's first-records cells count from the year they reach it) and, on Spread only, Map (First records | Heat map) and Count (Cumulative | Year by year), then Playback for both views (Slow | Normal | Fast, with an `InfoTip`), each two-way choice a `SegmentedControl`; the bars follow the same settings, so there's no setting of their own. On Migration, the group share colours the map by share of the group's records on the same ramp, its legend reading "Share of bird records" with fixed share bins (0% to 30%); per million and its own share keep the record bins, scaled to an average month, the legend reading "Records per cell, in an average month".
- **Analyse cell tip**: hovering a cell in Analyse shows its records (medium weight), then the change since the step before as a ticker chip (`RecordChange.vue`: a `--surface-2` chip, a solid triangle up or down in `--text-muted` and the number, then "vs Apr", or the year before in Spread, in `--text-subtle`; direction is never colour alone; the chip shimmers in place while the change loads, and its words are read out and shown on hover), and under them the mouse icon with "More info" in `--text-subtle`. In Spread the tip first shows the tiles' estimate with a ~ (the chip shimmering), then the cell's live count once the pointer rests on it. A click (a tap on phones) pins it as a 15rem `--radius-lg` panel (`AnalyseCellTip.vue`): the cell's country with a close button, the records and change, a `CellSparkline.vue` of the cell's records by month (Migration) or year (Spread, counted live over the cell) in `--ramp-4` with the step on the map in accent and the peak written under it, then "Top sources" (GBIF datasets, the default) or "Top recorders", switched by the word itself: a native select laid invisibly over it, one step stronger than the label with a small chevron, kept as you pin other cells. A View in Explore button (`LegendAction`) opens Explore on the species, the step's years (and month) and that cell. The tip opens below the cell in the map's top half, keeps clear of the sides, and closes on a click off it (which pins nothing new), a zoom, a new step or Escape.
- **Phone bottom row** (below 768 px): a wide button named after the mode, which opens Explore's results, Near me's list or Analyse's panel, with the record count in Explore (everything the filters match) and Near me (within the radius); and Filters as a square icon button with its count badge. Both are 44 px tall with `--radius` corners. The legend dock and MapLibre's zoom and info buttons sit above the row, info on top.
- **Map controls**: MapLibre's zoom buttons, the share button and folded credits (the info button) are restyled in `MapCanvas.vue` to match: 40 px squares in a `--border` hairline box with `--radius` corners and the shadow, the house stroke icons drawn in `--text` (info in `--text-muted`) through a CSS mask so both themes need no filter, and the `--focus` ring for keyboard focus only. Share sits between zoom and info, disabled in Near me until an area is picked and in Analyse until a species is, with a tip to its left saying so on hover, focus or tap (`aria-disabled`, so the keyboard reaches it). From 768 px the stack slides left of an open side panel, as the mode and basemap switches do, so it stays in reach.
- **Share card** (`ShareCard.vue`): opened by the share button, a modal `<dialog>` in the middle of the page (up to 40rem wide, phones included) over a backdrop of black at 55%, a `--radius-lg` surface with the shadow. Escape, the close button or a click on the backdrop closes it, and focus goes back to the share button. Its preview (`SharePreview.vue`) is the image as it will be: a flat map to drag and zoom (by mouse, touch or keyboard) under the image's own caption, in the chosen shape, kept within 55% of the window's height. The image is made from that framing half a second after it rests; until then, and while it is made, Download and Share are disabled with a spinner in place of their icons, (screen readers hear its progress; a GIF's frames have an accent bar along the bottom edge of the preview), and a failure says so with Try again. In Explore with a record open in the cell's list, the panel shows that record instead (its checkbox reads "Record details"): the photo with its credit, the name with the scientific name in italic under a common one, a hairline, then up to five details, each a label in `--text-subtle` over its value (date, type, recorders, accuracy, source); no hexagon can be picked then. The page's selected or pinned hexagon is drawn only in Explore. In Near me the page's record isn't drawn either, and the map can't be moved: the radius is fitted in the middle of the space the title card, the legend and the species panel leave (the legend is ignored where that would leave too little), and the line reads "The map stays on your area." Elsewhere the line under the preview reads "Drag and zoom the map to frame the image." For a GIF, the preview plays its months or years, at the Playback setting's speed and looping from the first (paused at first with reduced motion), with the Analyse panel's play, back and on buttons (`AnalysePlaybackControls.vue`) beside that line; they are disabled, and the preview still, until the GIF is made. The title is edited in place: a field lies over the drawn title, see-through (a text cursor, and a `--text-muted` border on hover) until focused, then a `--surface` field in the title's own face across the preview (the drawn card's height, or 1.5rem where that is taller, as on a phone; text at least 16 px); Enter or Escape ends the edit, and cleared, it goes back to the map's own title. Below: the shape as a `SegmentedControl` on a row of its own, always showing (Landscape 1200×630, Square 1080, Portrait 1080×1350, remembered), then Settings (`SettingsCard.vue`, as in the Analyse panel, closed at first) with the resolution (Standard, or High: twice those sizes, with a GIF's longer side 800 px or 1200 px; the size in pixels is written in `--text-muted` to the left of the toggle), the image's basemap as another (Plain, Satellite, starting with the page's, which never changes), its theme as another (Light, Dark, likewise), UI scale as another (Small 80%, Medium, Large 120%: the size of everything that floats over the map, not the map's own labels, nor, at Large in landscape, the species rows, which have no room to grow) and Top 5 species, then an accent Download button naming the file type and Share where the device can share files, then Copy link to this view. The image is in the theme picked there, which starts as the page's (`data-theme` on the preview gives it that theme's tokens): the map drawn flat (the page's globe never changes) to every edge, under two `--surface` pieces with a `--border` hairline, sized for a phone's feed, where an image is about 390 px wide. At the top left, a card as wide as its words: the title in the serif (a scientific name in italic) over the details in `--text-muted`, if any. That card starts with the logo (mark and word) and a hairline (in Analyse the card is the logo alone, with no title to edit: the species goes in the panel's place, as a record does, with its lead photo and credit, its names, then Years and, for citizen science, Sources; along the bottom it is a shorter tray, the photo at the left and beside it the name, the scientific name, the details on one line and "Image by" the photographer and licence in `--text-subtle`, then, past a hairline, the timeline's bars, counting only the records (or cells) in the part of the map the image shows, filling the rest of the tray, as on the panel's chart (`--ramp-4`, or Spread's first records as `--ramp-2` under `--spread-new`), the frame's step in accent, with the month letters, or the first and last years, under them in `--text-subtle`; while they are counted for a new framing, still skeleton bars in `--border` hold their place, and Spread's legend card keeps its title over a `--border` bar), the legend (the density ramp, labelled under every other colour as the map's legend is, or, on Spread's first records, the legend dock's "Cells in" the frame's year over a bar split to scale between new and the rest, the counts at its ends, greyed with "No cells in view" when there are none) has its own card at the bottom left, and the credits (GBIF.org and the basemap's) are written straight on the map at the bottom right, in `--text` outlined in `--bg`: level with the foot of the legend's card, or on their own line below the containers in landscape with the species panel. A "Top 5 species" checkbox in Settings (on each time the card opens, and left out for GIFs) adds a `--surface` panel (`speciesPanel.ts`) of the area's most-recorded species: the first with a large photo, its photographer and licence inset on a dark shade, then four rows of photo, name, records and photo credit (a long photographer's name is cut short, never the licence; with no photo it shows the name's initials). While it is on, except in Near me, the hexagon under the pointer is outlined as on the map (in the preview only), and a click on a hexagon in the preview (or Enter, for the one in the middle of the map) shows that hexagon's species instead, outlined in accent in the preview and the image; in Explore, the hexagon open on the page starts picked. The map then moves to centre the hexagon in the space clear of the panel, its cells the size of that hexagon in the preview and the image (zooming to suit when it was picked on the page), and can't be dragged or zoomed until it is let go (the line under the preview says "The map stays on the selected hexagon."); another can still be picked. That line adds "Select a hexagon to show its species." until one is, and then holds "Unselect hex", a button in the house link style (44 px tall); clicking the hexagon again does the same. While they load, after each move or new shape too, the panel shows still skeleton blocks in `--border`. In landscape it stands down the whole right side with the rows under the first; in square and portrait it runs along the bottom, the first on the left and the rows on the right, with the legend and credits above it. The hexagons keep one size at every latitude, as the map is flat, and change only as it zooms; the image's are the preview's. The map is drawn 540 CSS px wide and scaled up to the image, so its labels read there too. A GIF frame writes its month or year large in the sans (Lexend, medium) on a `--surface` pill under the title card.
- **Left rail** (`FilterRail.vue`): icon buttons with short labels (What, When, Where, How, Source, then Settings after a divider). Each opens a flyout beside the rail. The flyout's heading stays put and only its body scrolls. Below 768 px (the `rail` breakpoint, the same width as the sheets) the rail gives way to a Filters button that opens the filters sheet.
- **Text links**: a plain `<a>` with no class gets the house link style (underlined in `--accent`, accent on hover) from `global.css`. Don't restyle links per page; give a link a class only when it isn't a text link (a button, chip or nav item).
- **Search boxes** use `SearchInput.vue`: the leading icon, a spinner while results load, and its own clear button (iOS Safari draws none). Don't hand-roll a `type="search"` input.
- **Long scrolling lists** get edge fades: the `.fade-list` class plus `useScrollFade`. In markup that never hydrates (the pre-rendered species page), add `.fade-scroll` instead of the composable; it drives the same fades from CSS.
- **Names still loading**: a result whose iNaturalist name is on its way holds the name's place with `NameSkeleton.vue`, so a name never shows and then changes. Its scientific name shows throughout.
- **Toggles** (`SegmentedControl`; the basemap switch uses it too): one accent highlight sits behind the selected option's text, inside the control, and slides to the next option picked (`--dur`, `--ease`), so it moves with the control and never covers a label.
- **Selected state**: an accent border with an `--accent-soft` fill and a small "Selected" label in accent. Don't add checkmark icons. A label sitting on that fill mixes in 15% of `--text` (`color-mix(in srgb, var(--accent) 85%, var(--text))`), as plain Rust on the tint is only 4.3:1 on paper.
- **Visually hidden radios or checkboxes** inside a label: give the label `position: relative`, so focusing the input doesn't scroll the page.
- **Icons**: 24×24 stroke icons, `stroke-width` 1.7, `currentColor`, round caps and joins. Mark them `aria-hidden`; the control carries the label.

## Reading settings

Viewers can change how text reads from the welcome card ("Reading and display options") or under Settings. `src/stores/reading.ts` saves the choices in `localStorage` (`reading`) and writes them onto `<html>` as data attributes, which the rules at the end of `global.css` style. An inline script in `BaseLayout.astro` applies them before first paint.

- **Text size** (`data-text-size`): `large` is 112.5%, `larger` 125% of the root size. Size text in `rem`, never `px`, so it scales.
- **No italics** (`data-no-italics`): everything upright, scientific names included.
- **Wider spacing** (`data-wide-spacing`): WCAG 1.4.12 letter, word and line spacing. Check new layouts don't clip with it on.
- **Reduce motion** (`data-reduce-motion`): the same as `prefers-reduced-motion`. In script, ask `prefersReducedMotion()` rather than the media query.
- **Render scale** (`renderScale`, no attribute): how many canvas pixels the map draws per CSS pixel. Max (3×), High (2×, the default) or Low (1×), never more than the screen's own density; `mapPixelRatio()` in the store works it out. Filling pixels is the costliest part of a frame on a phone, so a 3× phone draws at 2× unless its viewer picks Max, and Low is for older phones. The control offers only the scales the screen can tell apart (`renderScalesFor()`): Max on screens denser than 2×, High on screens denser than 1×, and nothing on a 1× screen. Keep `backdrop-filter` off surfaces over the map: it is redrawn every map frame.
- The welcome card also offers the map colours as a dropdown, colour-blind-safe ramps first (`colourBlindSafe` in `src/lib/ramp.ts`).

## Accessibility checklist

- Text contrast is AA in both themes. Check new colour pairs; `tokens.css` notes the ratio next to each text token.
- Every control works by keyboard and shows the `--focus` ring (`:focus-visible`, 2 px).
- Icon-only buttons have an `aria-label`; decorative SVG is `aria-hidden`.
- Colour-coded things also differ in lightness or carry a label.
- Respect `prefers-reduced-motion` (the duration tokens already do).
- Touch targets are at least 44 px on phones.
