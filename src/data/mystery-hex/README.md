# Mystery Hex's puzzles

`puzzles.json` holds the daily game's puzzles, one a day in the order written: a hexagon of Explore's grid (level 4, about 90 km across) and five animals recorded in it. The app loads it as the game opens (`src/lib/mystery-hex/puzzles.ts`) and starts again from the top after the last one.

Each clue has the animal's GBIF species key, its name, its records in the hexagon (`records`) and the part of its records worldwide that are there (`share`, 0 to 1). Clues run from the smallest share to the largest, so the first could be almost anywhere and the last points hardest at the place.

## Where it came from

- **Places**: chosen by hand in `scripts/mystery-hex-places.ts`, to be well known, spread over the world and rich in records.
- **Records**: GBIF, counted on 2026-12-24. Observations and preserved specimens since 1990 with coordinates, of birds, mammals, reptiles, amphibians, and butterflies and moths. An animal needs 25 records in the hexagon.
- **Names**: the app's own name index, else GBIF's English names.
- **Clues**: picked from each place's candidates and checked by eye. Left out: names that say where the place is, pets and farm animals, and names that are plainly wrong (GBIF files the mouflon round Chamonix as argali).

A share says as much about where people record as about where an animal lives.

## Adding or changing puzzles

1. Add the place to `scripts/mystery-hex-places.ts`.
2. `pnpm tsx scripts/mystery-hex.ts candidates.json` lists the candidates at every place (add a start and end index for only some). It calls GBIF and the live app's name index.
3. Write five of a place's candidates on its line.
4. `pnpm tsx scripts/mystery-hex-build.ts candidates.json` writes `puzzles.json`. It needs the candidates of every place.

A change to the number of places changes the order, and so the puzzle of the day. Once the game is live, add new puzzles to the end of `puzzles.json` instead.
