// Build with: typst compile paper.typ
#set document(title: "Estimating species richness and coverage from GBIF records")
#set page(paper: "a4", margin: (x: 2.3cm, y: 2.4cm), numbering: "1")
#set text(font: ("Source Serif 4", "Libertinus Serif"), size: 10pt, lang: "en", region: "gb")
#set par(justify: true, leading: 0.62em)
#set heading(numbering: "1.1")
#set table(stroke: none, inset: (x: 6pt, y: 3.6pt))
#set figure(gap: 0.8em)
#show heading: set block(above: 1.3em, below: 0.7em)
#show figure.caption: set text(size: 8.8pt)
#show table: set text(size: 8.8pt)
#show figure.where(kind: table): set figure.caption(position: top)
#let rule = table.hline(stroke: 0.6pt)

#text(size: 19pt, weight: "bold")[Estimating species richness and coverage from GBIF records]

#text(fill: luma(35%))[Taxonomap research note, December 2026. Prepared with Claude Code. Not peer reviewed.]

#block(fill: rgb("#f5efe3"), inset: 12pt, radius: 4pt)[
  *Summary.* A map of recorded species mostly shows where people have looked. We compared 21 ways of estimating how many species a map cell really holds, using 234 million GBIF records from six regions, simulated landscapes and four atlases. One of them, NEST, is new.

  - *Use the neighbours.* Methods that also use surrounding cells had about a third of the error of the best method that uses only the cell's own records (0.41 to 0.45, against 1.18).
  - *NEST is steady but did not pass.* It came first against atlases (20% less error than the next best) and first where neighbours are thinly recorded (6% less). Where neighbours are well recorded it was 5% behind an occupancy model. It failed three of the six criteria set in advance.
  - *Species-level chances are usable.* Of unrecorded species given a chance of about 68%, 75% were on the cell's full list.
  - *Live is possible for one cell, not for a whole map.* GBIF returns a cell and its 18 neighbours in 1 to 2 seconds. A map needs counts prepared in advance.
]

= The problem

GBIF holds occurrence records from surveys, museums and the public. Effort varies enormously between places, so a count of recorded species mixes richness with recording. Two numbers would separate them: _richness_, the species a cell holds, and _coverage_, how much of that has been recorded.

Most estimators need _incidence_ data: the number of sampling units (visits, say) in which each species was found. GBIF has no such units, so they must be built from dates, recorders, datasets or places.

Four questions follow. Can incidence data be had live from GBIF? Can it give useful figures for each cell and species? Which model is best? Would a model designed for GBIF do better?

= Earlier work

*Estimators from a cell's own records.* Chao's lower bound @chao1987 and its incidence form, Chao2, use the species found once and twice. The improved version adds those found three and four times @chiu2014. ACE and ICE rest on sample coverage @chaolee1992 @leechao1994. The jackknives and the bootstrap are older @smith1984. Omega corrects for detection and patchiness @tekwa2023. All are lower bounds or close to it when records are few. Di Biase and colleagues found "massive negative bias" in small samples and suggest borrowing from known species lists @dibiase2025. Across 62 inventories, a corrected first-order jackknife did best @soukainen2022.

*Uneven effort.* Chao, Lee and Jeng allowed capture rates to vary between occasions as well as individuals @chaoleejeng1992. Rivest and Baillargeon extended Chao's bound in the same direction @rivest2007, and Chao treated sparse data with changing capture rates earlier @chao1989. The uneven-effort Chao bound tested here belongs to this family and is not new.

*Coverage.* Coverage can be estimated more reliably than richness, and cells can be compared at equal coverage @chaojost2012 @chao2014. Kusumoto and colleagues did this for woody plants worldwide, using occurrence data @kusumoto2023. Troia and McManamay mapped completeness across the United States @troia2016. Shen and colleagues compared estimates from structured and semi-structured bird data @shen2023.

*Borrowing from neighbours.* Frescalo judges a place's recording effort by how many of its neighbourhood's common species have been found there @hill2012. Occupancy models separate presence from detection @mackenzie2002, and community versions add up species to give richness @dorazio2005 @kery2008. Pescott recently showed that Frescalo and occupancy models rest on the same detection mathematics @pescott2026.

