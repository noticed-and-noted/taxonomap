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

| Token               | Value                    | Name   | Use                                |
| ------------------- | ------------------------ | ------ | ---------------------------------- |
| `--bg`              | `#0c120f`                | Spruce | Page background, app-icon tile     |
| `--surface`         | `#121a16`                | Canopy | Panels, pills, cards               |
| `--surface-2`       | `#18231e`                |        | Hover, nested surfaces             |
| `--surface-3`       | `#202d26`                |        | Pressed, deepest nesting           |
| `--border`          | `#2b3c33`                | Moss   | Hairlines                          |
| `--border-strong`   | `#3e5247`                |        | Emphasised dividers                |
| `--text`            | `#f2ede2`                | Bone   | Body text, wordmark (16.2:1)       |
| `--text-muted`      | `#a8b8ae`                | Lichen | Secondary text (9.1:1)             |
| `--text-subtle`     | `#93a79b`                |        | Captions, metadata (7.4:1)         |
| `--accent`          | `#e89141`                | Amber  | Selection, focus, the fern's coil  |
| `--accent-contrast` | `#1d1404`                |        | Text on an accent fill             |
| `--accent-hover`    | `#f2a865`                |        | A hovered accent fill (9.2:1)      |
| `--accent-soft`     | `rgb(232 145 65 / 0.16)` |        | Selected-row and active tints      |
| `--focus`           | `#f2a865`                |        | Focus ring                         |
| `--danger`          | `#ff8a7a`                |        | Errors, a fall in the stats ticker |
| `--gain`            | `#86c995`                |        | A rise in the stats ticker         |

### Light theme (`[data-theme='light']` on `<html>`, or on the share card's preview)

| Token               | Value                   | Name   | Use                                |
| ------------------- | ----------------------- | ------ | ---------------------------------- |
| `--bg`              | `#f5efe3`               | Paper  | Page background                    |
| `--surface`         | `#fdfaf3`               | Vellum | Panels, pills, cards               |
| `--surface-2`       | `#efe7d7`               |        | Hover, nested surfaces             |
| `--surface-3`       | `#e5dbc6`               |        | Pressed                            |
| `--border`          | `#d8ccb5`               | Sand   | Hairlines                          |
| `--border-strong`   | `#b9a989`               |        | Emphasised dividers                |
| `--text`            | `#0e1813`               | Forest | Body text, wordmark (15.8:1)       |
| `--text-muted`      | `#3f5c4c`               | Fern   | Secondary text (6.4:1)             |
| `--text-subtle`     | `#556159`               |        | Captions, metadata (5.7:1)         |
| `--accent`          | `#a45710`               | Rust   | Selection, focus, the fern's coil  |
| `--accent-contrast` | `#fffaf0`               |        | Text on an accent fill             |
| `--accent-hover`    | `#8a480c`               |        | A hovered accent fill (6.7:1)      |
| `--accent-soft`     | `rgb(164 87 16 / 0.12)` |        | Selected-row and active tints      |
| `--danger`          | `#b3261e`               |        | Errors, a fall in the stats ticker |
| `--gain`            | `#1f6b3a`               |        | A rise in the stats ticker         |

`--leaf` (`#27553a`, Leaf) colours the leaf on the fern mark in both themes. It is decoration, not text: on forest it sits low (2.2:1), as drawn.

