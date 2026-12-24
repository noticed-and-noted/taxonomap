# Four of a Kind boards

`boards.json` holds the daily boards of Four of a Kind (`/play/four-of-a-kind/`), in the order the days take them. Board 1 is the board for `FIRST_DAY` in `src/lib/play/four-of-a-kind.ts`; after the last one they start again. The app reads the file as it is: nothing is fetched or baked.

A board is four groups. A group has:

| Field      | Holds                                                                                                       |
| ---------- | ----------------------------------------------------------------------------------------------------------- |
| `title`    | What its four species share, shown once it is found                                                         |
| `note`     | Optional: the link spelled out, where the title leaves room for doubt                                       |
| `tiles`    | Four species: GBIF's `key`, the `label` on the tile, and the full `name` where the label is only part of it |
| `alsoFits` | Labels from the board's other groups that fit this title too (its red herrings)                             |

## Writing a board

1. Write four groups, and find each species' accepted key with `https://api.gbif.org/v1/species/match?name=…`.
2. For every title, go through the other 12 labels and list in `alsoFits` each one a player could fairly argue for. This is the step that needs a person: the checker only knows what is listed.
3. Run `pnpm test four-of-a-kind`. It fails unless each board has 16 different labels and exactly one way to sort them, counting `alsoFits`.
4. Try it at `/play/four-of-a-kind/?board=22` (any board's number), which touches neither the day's game nor the streak.

Add new boards at the end, as changing the order changes what each day gets.

## How the first 21 were checked

On 24 December 2026, against GBIF: every key is an accepted species; families, orders and Red List categories are GBIF's; "Nearly all records are in…" means at least 90% of the species' records with coordinates, with every other species on that board at 30% or less; "Invasive in…" follows `src/data/griis/griis.json`. Wordplay and nicknames were written and checked by hand.