Our searches found no published method that combines the parts of NEST, but its parts all have precedents, and the search was not a systematic review.

#block(inset: (left: 10pt), stroke: (left: 2pt + rgb("#d8ccb5")))[
  *What was read.* Read only as abstracts: @soukainen2022. Read in part: @chao1987, @chao2009, @dibiase2025, @pescott2026. Known only through other papers or software documentation: @chao1989, @chaolee1992, @rivest2007, @mackenzie2002, @dorazio2005, @kery2008. The formula sometimes credited to @chao1989 was not checked against the paper.
]

= Methods

== Data

We used the GBIF snapshot of 1 December 2026. South-west Britain served for development. Flanders, southern Ontario, the Western Cape, Costa Rica and Kenya were held out and scored once, after the model was frozen. We kept records from 1990 on, with a full date and a stated uncertainty of 10 km or less, and dropped absences and fossil and living specimens. Cells are H3 resolution 5 hexagons, about 250 km² each. The groups are birds, vascular plants, and moths and butterflies (Lepidoptera).

A _visit_ is one recorder on one day in one cell. Repeated records of a species within a visit count once.

== Estimators compared

- *Own records (17).* Chao1, Chao2 and its bias-corrected form, iChao1, iChao2, ACE, ICE, the first-order jackknife (on records, on visits, and P-corrected), the second-order jackknife, the bootstrap, an uneven-effort Chao bound, Chao–Lee–Jeng, Omega, a Clench curve, and extrapolation to double the effort.
- *Neighbours too (4).* Frescalo; an occupancy model fitted to each species; the "neighbour level" now in Taxonomap (the richness only one neighbour in ten exceeds); and NEST.

The raw count is shown for reference. The code reproduces published worked examples to two decimals. One printed value, 216.50 for Chao2 in table 4 of @chiu2014, appears to be a misprint for 216.02, which agrees with the paper's own iChao2 for the same data.

== NEST

NEST (Neighbour-Effort Species Total) works on a table of records $y_(s c)$ for species $s$ in the cell and the 18 around it. It fits three things in turn, by expectation–maximisation:

$ P("missed"_(s c)) = (1 + (a_s E_c) / kappa)^(-kappa), quad
  z_(s c) = (o_s r_c P("missed"_(s c))) / (1 + o_s r_c P("missed"_(s c))) $

where $a_s$ is how readily the species is recorded, $E_c$ is the cell's effort, inferred from its records, and $r_c$ is how rich the cell is next to the others. $o_s$ is the odds that the species occurs locally, from its distance-weighted share of cells. $kappa = 1.5$ allows for patchy recording. $z_(s c)$ is the chance that an unrecorded species is present; it is 1 for recorded species.

The total is $N = sum_s z_(s c) + B$, where $B$ is a small allowance for species no neighbour has recorded, taken from Chao's bound for the whole neighbourhood. The final estimate is the geometric mean of $N$ and Frescalo's estimate. The two err in opposite directions in some settings, and the average was better in development.

The 90% range treats the number of unrecorded species as uncertain by a factor fixed in development. NEST gives no answer with fewer than six species in the cell or fewer than four recorded neighbours.

== Tests

+ *Thinned cells.* Heavily recorded cells were cut to 10, 30 or 100 visits, and each method tried to recover the full list. Visits were removed singly or a whole recorder at a time. Neighbours were left as recorded, or thinned as well to mimic a poorly recorded region. This gave 344 cells and 4,980 trials.
+ *Atlases.* For 600 squares in four systematic surveys (South African birds, Ontario birds, Flemish birds and Flemish plants), atlas records were removed from the input. The truth is the atlas list together with GBIF's.
+ *Simulations.* Seven kinds of landscape with known richness, including uneven effort, duplicates and wrong names.

Error is RMSLE, the root mean square of the log ratio of estimate to truth, averaged equally over regions and groups. An error of 0.4 is a typical miss of about 1.5 times. Pass criteria were written before the held-out regions were scored.

= Results