**Accent rules.** The accent marks what is selected, active or focused, plus the fern in the logo. It is not a decoration colour and not a second button style. Text on an accent fill uses `--accent-contrast`. A button or link filled in accent turns `--accent-hover` on hover (lighter on forest, deeper on paper): `global.css` does it for any `<button>` or `<a>` with `bg-accent`, and the share card's Share (or Download, where it stands alone), the tour's primary button and the map's share button do it in their own styles. A selected option's fill (a toggle's highlight) is a state, so it has none.

### IUCN Red List

`--iucn-{lc,nt,vu,en,cr,ew,ex}` fill the code square in the species page's Red List chip, each with a matching `-text` colour (4.5:1 or better). Threat levels rise in hue and lightness from amber (Near threatened and Vulnerable share one colour) to coral in forest, and from bright amber (with dark text) to brick red on paper. Extinct uses the text colour. `--iucn-scale-lc` is Least concern's bar on the filter scale, brighter than the chip fill. The chip always shows the category name too, so the colour is never the only cue. Species GBIF lists as "not evaluated" or "data deficient" get no chip.

### Range dots

`--range-introduced` (the `--iucn-en` orange) and `--range-invasive` (the `--iucn-cr` coral) mark the rows of the species page's "Introduced range" list, beside a text label, and the countries in Analyse's country table, where introduced is a ring and invasive a filled dot (so shape tells them apart too), keyed above the table by an entry for each status some country there has ("From GRIIS" beside them), each entry a link-like toggle, underlined and accent on hover (`aria-pressed`; on, its label turns accent and medium weight) that narrows the table to its countries, with the status in each country button's label for screen readers. Both read the baked GRIIS table (`src/data/griis/`).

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

- **The wordmark**: Fraunces SemiBold, optical size 70, softness 20, no wonky letters, letter spacing 0.01em (1%). Capital T, the rest lowercase. In the artwork the mark is about as tall as the type size and sits 0.17em from the T. Never retype the wordmark, and never show the plain word as a logo. In running text the name is plain "Taxonomap".
- **The mark**: a coil ending in a ball, on a stem that sweeps down to the left, with one leaf. Coil, stem and ball use `--accent`; the leaf uses `--leaf`. The letters use `--text`. So the logo follows the theme with no extra artwork.
- **The artwork is the master.** `docs/brand/wordmark-light.svg` is the logo as designed on the brand board (exported from it, letters outlined); `wordmark-dark.svg` is the same artwork recoloured. Never retype the wordmark. Change the master, then update its copies: the paths in `src/lib/wordmark.ts` (`LOCKUP`, drawn by `Wordmark.astro`; the mark alone as `BALL`, `COIL` and `LEAF`, drawn by `Wordmark.astro` in the header, `WebglNotice.vue` and `ChecklistFinish.vue`), the README banners, the mark files, the app icon and the favicon. The Open Graph card reads `wordmark-dark.svg` directly. The artwork is 104.78 units to the em: `Wordmark.astro` draws it with the word at 1em, so the logo sizes from the parent's font-size (24 px in the search bar).
- **Header**: the header shows the mark and a small `--text-muted` chevron (it turns over while the menu is open) at every width, at the start of the search bar, a hairline between it and the search icon. It is a button ("Taxonomap menu") that opens the logo menu (a mouse click goes to the map instead), see below. The full logo appears in the footer.
- **Logo menu** (`SiteMenu.astro`, a native popover, opened by hovering over the mark with a mouse, or by a tap or the keyboard; a mouse click on the mark goes to the map): a `--radius-lg` `--surface-2` popover on a `--border-strong` hairline with the shadow, dropped 6 px under the search bar and as wide as it (on phones, as wide as the whole header, across the mode switch too), the mark keeping its `--surface-2` fill while it is open. From 32rem wide (a container query on the menu) it is three columns: a brand column in `--surface` with a hairline at its right, holding the full wordmark, the site's line "Explore species records from around the world." in `--text-muted`, "Visit taxonomap.com" as a house text link, and the privacy and terms links at its foot; then Application, this app's pages (`APP_PAGES` in `src/lib/site-pages.ts`; the menu is the only way to them, as the header has no nav), and Website (marked with the external-link icon; like every link to taxonomap.com, they open in a new tab), the main site's News, What’s new (its Releases page) and Contact (`HOME_SITE_PAGES`), each under a small `--text-subtle` label. Narrower, the brand column is a band across the top over the two link columns, and the privacy and terms links move to a row at the foot of the menu, under a hairline. Each row is 40 px (44 px on touch screens), 4 px apart, of icon and label in `--text-muted`, turning `--text` on a `--surface-3` fill on hover; the page you're on has the selected tint. Escape or a click elsewhere closes it. While this version's release is unseen (`src/stores/release-dot.ts`, the version in `localStorage` as `seen-release`), a 10 px accent dot, ringed in the fill behind it, sits on the mark's top right and an 8 px one follows What’s new's label (named "new release" for screen readers); both go once What’s new is hovered, focused or tapped, and come back with the next version in package.json.
- **Clear space**: keep at least half the coil's width clear around the logo. The bare mark stays at least 24 px tall; below that, use the app tile.
- **Colourways**: on forest, Amber mark and Bone letters. On paper, Rust mark and Forest letters. The leaf is Leaf on both. One colour: all Forest on paper or Amber.

### Icons

- **Favicon** (`public/favicon.svg`): the app icon as is (the mark on a Spruce rounded square, rx 14 of 64), so the browser tab matches the logo. At 16 px the leaf merges into the tile; that is accepted.
- **App icon** (`docs/brand/app-icon.svg`): the mark on the tile, for 32 px and up (social avatars, home screens). `src/pages/icons/[name].png.ts` renders the PNG cuts from it at build: 192 and 512 px for the web app manifest, a full-bleed 180 px `apple-touch-icon` (iOS rounds the corners itself), and a full-bleed maskable 512 px with the mark shrunk into Android's safe zone.
- **Browser bar**: `theme-color` follows the chosen theme (`--bg`: Spruce or Paper). Its two values sit on the meta tag in `BaseLayout.astro`.
- Don't add other logo variants; derive from these files.

## Shape, depth and motion

- **Radius**: `--radius-sm` 2 px (chips, small controls; Tailwind `rounded-sm` and `rounded`), `--radius` 4 px (pills, inputs, buttons; Tailwind `rounded-md`), `--radius-lg` 6 px (panels, flyouts, cards).
- **Shadow**: one shadow, `--shadow` (`shadow-panel`), only on things floating over the map (header pills, rail, panels, legend). Content inside a panel is flat and uses borders. On the map page the shadow falls only on the map, never on another floating piece: `AppShell.astro` turns `--shadow` off inside its floating layer (the header and the page's overlay) and inside MapLibre's controls, and gives each of those layers one `--shadow-drop` filter instead, so the layer casts its shadow as a whole beneath everything in it. Popovers and modal dialogs, in the top layer, keep their own (`--shadow-lifted`). Keep `--shadow-drop` in step with `--shadow`.
- **Borders**: 1 px `--border` hairlines. Use `--border-strong` only for emphasis.
- **Motion**: `--ease` with `--dur-fast` (200 ms) for hovers, `--dur` for panels, `--dur-slow` (300 ms) for flyouts. All drop to 0 under `prefers-reduced-motion`.

## Layout and components

### Window parts

Every panel, flyout and sheet is a window built from the same parts, lifted from the Explore results panel. Use these rather than hand-rolling them:

| Part         | Component                           | What it is                                                                                                                                                                                                   |
| ------------ | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Title bar    | `molecules/WindowHeader.vue`        | 44 px: serif title, its context after a hairline (`PanelSubtitle`), quiet buttons at the right, an optional back chevron (`leading`). `SidePanel` and `BottomSheet` (48 px) use it                           |
| Quiet button | `molecules/QuietIconButton.vue`     | 32 px icon button (44 px on touch and phones), `--text-subtle` until hovered, lifted to `--surface-3` when active or open, an accent dot for a non-default setting                                           |
| Stats strip  | `molecules/ResultsStats.vue`        | Three figures before the list; folds to one line in a short panel                                                                                                                                            |
| Pill tabs    | `atoms/PanelTabs.vue`               | 44 px row of 30 px pills with counts, the chosen one `--surface-3`, arrow keys move; on phones they split the width at 48 px                                                                                 |
| Search band  | `molecules/SearchInput.vue` `strip` | 52 px `--surface-2` band, the focus bar down its left edge, trailing sort, filter or scope buttons                                                                                                           |
| Section head | `atoms/ListSection.vue`             | 12 px name in `--text-muted` medium with a count or note at the right                                                                                                                                        |
| Row          | `atoms/ListRow.vue`                 | Leading 32 px photo or `IconTile`, title over subtitle, accessories at the right; rounded, unruled, 48 px (36 px dense, 56 px on phones); hover and keyboard highlight `--surface-2`, picked `--accent-soft` |
| Icon tile    | `molecules/IconTile.vue`            | 32 px `--surface-3` tile, accent-filled for the main choice                                                                                                                                                  |
| Tag          | `atoms/DotTag.vue`                  | 20 px `--surface-3` chip, an optional coloured dot before the words                                                                                                                                          |
| Form row     | `atoms/FieldRow.vue`                | Label (and a line under it) at the left, the control at the right, no hairlines                                                                                                                              |
| Empty view   | `molecules/EmptyState.vue`          | Icon tile, title, line, then outlined buttons                                                                                                                                                                |
| Setting menu | `molecules/ChoiceMenu.vue`          | A text button naming the choice in use ("2 km" with a chevron) opening ticked rows, each with an optional count (`IconMenu` with `text`)                                                                     |
| Foot         | `atoms/PanelFoot.vue`               | 37 px `--surface-2` band ruled off above: status at the left, `KeyHint` keycaps at the right; touch screens hide the hints                                                                                   |

Popover menus are small palettes: `--surface-2` on a `--border-strong` hairline with `--radius-lg` corners, options with rounded corners lifting to `--surface-3` (`IconMenu`, the header dropdowns, the logo menu's link columns).

- **The map is the page.** The header, rail, panels and legend float over it as separate pills with gaps (`--header-gap`), never as a solid bar. Wrappers are `pointer-events: none` so the gaps pass clicks through to the map; only the floating pieces are clickable.
- **Header** (`SiteHeader.astro`): no nav of its own (the logo menu carries the pages), the search (led by the fern mark, which opens the logo menu) in the middle of the page, up to 36rem wide, and at the right the page's own controls, the map's mode switch rightmost. Every page has the theme toggle there; the map adds the layers button before it from 640 px and the mode switch after it; the layers button is `BasemapMenu.vue`, a `HeaderDropdown` like the mode switch, opening Default and Satellite, each with a line on what it shows. `ExplorerOverlay.vue` teleports both in. The Tree of Life puts its Size by and Layout choices there instead, as two `HeaderDropdown`s naming what is picked with its icon (`TreeViewMenus.vue`, teleported in by `TreeExplorer.vue`); below 640 px they stay beside the search as their icons and chevrons alone (a slot child marked `.on-phones` keeps the header's right end on phones). The map's theme is also in Settings (the rail's flyout, or the phone sheet). Where the controls need more than their half allows, they keep it and the search slides over rather than squeezing it. On content pages and the Tree of Life the header instead takes the page's column (`isInColumn`; the layout sets `--column-width` and `--column-pad`): the search starts at the content's left edge and the theme toggle ends at its right, both sliding there by view transition (`--dur-slow`). Below 640 px the theme toggle and layers button give way and the search fills the row, with no width cap, beside the mode switch on the map. The tour's Tree of Life and "Beyond the map" steps point at the mark. Height `--header-height` (44 px).
- **Filter summary** (`FilterSummary.vue`, Explore and Near me, only while a filter is set): a slim 2rem pill (`--surface`, a `--border` hairline and the shadow) 6 px under the search bar, flush with its right end, or its left below 768 px (`#header-below-search` in `SiteHeader.astro`). The side panel and bottom sheets pass over the pill; its open list goes over them. It reads the records the mode shows in `--text-muted` ("12,480 records", Near me's within the radius once an area is picked; a shimmering `SkeletonBlock` holds its place while it is counted) and "3 filters" in `--text` with an accent underline, then a `--text-muted` ✕ that clears them all (a `--surface-2` fill on hover). "3 filters" is a button that drops a 20rem list below the pill, flush with the same end. The list is dense on purpose (13 px text, 24 px tokens): a line per group with something set, in the rail's order, edge-to-edge hairlines between them (the only lines in the list), its name in a 3.25rem `--text-subtle` column level with the first token, and its values as wrapping tokens, each a `--surface-2` fill with `--radius-sm` corners and no border, and a `--text-subtle` cross that removes just that value (the token turns `--surface-3` while the cross is hovered; a scientific name is in italic; a taxon still loading shimmers). A `--surface-2` footer band under a hairline holds "5 filters in 4 groups" in `--text-subtle` and Clear all in the house link style. A press elsewhere or Escape closes it, as does removing the last filter.
- **Footer** (`SiteFooter.astro`, content pages only): the wordmark linking home beside the privacy and terms links (the pages live on the main site, taxonomap.com, and open in a new tab, as the wordmark does), at the species page width. A page's data credit (`.page-credit`) sits directly above it as one block under a single rule.
- **Mode switch**: Explore, Near me and Analyse. It's `ModeSwitcher.vue` at the header's right, last of the controls there, a `HeaderDropdown` (the layers button is one too): a pill filled in `--accent` with the shadow (`--accent-hover` on hover and while open), the header's one accent control, naming the mode with its icon in `--accent-contrast`, then a chevron that turns over while it's open. A mouse opens it by hovering, a tap or the keyboard by pressing; Escape, a click elsewhere or focus leaving closes it. The menu drops 6 px below it (a `--surface-2` popover on a `--border-strong` hairline, `--radius-lg`, the shadow, 18rem wide, 6 px padding): a 48 px rounded row for each mode, its icon, name and a line on what it shows in `--text-subtle` (`description` in `MODE_OPTIONS`), turning `--text` on a `--surface-3` fill on hover, each icon in a 2rem `--surface-3` tile (`--radius`), the current row marked by its name in accent (mixed with 15% `--text`) and its tile filled in accent with `--accent-contrast` (the `HeaderDropdown` menus' own selected state, instead of the house one); below 768 px the pill drops the mode's name, keeping its icon and chevron. The side panel opens below the header, so the switch never moves for it: the panel slides in from the screen edge when it opens, as when it is tucked aside and brought back, except on a mode change made with a panel already out, where the new mode's panel takes its place at once (`instant` on `SidePanel.vue`, set by `ResponsivePanel.vue`).
- **Analyse**: the panel, the floating player, the phone's dial tray and the cell tip are described under [Analyse](#analyse).
- **Explore results panel** (`HexPanel.vue`): a flush panel (`ResponsivePanel` `flush`), so only its list scrolls.
  - The header reads "Explore" with a muted "results" or "selected cell" after it. On desktop a tuck-aside button sits before the close.
  - Then a stats strip (`ResultsStats.vue`): Records, with twelve month bars in `--ramp-2` and the busiest in `--ramp-4`, Species and the Busiest month, split by `--border` hairlines.
  - Then pill tabs with their counts (the chosen one filled `--surface-3`; arrow keys move between them), then the tab's search as a 52 px `--surface-2` band ruled off below (focused, a 3 px `--focus` bar fades in down its left edge, over the rules above and below, and the icon turns `--text`, in place of the clipped ring) (`SearchInput` `strip`: an 18 px icon, 15 px text), which stays put while the rows scroll in their own box, with no edge fade. The records search's options hang under the band as a full-width `--surface-2` sheet of 36 px single-line rows (the name, its scientific name in italics, the count), the highlighted one `--surface-3`. It unrolls from under the band (a top-down reveal and a 0.5rem slide, `--dur`) and rolls back up as it closes. On Records, one line holding the date sort ("Newest first") takes the place of the column headings, and the rows match the species rows: rounded, with no rules between them (hover and an open record `--surface-2`, the open one joined to its details), a 32 px photo, the name over its scientific name in `--text-subtle`, the type tag in its usual colours (its name on hover) and a short date in `--text-subtle` ("24 Nov" this year, "Nov 2019" before; the full date on hover). The tabs row is 44 px, also ruled off below.
  - Species rows (`ResultsSpeciesRow.vue`) are 48 px: a 32 px photo, the common name over the italic scientific name, a 36 px `--ramp-4` bar and the count. A click opens a row in place (`--surface-2`, like an open record) on `ResultsSpeciesDetails.vue`, laid out and animated like an open record (`useRowTransition`: the row's photo grows into the details as its name slides into the photo's place): a square photo (`OpenRowPhoto.vue`, shared with records; it enlarges, licence badge bottom left) beside its trend here over the past year, its latest record here, its records here by month (`CellSparkline`, this month in accent) and, along the photo's bottom edge, Map, Records and an About icon as outlined 32 px buttons (`.row-action`, shared with records). A second click (or Enter) closes it. More species loads 20 at a time.
  - At the foot, on `--surface-2`, a `KeyHint.vue` keycap (↑↓) right-aligned: on either tab, the up and down arrows open the row before or after the focused one. Touch screens (`pointer: coarse`) hide it.
  - On phones (the bottom sheet) the panel makes room for the list. When the panel is under 40rem tall (a `results` size container on `HexPanel`), the stats fold to one 13 px line of Records, Species and Latest, without this year's change. The tabs split the width, each fill reaching the edges of its 48 px band. Focusing a search raises the sheet to full height, and it rides above the on-screen keyboard. The filter and sort menus (`IconMenu.vue`) open as a layer over the whole panel, with the menu's name and an accent Done button in a 56 px header, 48 px options, 16 px search text (so iOS doesn't zoom) and no key hints. Below 640 px the species rows drop their bar, and an open row stacks a 16:9 photo over its facts, with Map, Records and About in a row of 44 px buttons. `.row-action` fills on hover only where hover exists.
- **Phone bottom row** (below 768 px): a wide button named after the mode, which opens Explore's results, Near me's list or Analyse's panel, with the record count in Explore (everything the filters match) and Near me (within the radius); a Share icon button (the map's own share button hides below 768 px; the bar's is off, with the reason as its title, while there is nothing to share), and Filters as a square icon button with its count badge. Both are 44 px tall with `--radius` corners. The legend dock and the map's share, zoom and info buttons sit above the row, in the desktop's order: share on top (not on phones, where Share is in the bar), info at the bottom.
- **Near me panel** (`NearExplorer.vue`): titled "Near me", then "Within 2 km" (and the month, when only this month's records are shown), with Change area as a map-pin `QuietIconButton`. With an area it is Explore's results panel (`HexPanel` given the circle as its `area` and `$nearTab` as its tab store): the stats strip, Species and Records pills, and in the band the radius as a `ChoiceMenu` (`NearRadiusMenu.vue`: "2 km" with a chevron, opening "Within" rows of each step with its species, counted when the menu opens). With no area, or while changing it, a start view subtitled "Pick an area": the place search as the band (`NearPlaceSearch.vue`, its matches a Places section of dense `ListRow`s with their count), a Start here section (Use my location on an accent `IconTile`, "Read once, rounded to about 100 m"; once location is declined or unavailable, a plain row saying so in its place; Drop a pin, "Click" or "Tap anywhere on the map"), a Your location section saying what happens to it, and a foot: "See what's been recorded around a place". While the box holds text, the matches take over: under them only an Or section with Use my location, and the foot's keys (↑↓ Move, ↵ Go there, esc Close). The radius menu's foot ends with esc Close, as every `ChoiceMenu` does. An area with no records shows an `EmptyState` with Widen to the next radius and All months.
- **Map controls**: MapLibre's zoom buttons, the share button and folded credits (the info button) are restyled in `MapCanvas.vue` to match: 40 px squares (44 px below 768 px, as the Filters button beside them) in a `--border` hairline box with `--radius` corners and the shadow, the house stroke icons drawn in `--text` (info in `--text-muted`) through a CSS mask so both themes need no filter, and the `--focus` ring for keyboard focus only. Open credits never overlap the other floating pieces: from 768 px they wrap before the legend dock (and an open side panel) and sit above Analyse's floating player; below it the legend dock hides while they're open. Share and its hint are described under [Share card](#share-card).
- **Share card**: the map's share button, its dialog and the image it makes are described under [Share card](#share-card).
- **Left rail** (`FilterRail.vue`): icon buttons (3rem by 2.75rem) with no labels (What, When, Where, How, then Settings after a hairline, with Clear all filters between them while any filter is set), each named by a small `--surface-2` tip beside it on hover or keyboard focus (none while a flyout is open). An active group shows its count in an accent badge on the icon's corner; it is only a count, and a press on it opens the group as the icon does. The rail is centred on the window's height, on the map's left edge; there are no filter chips on the map. Each opens a flyout beside the rail, centred on it; one too tall to centre (up to all the height from the top of the map down to the legend dock) slides up just enough to keep clear of the dock. The flyouts, Settings included, are 23.75rem wide. The flyout is a window: a `WindowHeader` (the group's title, then "2 on" while its filters are set) that stays put while only its body scrolls, and a `PanelFoot` reading the records the mode shows ("3,921,652,173 records"; none on Settings). While its group has filters set, a Clear all in the house link style sits beside its close button and clears that group (`clearFilterGroup`). Below 768 px (the `rail` breakpoint, the same width as the sheets) the rail gives way to a Filters button that opens the filters sheet. Its tabs (`FilterSheetTabs.vue`) are `PanelTabs` pills, one per group with how many of its filters are on, then map settings as a `QuietIconButton` at the far end.
- **Filter controls** (`FilterGroup.vue`, the flyouts and the phone sheet): each flyout is a window whose header names what is set ("3 set"; When names its range and months, "Last 10 years · Apr to Jun"; Where names up to two places) with an outlined Clear, and whose foot holds the record count and the keys (↵ Add, ←→ Move handle, space Toggle, esc Close). What, When and How open on a band flush under the header: the species search (with "2 of 10" at its end), the date menu (`WhenMenu.vue`, a labelled dropdown with a calendar: rolling presets, Any time and Custom range) with Zoom out, and the publisher or recorder search (`HowSourcePicker.vue`: one band, its dropdown picking which it searches). Groups are headed by `ListSection` heads (12 px, `--text-muted` name, a `--text-subtle` detail at the right such as "Records" over a count column, "3 of 12" months, "filtered" over the histogram, or the picked Red List category's name). Picked species, publishers and recorders are a "Picked" section of dense `--accent-soft` rows, each with a rank or source `DotTag` and a remove button (`SelectedList.vue`, scrolling past three and a half rows; nothing shows while none is picked). Suggestions float under the band as a popover (`.picker-options` in `global.css`). Taxon groups and months are borderless `.filter-key` buttons (`global.css`: a `--surface-2` fill, `--radius-sm`; picked, `--accent-soft`), the groups three across, text only; the phone sheet shows eight and a "4 more" tile until one of the others is picked. Continents and all nine record types are checkbox rows, one per line, a ticked row on `--surface-2`, each with its records in compact form at the right (`useFacetCounts`: one GBIF facet request with `facetMultiselect`, so ticking one option leaves the others their counts); record types are listed most recorded first. "Only records with" heads the How switches (A photo, A sound, Citizen science only). The Red List is one scale of eight codes (`IucnScale.vue`), each with a bar of its colour along the foot that fills the cell once picked, the category's name in a tip on hover or keyboard focus. The year histogram has the years at its ends and middle under the slider. On or off filters are `ToggleSwitch.vue` rows. Location accuracy is a `SegmentedControl`. Settings (`FilterSheetSettings.vue`, in the rail's flyout and the phone sheet's Map settings tab) is grouped into sections under `ListSection` heads (Appearance, Reading, Search, Getting started), each setting a `FieldRow` with its control at the right: Theme, Text size and Render scale as `SegmentedControl`s (`TextSizeSetting.vue`, `RenderScaleSetting.vue`; the welcome card's reading options reuse them), Hexagon opacity as a slider with its percentage, Restart tour as an outlined button. Map colours are `.filter-key` options two across, the default and the colour-blind safe ramps first, four showing above a "4 more ramps" key. On or off settings are `ToggleSwitch` rows (`ReadingToggles.vue`), with no hairlines between any rows. The rail's foot says the version and "Saved as you go"; the phone sheet lists the version last.
- **Text links**: a plain `<a>` with no class gets the house link style (underlined in `--accent`, accent on hover) from `global.css`. Don't restyle links per page; give a link a class only when it isn't a text link (a button, chip or nav item).
- **Tree of Life sidebar** (`TreeNodeDetails.vue`, `TreeChildList.vue`): a window on a `--border-strong` hairline with the shadow, under a `WindowHeader` naming the open level, its two nearest ancestors after the hairline, and an up chevron (`QuietIconButton`) while there is a level above. Under it, the group's photo (stretched to the text's height, at least 6rem square) beside its name in the display face, sized down from 26 px to 18 px so its rank pill (a `--surface-2` chip) fits on the same line, then the scientific name, then only the chosen metric's count (medium weight, `--text`) and its share of its siblings ("8.8% of Birds"). Under a hairline, `TreeRankTrack.vue` lays Kingdom to Species along the full width, each name over a 3 px bar: the rank the list holds in accent (mixed with 15% `--text`, medium weight), the ranks above it as buttons back to that level (`--text` over a `--border-strong` bar, accent on hover), and the rest faded and `aria-disabled`. The count by rank ("42 orders", "3 of 42 orders") sits under it in 13 px `--text-subtle`, above the filter. Each row is the name, its count and a chevron when it opens, over a bar against the biggest row in its kingdom's colour (`lib/tree/colours.ts`, shared with the chart) with its share. The picked row takes the selected state's border and fill without the "Selected" label, as the chart already marks it. While a group's children load, the track moves to their rank and shimmering rows stand in for the list. Pointing at a row (or focusing it) and pointing at a slice light each other: the group and its sub-rings stay, the rest of the chart dims to 30%, and the row takes its hover fill. A picked slice keeps the others dimmed. A leader line in the slice's own colour names a slice in three cases: the pointer is on it (the sunburst has no hover tooltip; the icicle keeps one), its row is hovered in the list and the slice is too small for its own label, or it is a picked group at the end of the tree (a species, or a group with nothing below it). It bends just past the outermost ring drawn and stays inside the chart. The line runs from the slice's outer edge, ending in its name (`--text`) and its share ("1.7% of records", `--text-muted`); the sunburst keeps 24 px around itself for it.
- **Tree of Life on phones** (below 768 px, `TreePhoneSheet.vue`): the sidebar becomes a sheet along the foot of the page that never closes. Its lowest snap is a 104 px bar: the drag handle over the compact details (a 56 px photo, the name in the display face at 20 px on one line with its rank pill, and the count line) and a 44 px chevron that raises it to half height or lowers it again. Drag the handle or the bar, or tap the handle, to move it between the bar, half the page under the header and all of it (`useSheetSnap`, shared with `BottomSheet.vue`); raised, it shows the links (44 px tall on phones, View on map widest) and the sub-groups under the bar. The chart fills the room above the bar, shrinking to the half-height sheet's top while it is raised; opening a group from the full sheet drops it to half so the chart's new level shows. In a box taller than wide the leader line runs out from its slice and then up or down to a centred label above or below the sunburst, rather than beside it.
- **Header search** (`Omnibox.vue`): its results float in a panel of their own 8 px clear of the bar's focus ring (`--surface` on a `--border-strong` hairline, `--radius-lg`): full-width rows (36 px, the highlighted one's `--surface-2` running edge to edge), each the names, then the rank as a `DotTag` beside the record count at the right; under a hairline, "Search places for …" (or species) as a 44 px row; then a `PanelFoot` of key hints (Enter, ⌘ Enter for About, ⌘ ⇧ Enter to switch, the arrows at the right) from 640 px where there is hover. The highlighted taxon's preview (`TaxonPreview.vue`) is a second panel 8 px to the right, as tall as the results: a 4:3 photo, the names, the rank tag and records, and two buttons at its foot (Filter or Tree outlined, About in accent). From 1024 px it hangs past the bar's right end over the header's buttons; from 640 px it fits inside the bar's width; on phones it is a compact row in its own panel under the results.
- **Search boxes** use `SearchInput.vue`: the leading icon, a spinner while results load, and its own clear button (iOS Safari draws none). Don't hand-roll a `type="search"` input.
- **Long scrolling lists** get edge fades: the `.fade-list` class plus `useScrollFade`. In markup that never hydrates (the pre-rendered species page), add `.fade-scroll` instead of the composable; it drives the same fades from CSS.
- **Overscroll**: anything that scrolls inside a floating surface (panels, sheets, flyouts, menus, popovers, dialogs, the tour card, horizontal strips) gets `overscroll-contain` (`overscroll-behavior: contain` in CSS), so reaching its end never scrolls the panel or page behind it, rubber-bands it, or swipes the browser back. Scrollers in the flow of a content page (the species page, the tree, charts) are left to chain to the page, so a swipe at their end carries on scrolling it. The map page itself sets `overscroll-behavior: none` (no pull to refresh, `AppShell.astro`); other pages keep pull to refresh.
- **Names still loading**: a result whose iNaturalist name is on its way holds the name's place with `NameSkeleton.vue`, so a name never shows and then changes. Its scientific name shows throughout.
- **Toggles** (`SegmentedControl`; the phone sheet's basemap switch uses it too): a `--surface-2` control; the chosen option lifts to `--surface-3` with a `--border-strong` inset hairline and `--text` (no accent fill: accent is kept for selection in lists, focus and the primary action). The highlight sits behind the option's text, inside the control, and slides to the next option picked (`--dur`, `--ease`), so it moves with the control and never covers a label.
- **Selected state**: an accent border with an `--accent-soft` fill and a small "Selected" label in accent. Don't add checkmark icons. A label sitting on that fill mixes in 15% of `--text` (`color-mix(in srgb, var(--accent) 85%, var(--text))`), as plain Rust on the tint is only 4.3:1 on paper.
- **Visually hidden radios or checkboxes** inside a label: give the label `position: relative`, so focusing the input doesn't scroll the page.
- **Icons**: 24×24 stroke icons, `stroke-width` 1.7, `currentColor`, round caps and joins. Mark them `aria-hidden`; the control carries the label.

## Analyse

### Picking a species

With no species, the panel is a flush window.

1. **The view**: Migration and Spread as `PanelTabs` pills (`AnalyseViewChoice.vue`), with a `--text-subtle` note on the one picked at the row's right ("Month by month, through a year").
2. **The species**: a search band (`SearchInput` `strip`), then the examples under a `ListSection` head ("Good migrants to start with", or "Good spreaders to start with"; "Examples" with "3 of 20" while you type), with "More species in GBIF" below them once you type, and a `PanelFoot` ("Or search for any species in GBIF", with the tags' sources in an `InfoTip`).
   - Until you type, the examples are only migrants for Migration and only introduced and invasive species for Spread; a search covers them all.
   - The list scrolls inside the panel (most of the screen in the phone sheet).
   - Each row is a `ListRow`: a 32 px photo (`SpeciesThumb.vue`), its names, its tags as `DotTag`s (hidden on phones) and a chevron, the whole row one button that opens the species in the chosen view. The tags are Migrates in `--ramp-4` (from EOL's trait data) and Introduced and Invasive in the range colours (from the baked GRIIS table).

### Species card and settings

- With a species, the panel shows the species card (its photo opens the lightbox, as a picker row's does) with Change, then Settings, then Migration and Spread as `PanelTabs` pills.
- **Settings** (`AnalyseSettings.vue`, for both views, in the house `SettingsCard.vue`): a closed 40 px row (44 px on touch screens), the sliders icon, Settings, then Change and the chevron. It opens to one card of hairline-divided rows, each a label on the left of its control, with an `InfoTip` where it needs explaining.
- **Years** comes first: the range in words over the species' mapped records each year as bars from 1900 (accent inside the range, `--border-strong` outside, on a square-root scale with a hover tip, as the When filter), with a two-handle slider along their foot. A handle dragged past the other swaps with it. A press or drag on the chart moves the nearer handle, as the When filter does; the bars and track follow a drag as it goes, and the range is stored when it ends.
- **Heat map strategy** (both views): a select of Number of records, Share of bird records, Per million of all records and Share of barn swallow records, naming the species as its card does. It is faded, not hidden, on Spread's first-records map, so the card doesn't jump.
- **Fewest records** (both views): a number box, 2 by default. Hexagons with fewer records aren't drawn, and Spread's first-records cells count from the year they reach it.
- **Hex strategy** (First records | Heat map) and **Count** (Cumulative | Year by year): Spread only.
- **Playback speed** (both views): Slow | Normal | Fast, with an `InfoTip`.
- Each two-way choice is a `SegmentedControl`. The bars follow the same settings, so they have no setting of their own.

### Migration

- The month in the serif display face with its record count, 12 month bars in `--ramp-4` with the picked one in accent (each a button), then a 44 px accent Play and 40 px back and on buttons.
- With the group share measure, the map is coloured by share of the group's records on the same ramp, its legend reading "Share of bird records" with fixed share bins (0% to 30%). Per million and the species' own share keep the record bins, scaled to an average month, the legend reading "Records per cell, in an average month".

### Spread

Spread is the same frame by year, its bars matching the map's settings.

- **By first record**: each bar stacks the cells first recorded that year (`--spread-new`) on those recorded before (`--ramp-2`), and the map's spread cells use the same two colours. They are keyed in the legend dock, in place of the density legend, as "Cells in" the year over a bar split to scale between the two, the new count and the total beside their colours, each with a ~, as they are estimates from GBIF's tiles (the panel's line reads "About 12 new cells"). With no cell in view the legend greys the bar and says how far the nearest is, with Fly to nearest, as the density legend does.
- **As a heat map**: the map shades records per cell on the ramp, with the density legend following the measure. With no cell in view the legend greys and offers Fly to nearest too, and when Fewest records leaves none anywhere it says "No hexagons shown" and to lower it. The bars are the year's records (or share, or rate) in `--ramp-4`, keyed by the density legend alone.

### Charts and countries

- Both views' charts sit in the same 7rem slot (`h-28`), so switching views moves nothing below them. The chart itself is the year control (click or drag along it; no separate slider).
- Each view's explanation sits in an `InfoTip` (a small info button beside the month or year that shows it on hover, focus or tap) rather than as text above the chart.
- Under both views' play controls, the countries are a table (`AnalyseCountries.vue`, one table the two views share, so it stays as it is when they switch, over every year whatever the range).
  - It fills the panel's remaining height down to a 15rem minimum, so open Settings scroll the panel rather than squash it, and scrolls under a sticky header with a Load all button at the bottom.
  - It sorts by country, first record and records (house sort headers, as in the species tables).
  - Each country name is a button to its records on the map, turning accent on hover, with "Pick a country to see its records on the map." under the table, outside its scroll, so touch screens, which have no hover, are told too. Records with no known country (GBIF's `ZZ`) are plain text.

### Floating player

- With the panel closed, a floating player (`AnalyseFloatingPlayer.vue`, one shadowed `--radius-lg` surface) holds back and on as quiet icon buttons either side of the 44 px accent Play, a hairline, and the month or year in the display face over its value in `--text-muted`.
- From 1100 px it adds the view's bars as a 32 px strip (`AnalyseMigrationBars.vue`, `AnalyseSpreadBars.vue`, the panel's charts at a smaller height, which pick a step the same way).
- From 768 px it sits bottom centre, its chart narrowing to keep clear of the legend dock. Below 768 px the dial tray takes its place (below).
- Below 768 px, with the panel closed, the timeline is a tray on top of the bottom row (`AnalyseDialTray.vue`, `--dial-tray-height`: a `--border` hairline over a `--surface` strip, 0.5rem above and below a 44 px row), so the legend dock and the map's buttons stand on the tray. It holds the 44 px accent Play, then a dial: one 2 px line a step (Migration's months, looping round, or Spread's years) in `--ramp-4`, as long as the step's value, over its label in `--text-subtle`, 56 px apart, fading out at both ends. The steps slide under a fixed accent caret; the step under it has an accent line and label. Nothing is drawn between steps, so the dial never suggests data between months. At the right, the step's value in the display face over its unit in `--text-muted` ("242.2K" over "records", `migrationReadout`/`spreadReadout`). A tap on a line picks its step; the dial can be dragged (it follows the finger, picking steps as they pass the caret, and pauses playback) or flicked, coasting to a stop on a step (`useDialSpin.ts`). It sits below the sheets, which cover it.
- It shares the panel's playback, so playing carries on as the panel opens or closes.

### Cell tip

- Hovering a cell in Analyse shows its records (medium weight), then the change since the step before as a ticker chip (`RecordChange.vue`): a `--surface-2` chip, a solid triangle up or down in `--text-muted` and the number, then "vs Apr", or the year before in Spread, in `--text-subtle`. Direction is never colour alone. The chip shimmers in place while the change loads, and its words are read out and shown on hover. Under them sit the mouse icon and "More info" in `--text-subtle`.
- In Spread the tip first shows the tiles' estimate with a ~ (the chip shimmering), then the cell's live count once the pointer rests on it.
- A click (a tap on phones) pins it as a 15rem `--radius-lg` panel (`AnalyseCellTip.vue`):
  - the cell's country with a close button, then the records and change;
  - a `CellSparkline.vue` of the cell's records by month (Migration) or year (Spread, counted live over the cell) in `--ramp-4`, with the step on the map in accent and the peak written under it. Hovering a bar dims the rest and writes its count there instead; clicking one moves the whole map to that step;
  - "Top sources" (GBIF datasets, the default) or "Top recorders", switched by the word itself: a native select laid invisibly over it, one step stronger than the label with a small chevron, kept as you pin other cells;
  - a View in Explore button (`LegendAction`) that opens Explore on the species, the step's years (and month) and that cell.
- The pinned tip opens below the cell in the map's top half and keeps clear of the sides. It closes on a click off it (which pins nothing new), a zoom or Escape. A new step (a click on its chart, the panel's controls or playing) keeps it open, its count shimmering until the step's arrives and its details following.

## Share card

### The share button and its hint

- Share sits above the map's zoom buttons, filled in `--accent` with its icon in `--accent-contrast` (the map's one call to action, as Play and Share are). It is disabled in Near me until an area is picked and in Analyse until a species is, with a tip to its left saying so on hover, focus or tap (`aria-disabled`, so the keyboard reaches it).
- After twenty seconds of a view that can be shared (counted from when any tour closes), the same tip says what the button makes, unasked: "Generate a GIF" in Analyse with a species, "Generate an image" in Explore and in Near me with an area. It has a small close button at its right and stays until it is closed or the share card first opens; either is remembered per kind in `localStorage` (`gif-hint-closed`, `image-hint-closed`), so it never shows again in that browser.
- The tip points at the button with a small notch in its own fill and border. The hint is 12.5rem wide: a sample in the page's theme, swapped if the theme changes, under a slim 28 px row of the info icon in `--text-muted`, the words and, at the top right, the close button (the side panel's: a `--radius` square that fills on hover, here in `--surface-3` as the tip is `--surface-2`).
- The samples are in `public/images`, all made with the share card in its Square shape: for Analyse `gif-preview-light.gif` and `gif-preview-dark.gif`, a barn swallow's Migration, with their first frames as `-still.jpg` for viewers who reduce motion; for Explore and Near me `image-preview-explore-*.jpg`, the barn swallow worldwide, and `image-preview-near-*.jpg`, 50 km of London with its top species.
- Below 768 px the card stands above the share button instead, flush with the button column and pointing down at it, so it clears the legend dock. From 768 px the stack slides left of an open side panel, so it stays in reach.

### The dialog

- `ShareCard.vue` is opened by the share button, which shares the view (or, in Explore and Near me, the record open in the list, if there is one), or by the share icon between an expanded record's About and GBIF buttons (in Explore and Near me), which shares that record.
- It is a modal `<dialog>` in the middle of the page (up to 40rem wide, phones included) over a backdrop of black at 55%, a `--radius-lg` window on a `--border-strong` hairline with the shadow: a `WindowHeader` ("Share this view", then the file type and size in pixels), a body that scrolls, and a `--surface-2` foot of outlined buttons (`.row-action`): Copy link, Download, then Share filled in accent at the right (Download takes the accent where there is no Share). Escape, the close button or a click on the backdrop closes it, and focus goes back to the button that opened it.

### The preview

- The preview (`SharePreview.vue`) is the image as it will be: a flat map to drag and zoom (by mouse, touch or keyboard) under the image's own caption, in the chosen shape, kept within 55% of the window's height.
- The image is made from that framing half a second after it rests. Until then, and while it is made, Download and Share are disabled with a spinner in place of their icons (screen readers hear its progress; a GIF's frames have an accent bar along the bottom edge of the preview). A failure says so, with Try again.
- The page's selected or pinned hexagon is drawn only in Explore, and not with a record open, where the record (its dot and accuracy circle) is drawn alone.
- **Held framing.** The line under the preview reads "Drag and zoom the map to frame the image." Some views hold the map on what they show: it pans and zooms as ever, but a move that would take the held thing out of the space clear of the caption stops at its edge.
  - With a record open, the map starts with the record in the middle of that space and keeps it there (less a 24 px margin). The line reads "Drag and zoom the map to frame the image. The record stays in view. Drag the photo to frame it." (the last sentence only with a photo).
  - In Near me, unless a record is shared, the radius is fitted in the middle of the space the header, the legend and the foot leave (the legend is ignored where that would leave too little), and moves keep the area's middle in that space. The line reads "Drag and zoom the map to frame the image. Your area stays in view."
  - A picked hexagon is held the same way (see Top 5 species).
- **GIFs.** The preview plays the months or years, at the card's Speed and looping from the first (paused at first with reduced motion), with the Analyse panel's play, back and on buttons (`AnalysePlaybackControls.vue`) beside the line under it. They are disabled, and the preview still, until the GIF is made.
- **The title** is edited in place: a field lies over the drawn title, see-through (a text cursor, and a `--text-muted` border on hover) until focused, then a `--surface` field in the title's own face across the preview (the drawn card's height, or 1.5rem where that is taller, as on a phone; text at least 16 px). Enter or Escape ends the edit, and cleared, it goes back to the map's own title.

### Settings and actions

- The shape is a `SegmentedControl` on a row of its own, always showing: Landscape 1200×675, Square 1080, Portrait 1080×1350, remembered.
- Then Settings (`SettingsCard.vue`, as in the Analyse panel, closed at first). Every setting is remembered in `localStorage` once picked (`share-*`).
  - **Resolution**: Standard, or High, twice those sizes, with a GIF's longer side 800 px or 1200 px, or Custom, any width and height from 320 to 4000 px, still or GIF (remembered as `share-custom-size`). The size in pixels is written in `--text-muted` to the left of the toggle; at Custom it is two number boxes, width × height, then a link button (`aria-pressed`, the link icon in accent while linked, struck through in `--text-muted` when not; remembered as `share-custom-ratio`). Linked, typing either side sets the other to keep their ratio. Custom starts from the size picked before it, and a shape picked at Custom sets the height to its proportions. The preview and the image take the custom proportions, with the landscape layout when wider than tall and the square and portrait layout otherwise.
  - **File format** (stills): PNG, JPG, WebP, AVIF, only those the browser can write, so AVIF often isn't offered. The row is left out where PNG is all there is. The Download button names the format.
  - **Basemap**: Default or Satellite, starting with the page's until one is picked; the page's own never changes.
  - **Place names**: a checkbox, on until it is turned off, which shows or hides the basemap's labels in the preview and the image (`withPlaceNames` in `src/lib/map/sharePreview.ts`); the credits stay as they are.
  - **Theme**: Light or Dark, likewise.
  - **UI scale**: Small 80%, Medium, Large 120%. It sizes everything that floats over the map, not the map's own labels, nor, at Large in landscape, the species rows, which have no room to grow. At Small the landscape side panel keeps its Medium width.
  - **Speed** (GIFs): Slow, Normal, Fast, starting as the Analyse panel's Playback setting until one is picked, but never changing it. A change makes the GIF again.
  - **Top 5 species** (stills), below.
- In Near me, a small `--text-subtle` note beside the info icon: "The image and link both show this location."
- **Share**, where the device can share files, filled in accent, sends the image with, as the post's text, the title with "mapped on Taxonomap" and, on a new line, a link to the view, Near me's place included.
- **Download** beside it names the file type (in accent itself where there is no Share). On iPhone and iPad it is Save to Photos, which opens the share sheet, as only its Save Image puts a web page's image in Photos; a download would land in Files.
- **Copy link to this view** reads "Link copied" for two seconds once clicked.

### The image

- The image is in the theme picked in Settings, which starts as the page's (`data-theme` on the preview gives it that theme's tokens).
- The map is drawn flat (the page's globe never changes), repeating sideways, sized for a phone's feed, where an image is about 390 px wide. It is drawn 540 CSS px wide and scaled up to the image, so its labels read there too.
- The hexagons keep one size at every latitude, as the map is flat, and change only as it zooms, a grid level finer than the page's would be at that zoom, as the map is small. The image's are the preview's.
- The map fills the image. Over it, the bands are cards in `--bg` at 95% (slightly see-through, as the legend dock is; what they hold, the photo included, stays solid), set 1.4 units off the image's edges with small rounded corners all round and a `--border` hairline: a **header** along the top, and a **foot** along the bottom (down the right side in landscape) when the view adds one. The header card shrinks to fit its words (except in Analyse, whose photo or bars fill its right end). In landscape the side column runs the image's full height. The legend and the credits sit on the map itself, between them.
- **Header**: the fern mark alone at the left (never the wordmark), then the title in the serif over the details in `--text-muted`, if any.
  - A long title shrinks to fit, down to 60% of its size, and is then cut short with an ellipsis. Species and record names and the legend's title shrink the same way, down to 80%, and credits, record counts and a record's details down to 70%.
  - With a hexagon picked for the top species the title adds "in this hex", following the pick unless the viewer has typed their own.
  - In Near me the title names the country most of the area's records are in, "Records in Egypt" ("Records nearby" where there is none), over the records, then the radius, as "2,880 records · 50 km radius".
  - A scientific name is in italic. With a record open and its details left out, the title is its species' name then "record", as "Little egret record", which also names the file.
  - The one species the What filter picks shows its photo between the mark and the title (a record's stands in the foot).
  - With a record shown, and in Analyse, the header names the record or the species, with no title to edit.
  - **GIF frames** write their month or year in the serif (beside the bars: in the foot, or the header in landscape), with the frame's value under it in `--text-muted` in the words of the heat map measure ("2.6% of bird records", "about 340 cells").
- **Legend**, on the map at its bottom left, its words outlined in `--bg`: the density ramp, labelled under every other colour as the map's legend is. On Spread's first records it is instead the legend dock's "Cells in" the frame's year over a bar split to scale between new and the rest, the counts at its ends, greyed with "No cells in view" when there are none.
- **Credits**, on the map at its bottom right in `--text-subtle`, outlined in `--bg` as the legend is: GBIF.org and the basemap's, with the lone species' photographer and licence before them where there is room beside the legend; they shrink to fit, then are cut short with an ellipsis.

### Record

- Opened from a record's own share icon, or by the map's share button while a record is open, the image shows that record (its checkbox reads "Record details"; a record's own share card always starts with it on).
- The header names it, the scientific name in italic under a common one. The foot holds its photo, then up to six details as rows (date, type, recorders, accuracy for observations, publisher, source), each its label in `--text-subtle` at the left and its value at the right over a hairline. The details stand stacked in one column: along the bottom beside the photo, a square as tall as the stack at the foot's left (at least 12 units, so it shows with few details); down the side under it, spanning the column at 4:3. Its photographer and licence are inset on a dark shade in its corner, as on Analyse's photo, rather than among the map's credits. While the record loads, the header holds the mark alone and the foot shows still skeleton blocks in `--border` in the same layout: the photo's place and a label and value bar for each of six rows. Hairlines run between the rows, none under the last, and the foot's content is padded alike on every side of its card.
- In the preview a drag on the photo, or the arrow keys once it is focused, moves the photo in its box to frame it, under a `grab` cursor with a `--text-muted` hairline on hover; the image keeps that crop.
- No hexagon can be picked with a record shown.

### Analyse

- The header names the species, the scientific name and years under it. The species' lead photo (4:3, its photographer and licence inset on a dark shade in its corner) fills the header card's right end, top to bottom, in square and portrait; in landscape it floats on the map under the title, inset from its top and left.
- In square and portrait a short foot (a little taller in portrait) holds the timeline's bars, with the frame's month or year at their right in a fixed space, so the bars hold still from frame to frame. Landscape has no foot: the bars sit at the header's right, after the month.
- The bars count only the records (or cells) in the part of the map the image shows, drawn as on the panel's chart (`--ramp-4`, or Spread's first records as `--ramp-2` under `--spread-new`), the frame's step in accent, with no words under them.
- While they are counted for a new framing, still skeleton bars in `--border` hold their place. With nothing in view, "No records in view" (or, on Spread's first records, "No cells in view") in `--text-subtle` takes the chart's place, and Spread's legend keeps its title over a `--border` bar.

### Top 5 species

- A "Top 5 species" checkbox in Settings (on until it is turned off, as it is then remembered, and left out for GIFs) fills the foot (`speciesPanel.ts`) with the area's most-recorded species, in order: each its photo, name, records and photo credit. A long credit shrinks first, then the photographer's name is cut short, never the licence; with no photo a species shows its name's initials.
- In square and portrait the five stand side by side, each photo over its lines, the photographer over the licence. Down the right side in landscape they are listed one under another, the photo beside the lines, with hairlines between.
- While they load, after each move or new shape too, the foot shows still skeleton blocks in `--border`.
- **Picking a hexagon.** While it is on, except in Near me, the hexagon under the pointer is outlined as on the map (in the preview only), and a click on a hexagon in the preview (or Enter, for the one in the middle of the map) shows that hexagon's species instead, outlined in accent in the preview and the image. In Explore, the hexagon open on the page starts picked.
  - The map then moves to centre the hexagon in the space clear of the foot, its cells the size of that hexagon in the preview and the image (zooming to suit when it was picked on the page), and moves as a record's does, keeping the hexagon in view, until it is let go.
  - It doesn't zoom on a double-click, which would pick the hexagon again, and Enter lets it go rather than picking the one in the middle.
  - The line under the preview says "Drag and zoom the map to frame the image. The selected hexagon stays in view." It adds "Select a hexagon to show its species." until one is picked, and then holds "Unselect hex", a button in the house link style (44 px tall); clicking the hexagon again does the same.
- **One species.** When the What filter picks one species (at species rank or below), its photo goes in the header and there is no foot, so the map takes the room.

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
