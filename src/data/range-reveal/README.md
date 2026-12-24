# Range Reveal puzzles

The species of the daily game at `/play/range-reveal`, one a day in the file's order. After the last, the list starts again.

| File           | Holds                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------- |
| `answers.csv`  | The list to edit: each species' scientific name, and the common name the game shows                   |
| `puzzles.json` | The list with each species' groups, record count, busiest month and top countries. Don't edit by hand |

## Changing the list

1. Edit `answers.csv`. Add new species at the end: moving or removing one shifts every later day, and changes puzzles people have already played.
2. Run `pnpm range-reveal`, which asks GBIF about each species and rewrites `puzzles.json`. It stops if a name has no match, is listed twice or has under 400 mapped records.

Puzzle 1's day is `FIRST_DAY` in `src/lib/range-reveal/puzzles.ts`.

## How the species were chosen

By hand on 2026-12-24, as species a non-specialist may know, with about equal numbers from Africa, Asia, Europe, North America, South America and Oceania, and some seen across the world, so the map isn't usually American. Neighbouring days come from different regions. Species whose maps would mislead were left out, such as the giant panda (70 mapped records) and the monkey puzzle (more recorded in Britain than in Chile). Common names follow the app's search index where it has the species.

Counts are records with coordinates and no location problems, as the map shows, looked up on 2026-12-24.
