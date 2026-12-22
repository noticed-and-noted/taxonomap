# Protocol, written before any estimator was run

Date: 22 December 2026. Changes made after results were seen are listed at the end, with the reason.

## Question

Which richness and coverage method is best for a map cell of GBIF records, and does a new neighbour-informed estimator beat the published ones?

## Data

GBIF monthly snapshot of 1 December 2026, six regions: south-west Britain, Flanders, southern Ontario, the Western Cape, Costa Rica and Kenya. Records identified to species, with coordinates, detected, excluding fossil and living-collection records. Cells are H3 resolution 5 (about 250 km²). Groups are judged separately: birds, vascular plants, butterflies and moths.

A record is reduced to species, day, recorder and place before counting, so copies of one sighting count once. A **visit** is one recorder (or recorder team) in one cell on one day. Records without a named recorder use the dataset in its place.

**Development region:** south-west Britain, plus simulations. Every tuning constant is fixed there.
**Held-out regions:** the other five. They are scored once, with the constants frozen.

## Tests

1. **Simulation**, where the true richness is known.
2. **Thinning.** Take well-recorded cells, keep only some visits, and ask each method to recover the full list. Visits are dropped in two ways: at random, and by whole recorder, which is closer to how real thin cells look. Neighbouring cells are used as they are (normal case) and thinned as well (thin-region case).
3. **Atlas.** Compare estimates made from non-atlas GBIF records against the species list of an organised atlas for the same square, with the atlas dataset removed from the input.

## Measures

- Bias: median of log(estimate / truth).
- Error: median absolute log ratio, and root mean squared log ratio (RMSLE), the main score.
- Interval coverage: share of cells whose nominal 90% interval holds the truth.
- Time per cell.

## Pass criteria for a new estimator

It is recommended only if, on the held-out regions, **all** of these hold:

1. Its RMSLE is at least 10% lower than that of the best published estimator, with that rival picked after the fact on the same held-out data. This favours the rival.
2. It wins in at least 4 of the 5 held-out regions.
3. Its 90% interval holds the truth in 80% to 97% of cells.
4. In the thin-region case its RMSLE is no worse than the best published estimator's by more than 5%.
5. On the atlas test its RMSLE is no worse than the best published estimator's.
6. It runs in under 50 ms per cell.

If any fails, the paper says so and names the best published method instead.

## Known limits, accepted in advance

- The full list of a well-recorded cell is itself incomplete, so test 2 measures recovery of what heavy recording finds, not of every species present.
- Some atlas records may reach GBIF through other datasets as well, so test 3 is not perfectly independent.

## Log

**22 December, before any held-out region was scored.** Development used south-west Britain and simulations.

- A first model, which treated a neighbour's gaps as true absences, lost in thin regions and was dropped.
- The model kept is an occupancy model that estimates effort from the records, allows for patchy recording, and holds each cell's richness close to its neighbours'. Its answer is averaged (geometric mean) with Frescalo's.
- Constants frozen: clumping 1.5, doubt 3, richness doubt 1000, interval spread 0.55, at least 4 recorded neighbours and 6 species.
- Development error (RMSLE, mean over three groups and both states of the neighbours): NEST 0.354, Frescalo 0.386, occupancy 0.491, neighbour level 0.602. The margin over Frescalo is 8%, so criterion 1 may well fail.
- Clarification: criteria 1, 2 and 3 use neighbours as recorded; criterion 4 uses thinned neighbours. Each region and group counts equally. Every method except NEST counts as a rival, Taxonomap's current neighbour level included.
- Set before scores were read: a region and group needs at least 5 test cells to count (Kenya's plants have 1), and Ontario's birds use records from 2020 on, because all 64 million rows do not fit in memory.

**22 December, after scoring.** NEST met criteria 3, 4 and 5 and failed 1, 2 and 6. Nothing in the model was changed afterwards. The ranking test, the species test, the input test and the comparison without declined cells were added after the scores were known, or were never in this protocol, and the paper labels them so.
