# Year Zero’s species

The daily game at `/play/year-zero/` shows a species spreading across the map with the dates hidden, and the player guesses the year it stopped on. `puzzles.ts` lists the species. `pnpm year-zero` prepares the year each hexagon was first recorded (at least two records, as Analyse’s Spread counts) from GBIF’s density tiles, into `public/data/year-zero`, so a round asks GBIF for nothing. Prepared on 2026-12-24.

## Is the spread real?

Records grow because more people log them, so a map can fill in while a species stays put. The script checks each one: at the points where a quarter, half and three quarters of its hexagons had been reached, it takes the hexagons still to come and counts how many already had 50 or more records of the species’ class. A high share means people were already looking there and it hadn’t arrived. As a check on the check, the blue tit, a resident all along, scores 47% in Britain.

Species that scored under 75% were left out: the starling in North America (70%), the collared dove in Europe (68%), the zebra mussel (64%), the buzzard in Britain (63%), the crested pigeon (56%), the wasp spider (50%), the masked lapwing in New Zealand (49%), the Jorō spider (45%), the cane toad and the brown anole (43%), the Cuban tree frog (38%) and the grey squirrel in Britain (37%). Many of those did spread, but the records don’t show when.

“At first stop” and “at last stop” are the hexagons reached by the first and last year the film can stop on.

| Species                    | Place                                 | First year | At first stop | At last stop | By 2025 | Already well recorded                                   |
| -------------------------- | ------------------------------------- | ---------- | ------------- | ------------ | ------- | ------------------------------------------------------- |
| Asian Hornet               | in western Europe                     | 2005       | 144           | 719          | 1071    | 100%                                                    |
| Harlequin Ladybird         | in Britain and Ireland                | 2004       | 58            | 227          | 350     | 99%                                                     |
| Eurasian Collared Dove     | in the United States                  | 1982       | 63            | 1293         | 1530    | 98%                                                     |
| House Finch                | in eastern North America              | 1941       | 27            | 894          | 998     | 99%                                                     |
| Cattle Egret               | in the United States                  | 1952       | 30            | 799          | 1260    | 96%                                                     |
| Box Tree Moth              | in Europe                             | 2007       | 23            | 647          | 828     | 100%                                                    |
| Spotted Lanternfly         | in the eastern United States          | 2014       | 14            | 210          | 273     | 100%                                                    |
| Little Egret               | in Britain and Ireland                | 1980       | 52            | 324          | 498     | 92%                                                     |
| Egyptian Goose             | in north-west Europe                  | 1971       | 64            | 1183         | 1506    | 97%                                                     |
| Rose-ringed Parakeet       | in Europe                             | 1972       | 24            | 338          | 475     | 100%                                                    |
| Brown Marmorated Stink Bug | in the United States                  | 2002       | 15            | 483          | 608     | 100%                                                    |
| Great Egret                | in western and central Europe         | 1970       | 83            | 729          | 840     | 97%                                                     |
| Red Kite                   | in Britain and Ireland                | 1985       | 36            | 356          | 432     | 97%                                                     |
| Tree Bumblebee             | in Britain and Ireland                | 2006       | 19            | 284          | 380     | 100%                                                    |
| Asian Tiger Mosquito       | in Europe                             | 1991       | 29            | 383          | 462     | 100%                                                    |
| Red Lionfish               | in the western Atlantic and Caribbean | 1990       | 12            | 173          | 217     | 97%, against all vertebrates, as GBIF gives it no class |
| Nine-banded Armadillo      | in the United States                  | 1913       | 18            | 97           | 119     | 75%                                                     |
| Emerald Ash Borer          | in North America                      | 2003       | 11            | 247          | 308     | 100%                                                    |
| Western Conifer Seed Bug   | in Europe                             | 2006       | 38            | 776          | 1018    | 99%                                                     |
| Roesel’s Bush-cricket      | in Britain and Ireland                | 1952       | 27            | 138          | 191     | 100%                                                    |
| Reeves’s Muntjac           | in Britain and Ireland                | 1943       | 23            | 175          | 223     | 95%                                                     |
| Common Myna                | in eastern Australia                  | 1950       | 42            | 544          | 757     | 98%                                                     |
| Willow Emerald Damselfly   | in England and Wales                  | 2007       | 18            | 117          | 155     | 100%                                                    |
| Monk Parakeet              | in Spain and Portugal                 | 1980       | 15            | 136          | 167     | 99%                                                     |
| Small Red-eyed Damselfly   | in England and Wales                  | 1999       | 20            | 116          | 175     | 100%                                                    |
| Cetti’s Warbler            | in England and Wales                  | 1973       | 9             | 178          | 239     | 100%                                                    |
| Narrow-leaved Ragwort      | in western and central Europe         | 1950       | 32            | 404          | 568     | 100%                                                    |