== Which method is most accurate

#figure(image("figures/accuracy.pdf", width: 100%), caption: [Error of every method on held-out data; lower is better. Orange is NEST, green the other methods that use neighbours. Scales differ between panels.])

With neighbours as recorded, all four neighbour methods had errors between 0.41 and 0.45. The best own-record method, Chao–Lee–Jeng, had 1.18. Own-record methods fall short because a few visits hold too little information, whatever the formula (@effort).

The order of the neighbour methods changed between tests. Taxonomap's present neighbour level was second with good neighbours and collapsed when neighbours were thin (1.16), because it assumes that some neighbour has been fully recorded.

#figure(image("figures/effort.pdf", width: 100%), caption: [Median ratio of estimate to full list on held-out regions. The line at 1 is a perfect estimate.]) <effort>

== Did NEST pass?

#figure(table(columns: (auto, 1fr, auto), align: (left, left, left),
  rule, [*Criterion set in advance*], [*Result*], [*Met*], rule,
  [1. At least 10% less error than the best rival], [5.3% more than the occupancy model], [No],
  [2. Lowest error in at least 4 of 5 regions], [3 of 5: Costa Rica, Kenya, Ontario], [No],
  [3. 90% range holds the truth in 80–97% of cells], [90%], [Yes],
  [4. In thin regions, at most 5% worse than the best rival], [6.1% better than Frescalo], [Yes],
  [5. No worse than the best rival on atlases], [20.1% better than Frescalo], [Yes],
  [6. Under 50 ms a cell], [53 ms at the 99th percentile; median 9 ms], [No], rule),
  caption: [NEST against its pass criteria, on held-out data.])

NEST did not pass. Under the protocol, the occupancy model is therefore the best published method where neighbours are well recorded. In the other two tests the best published method was Frescalo.

Uncertainty matters here. Resampling cells gives a 95% interval of −7% to +14% for NEST's error relative to the occupancy model with good neighbours, so that result is close to a tie. Its leads elsewhere are clearer: −3% to −9% against Frescalo in thin regions, and −15% to −25% on atlases.

Three weaknesses stand out:

- *Its ranges are too narrow in poor data.* They held the truth in 72% of cells in thin regions and 77% of atlas squares.
- *It overestimates cells much poorer than their neighbours.* In simulations with half the neighbours' richness its error was 0.54, and its range held the truth only 22% of the time. Every neighbour method shares this fault to some degree.
- *Declining is costly under our scoring.* NEST declined 8 of 2,490 trials with good neighbours and was then scored with an own-record fallback. Without those 8 it has 9% less error than the occupancy model (interval 4% to 15%). This was worked out afterwards and does not change the verdict.

== Ranking cells and naming species

A map is mostly read by comparing cells. When effort was drawn at random for each cell, NEST's ranking agreed best with the truth (mean Spearman correlation 0.56, against 0.52 for occupancy, 0.39 for richness at 70% coverage and 0.19 for the raw count). This includes the development region and was not in the protocol, so it is exploratory. Equal-coverage richness could not be computed for a quarter of the samples.

NEST also gives each unrecorded species a chance of being present (@species). The chances were close to the truth between 20% and 95%. Below 5%, species turned up more often than stated. Of the ten likeliest unrecorded species in a cell, 86% to 91% were on its full list.

