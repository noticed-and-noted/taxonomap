# Patient Zero

A strategy game at `/play/patient-zero/`: you are the invasive species. The rules are plain functions in this folder: a
game is one `Game` object, and each choice (`playTurn` and `decide` in `game.ts`, `evolve` in `traits.ts`, `perform` in
`acts.ts`) returns the next one. Chance comes from the game's seed and turn, never from `Math.random()`, so two people
with the same link get the same ships and luck. The globe's grid and its drawing maths come from `src/lib/long-way`.

A game runs from 1900 to 2026 in 42 turns of three years. It is won by holding 70% of the cells the species could live
in from the start (`WIN_SHARE`).

## The data

`public/data/patient-zero/world.json` holds what the game plays on, baked ahead of time so the page asks GBIF for
nothing: the land cells with their climate, country and name, the coast, and the turn by which each species had been
recorded in each cell (three records or more, so a stray or a mistake doesn't count).

To bake it again, with The Long Way's `world.json` for the land, temperature and names:

```sh
npm --prefix .cache/patient-zero install numcodecs
node scripts/patient-zero/rain.mjs .cache/patient-zero/rain.json
pnpm patient-zero <long-way-world.json> .cache/patient-zero/rain.json
```

GBIF's answers are kept in `.cache/patient-zero`; delete it to ask again. After changing a strength, a cost or an odd,
run `pnpm exec tsx scripts/patient-zero/simulate.ts` to see how often an idle and an eager player win. An idle player
should never win.

Bump `VERSION` in `link.ts` and `GAME_VERSION` in `src/stores/patient-zero.ts` when the cells or a game's shape change:
links and saved games store cells by number.

## What is real

The ports, the climate, where and by when each species was recorded, and the countries GRIIS lists. The strengths, odds,
events and what countries do are invented, and most of these species had already left home by 1900. The page says so
under "What is real, and what isn’t".

## Adding a species

1. Add it to `invaders.ts`, with two or three start ports in or by its native range, and to `InvaderId` in `types.ts`.
2. Bake the world again, and give it an event of its own in `events.ts`.
3. Simulate it until it is neither hopeless nor a walkover.

## Sources and licences

- Species records: GBIF.org.
- Introduced and invasive countries: GRIIS Country Compendium (Pagad et al. 2022), CC BY 4.0, from `src/data/griis`.
- Climate: ERA5, 1990 to 2017 (Copernicus Climate Change Service), through WeatherBench 2.
- Land, coastlines and countries: Natural Earth (public domain), and GBIF's geocoder.
