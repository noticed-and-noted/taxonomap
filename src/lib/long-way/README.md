# The Long Way

A migration survival game at `/play/long-way/`. The rules are plain functions in this folder: a run is one `Game`
object, and each choice (`travel`, `spendStop`, `decide` in `game.ts`) returns the next one. Chance comes from the run's
seed and turn, never from `Math.random()`, so two people with the same link get the same weather and odds.

## The data

`public/data/long-way/` holds what the game plays on, baked ahead of time so the page asks GBIF for nothing:

- `world.json`: for each of 5,762 hexagons (12 are pentagons), land or sea, its name, monthly wind, temperature and sea
  ice, and how many records GBIF has there.
- One file per journey: which species of its cast were recorded in each hexagon, in which months.

To bake it again:

```sh
pnpm long-way                 # every journey, from GBIF's map tiles and iNaturalist's photos
pnpm long-way tern swallow    # or only some

# The board, which only changes if the grid does:
python scripts/long-way/climate.py .cache/long-way/climate.json   # needs numpy and numcodecs
pnpm long-way world .cache/long-way/climate.json land-50m.json land-110m.json   # from the npm package world-atlas
```

Answers are kept in `.cache/long-way`; delete it to ask again. After changing a cost, an odd or a cast, run
`pnpm exec tsx scripts/long-way/simulate.ts` to see how often a hasty and a careful player arrive.

## What is real

Where and when each species was recorded, and the monthly climate. Who eats whom is a hand-made list
(`scripts/long-way/cast.ts`) from general natural history, not from a source, and the energy, odds and events are
invented. The page says so under "What is real, and what isn’t".

## Adding a journey

1. Add its animal, route and costs to `journeys.ts`, its silhouette to `shapes.ts` and its events to `happenings.ts`.
2. Add its cast to `scripts/long-way/cast.ts` and bake it.
3. Simulate it until both players arrive about as often as you want.

## Sources and licences

- Species records: GBIF.org.
- Climate: ERA5, 1990 to 2017 (Copernicus Climate Change Service), through WeatherBench 2.
- Land and coastlines: Natural Earth (public domain), through `world-atlas`.
- Photos: iNaturalist, openly licensed ones only, credited on the page.