#figure(table(columns: 7, align: (left, right, right, right, right, right, right),
  rule, [*Chance given*], [*Mean chance*], [*Birds*], [*Plants*], [*Moths*], [*All*], [*Species checked*], rule,
  [0–5%], [3%], [27%], [10%], [25%], [16%], [11,124],
  [5–20%], [14%], [24%], [15%], [22%], [17%], [163,030],
  [20–40%], [30%], [30%], [28%], [32%], [29%], [392,553],
  [40–60%], [49%], [49%], [41%], [43%], [43%], [409,956],
  [60–80%], [68%], [82%], [75%], [69%], [75%], [157,948],
  [80–95%], [84%], [97%], [90%], [89%], [92%], [14,145], rule),
  caption: [Share of unrecorded species that were on the cell's full list, by the chance NEST gave them. Held-out regions except Ontario; also not in the protocol.]) <species>

== Coverage and sampling units

The standard coverage estimate followed true coverage well (correlation 0.89), with a typical error of 12 points at 10 visits and 5 points at 100. This "coverage" is the share of the full list's records that belong to species found so far. It is higher than the share of _species_ found, since the missing ones are mostly rare. The two should not be given the same name on a map.

For own-record methods, the choice of unit mattered less than the choice of method. Recorders were the best unit for Chao2 (error 0.61 for birds, against 0.71 for visits), except for moths, where datasets were better. Days, months, years and visits were close to one another.

NEST barely depends on the unit. Its error was 0.33 with visits, 0.34 with months and 0.33 with plain record counts. That matters in practice, because record counts are the cheapest thing to fetch.

= What can be served, and how fast

#figure(image("figures/region.pdf", width: 100%), caption: [South-west Britain. Colour is NEST's estimate; the filled area of each hexagon is the share of it already recorded. This is the development region, shown as an example and not as evidence.])

*One cell, live.* A single GraphQL request returns species counts for a cell and its 18 neighbours. Six requests took 1.1 to 1.8 seconds and returned 28 to 301 kB. NEST then ran in 6 to 243 ms. Absence records (a species looked for and not found) must be filtered out first. In one cell near Exeter, 407 of them raise the bird list from 215 species to 503.

*One region, in the browser.* The counts for south-west Britain compress to 104 kB for birds, 356 kB for plants and 221 kB for moths. A JavaScript version of NEST matches the Python one to three decimals. It estimated all 390 bird cells in 1.7 seconds, but took 9 seconds for moths and 23 for plants. Birds can be estimated on the fly; the other groups should be estimated beforehand.

*The whole world, prepared in advance.* We counted all 3.0 billion usable records in the snapshot by species and cell. This took about 20 minutes on a four-core machine and needed no copy of the 275 GB snapshot. The counts since 1990 come to 45 MB for birds, 71 MB for plants and 20 MB for moths: small enough to host as static files. NEST then took 4 minutes to estimate 256,287 of the 560,939 cells with bird records; the rest held too little to judge (@world).

At this scale, bad locations show up. The highest bird estimate on Earth, 1,759 species, is a cell in Lagos where one national dataset places 842 species. The true figure must be far lower. No estimator corrects for this, so a public map needs a filter for datasets that pile many species on one point.

#figure(image("figures/world.pdf", width: 100%), caption: [NEST's estimate for birds in every cell with enough records, and the share already recorded. These estimates have not been checked outside the test regions.]) <world>

= Recommendations for Taxonomap

+ *Stop using own-record estimators as the headline figure.* Keep Chao2 or ICE only for cells with hundreds of visits.
+ *Use NEST for the map, labelled as experimental.* It missed its criteria. We still suggest it, because it was never more than about 5% behind the best rival in any test, and every other neighbour method was at least 24% behind the leader in one of them. The cautious alternative is Frescalo, which is published and simpler.
+ *Show the range, and widen it where neighbours are thin.*
+ *Show nothing where NEST declines.*
+ *Prepare record counts per species and cell in advance*, and use GBIF's live service for a single selected cell.
+ *Exclude absence records everywhere.* The app does not do so now, so its species counts can be too high.
+ *Say what coverage means*: a share of records or a share of species.

= Limits

- The full list of a well-recorded cell is itself incomplete, so the first test measures recovery of what heavy recording finds.
- Tested cells are well recorded, and so are many of their neighbours. The thinned test covers this only in part. Accuracy in remote regions is unknown.
- Costa Rica's plants and moths had 6 test cells each, and Kenya's plants (1) and moths (0) could not be scored.
- Ontario's birds use records from 2020 on, because the full set did not fit in memory. This was decided before scoring.
- Some atlas records may have reached GBIF through other datasets.
- Lists include escaped and planted species where GBIF does not mark them.

= Reproducing this

The code, protocol and figures are in `research/richness` in the Taxonomap repository. The README gives the order in which to run them.

#bibliography("references.bib", style: "apa", title: "References")
