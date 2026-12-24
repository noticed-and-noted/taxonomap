# Rewild

A game at `/play/rewild/`: one dead valley in a real place, 50 years, and the species recorded nearby to bring back in
the right order. The rules are plain functions in this folder. A run is one `Game` object, and `play` in `game.ts` turns
it and one move into the next. A move is one character, and chance comes from the run's seed and year, never from
`Math.random()`, so a valley can be saved, shared and checked as its seed and its moves.

## The data

`public/data/rewild/` holds one file per valley, baked ahead of time so that playing asks no other service for data:
each species with its photo, its GBIF records near the valley, what it eats and helps, and its silhouette.

```sh
pnpm rewild              # every valley
pnpm rewild lamar glen   # or only some
```

Answers are kept in `.cache/rewild`; delete it to ask again. The bake stops at a species GBIF has no record of nearby.

## The food web

Who eats whom is a list written by hand (`scripts/rewild/cast.ts`), and each link is then looked up in Global Biotic
Interactions. `backing` in the baked files keeps the answer: `species` when somebody recorded that very pair, `relative`
when only close relatives of theirs were recorded, and `none` when it rests on general natural history alone. The bake
prints how many there are of each, and the page says so under its notes.

## What is real

The places and their stories (each links its source), which species are recorded nearby, and the backed links of the food
web. Prices, speeds, appetites, needs and events are invented, and so are the 50 years.

## Changing it

- After changing a rule or a cast, raise `RULES_VERSION` in `link.ts`: older links would grow a different valley.
- Then run `pnpm exec tsx scripts/rewild/simulate.ts` to see how a careless, a patient and a careful player do.
- To add a valley, give it a place in `types.ts` and `valleys.ts` and a cast of at most 26 (one letter each) in
  `scripts/rewild/cast.ts`, bake it, and simulate it until patience clearly beats luck.

## Sources and licences

- Species records: GBIF.org.
- Feeding links: Global Biotic Interactions.
- Silhouettes: PhyloPic, only those in the public domain or under CC BY, credited on the page.
- Photos: iNaturalist, openly licensed ones only, credited on the page.
