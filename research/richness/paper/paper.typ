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
  - *Clean the coordinates first.* Dropping records placed only to one decimal place cuts a false estimate of 1,760 bird species in Lagos to 262. It removes about 1% of records and leaves average accuracy as it was. Dropping everything near capital cities, as some studies do, does more harm than good.
  - *Live is possible for one cell, not for a whole map.* GBIF returns a cell and its 18 neighbours in 1 to 2 seconds. A map needs counts prepared in advance.
  - *Our own copy would make the map live.* The whole dataset should fit in about 25 GB of ClickHouse, which answered a typical map view in 16 ms. Finished estimates alone are about 20 MB and need no server (@hosting).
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

*Mapping effort itself.* El-Gabbas maps GBIF recording effort worldwide, as the number of records and of recorded species, for nine groups and their orders or classes, at four sizes from about 1 to 20 km and for each year from 1980 to 2025 @elgabbas2026. It is the closest existing dataset to the counts used here. It does not estimate the species that nobody has recorded. Its cleaning is stricter than ours was, so we tested its rules afterwards (@cleaning).

Our searches found no published method that combines the parts of NEST, but its parts all have precedents, and the search was not a systematic review.

#block(inset: (left: 10pt), stroke: (left: 2pt + rgb("#d8ccb5")))[
  *What was read.* Read only as abstracts: @soukainen2022. Read in part: @chao1987, @chao2009, @dibiase2025, @elgabbas2026, @pescott2026. Known only through other papers or software documentation: @chao1989, @chaolee1992, @rivest2007, @mackenzie2002, @dorazio2005, @kery2008, @zizka2019. The formula sometimes credited to @chao1989 was not checked against the paper.
]

= Methods

== Data

We used the GBIF snapshot of 1 December 2026. South-west Britain served for development. Flanders, southern Ontario, the Western Cape, Costa Rica and Kenya were held out and scored once, after the model was frozen. We kept records from 1990 on, with a full date and a stated uncertainty of 10 km or less, and dropped absences and fossil and living specimens. The stricter cleaning in @cleaning was tested later and is not applied to the study's tests. Cells are H3 resolution 5 hexagons, about 250 km² each. The groups are birds, vascular plants, and moths and butterflies (Lepidoptera).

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

*The whole world, prepared in advance.* We counted all 3.0 billion usable records in the snapshot by species and cell. This took about 20 minutes on a four-core machine and needed no copy of the 275 GB snapshot. The counts since 1990 come to 45 MB for birds, 71 MB for plants and 20 MB for moths: small enough to host as static files. After the cleaning described below, NEST took 4 minutes to estimate 255,089 of the 554,237 cells with bird records; the rest held too little to judge (@world).

*Cleaning the coordinates.* At this scale, bad locations show up. The highest bird estimate on Earth was a cell in Lagos, where one national dataset places 842 species at seven points. No estimator corrects for this. We therefore recounted the whole snapshot for the three groups, tagging each record with the rules of El-Gabbas @elgabbas2026 that it breaks, and compared three levels:

- *None*: the counts used in the study and for hosting.
- *Coordinate rules*: drop records with either coordinate given to one decimal place or fewer, with equal latitude and longitude, or with an uncertainty that is a known default (301, 999, 3,036 or 9,999 m).
- *All rules*: also drop records within 10 km of a capital, 1 km of the centre of a country or province, 100 m of a museum, garden or similar institution, or 1 km of GBIF's office. That paper does not give its distances, so these are the defaults, or close to them, of the CoordinateCleaner package it used @zizka2019.

#figure(
  table(
    columns: (1fr, auto, auto, auto),
    align: (left, right, right, right),
    rule,
    table.header([*Cell*], [*None*], [*Coordinate rules*], [*All rules*]),
    rule,
    [Lagos], [917, 1,760], [131, 262], [131, 262],
    [0° north, 0° east, in open sea], [2,487, no estimate], [23, no estimate], [16, no estimate],
    [Central London], [317, 370], [298, 355], [145, 178],
    rule,
  ),
  caption: [What cleaning does to three cells. Each pair is the bird species recorded, then NEST's estimate. Records with missing coordinates often end up at 0°, 0°.],
) <cleaning>

The coordinate rules drop 0.6% of bird records, 1.3% of plants and 0.5% of moths and butterflies. That empties 1% to 3% of cells. The highest bird estimate becomes 1,000 species in the Manu area of Peru, where 943 are on record. Most of the map stays as it was: 87% of bird estimates move by less than 1%, and 0.8% move by more than 10%.

Average accuracy does not improve. We repeated the thinning test of @sizes on the same cells at each level. For all three groups at three hex sizes, error changed by less than 2% either way. Those cells are well visited, so a few bad records matter little there. Cleaning removes false hotspots; it does not make the typical estimate better.

The other rules cost more than they gain. The one for capitals drops 1.9% of bird records and more than half of central London's bird list. Beyond the coordinate rules, the full set changes none of the eight highest bird estimates. The coordinate rules have a cost too: a sound record is lost if it is only roughly placed, or if its true coordinate happens to end in a zero.

#figure(image("figures/world.pdf", width: 100%), caption: [NEST's estimate for birds in every cell with enough records, and the share already recorded, after the coordinate rules. These estimates have not been checked outside the test regions.]) <world>

= What hosting our own data would make possible <hosting>

Everything here is meant for the existing Taxonomap map: the same globe, zoom, filters and hex panel, with a survey layer that takes the place of the normal hexes while it is on. The layer has to be ready at every zoom, and richness makes that harder than counts do. A species found in seven small hexes is one species in the large hex around them, so estimates cannot be added up. Each hex size needs its own.

An earlier trial had the browser read prepared Parquet files with DuckDB. It proved too slow to use. Each view needed a chain of requests, one waiting for the last. In all the options below a view is one request.

#figure(
  table(
    columns: (auto, 1fr, 1fr, 1fr),
    align: left,
    rule,
    table.header([], [*Results as files*], [*Postgres, a section*], [*ClickHouse, everything*]),
    rule,
    [What is hosted], [Finished estimates for each hex], [Each hex's species list, or one region in full], [Counts at every hex size, counts by year, and all 3.3 billion records],
    [Size], [About 20 MB], [0.6 GB, or 1.3 GB for Britain and Ireland], [About 25 GB],
    [Map at any zoom], [Instant], [Instant, from stored estimates], [Instant],
    [Tap a hex for its species], [From GBIF, 1 to 2 s], [1 to 4 ms], [4 ms for plants],
    [Filter by year], [No], [Only for a region], [Counts at once, estimates in seconds],
    [Filter by recorder or dataset], [No], [No], [Yes, 1 to 2 s expected for Britain],
    [Running cost], [None beyond today's hosting], [Free tier, or \$25 a month], [€73 a month, or about \$160 managed],
    [Upkeep], [Monthly rebuild], [Monthly rebuild, one service], [Monthly reload, a server, backups, monitoring],
    rule,
  ),
  caption: [Three ways to host. Sizes were measured or scaled up from samples; times exclude the network. Prices were read from the providers' pages on 22 December 2026, before tax: #link("https://clickhouse.com/pricing")[ClickHouse], #link("https://www.hetzner.com/cloud/general-purpose/")[Hetzner], #link("https://neon.com/pricing")[Neon] and #link("https://supabase.com/pricing")[Supabase].],
) <options>

== Partial hosting: results as files

The estimates are small. All birds at hex size 4 (about 1,770 km² each) take 0.67 MB, with the estimate, its range and the share recorded for 143,365 hexes. Four hex sizes for three groups come to about 20 MB, scaled up from that file. They can sit beside the app on Cloudflare Pages. The largest size should be split by area so that a view loads only its part.

Preparing them took one pass over the snapshot (25 minutes) and would take about an hour and a half of estimating, both on four cores. This makes the map zoomable with no server. It cannot follow the app's filters, because each filter would need its own set of estimates.

== Postgres, for a smaller section

Two sections fit. The first is the *whole world as species lists*: one row per hex, holding its species and their record counts. At hex size 5 (about 250 km²), birds, plants and moths make 996,178 rows and 582 MB. A hex and its 18 neighbours come back in 1 ms for birds and 4 ms for plants, which is all NEST needs. The second is *one region in full*: Britain and Ireland, every species and hex, is 13.7 million rows and 1.3 GB.

Postgres is good at fetching rows and slow at adding them up. Working out species per hex across Britain took 0.3 seconds for birds and 1.8 for plants, against 0.03 and 0.04 in ClickHouse from tables already at the right hex size. A Postgres map should therefore read stored estimates. At 93 bytes a row, the world's counts by year would need about 35 GB, so year filters are realistic for a region only.

The species lists fit in Neon's free database (1 GB of storage and 5 GB of traffic a month) with little to spare, or in Supabase's \$25 plan (8 GB) with room for a region as well.

== ClickHouse, for the whole dataset

ClickHouse stores each column separately and sorted, which suits this data. With hexes first in the sort order, a view reads only its own rows. We loaded the world's counts and timed them on four cores with 15 GB of memory.

#figure(
  table(
    columns: (1fr, auto, auto),
    align: (left, right, right),
    rule,
    table.header([*Request*], [*Time*], [*Sent*]),
    rule,
    [World, birds, hex size 3], [14 ms], [768 kB],
    [Europe, plants, hex size 4], [106 ms], [118 kB],
    [Britain, birds, hex size 5], [30 ms], [94 kB],
    [One hex and its 18 neighbours, plants], [4 ms], [377 kB],
    [A typical view, one person], [16 ms], [],
    [A typical view, 32 requests at a time], [128 ms], [],
    [Europe, birds, added up from the smallest hexes instead], [297 ms], [139 kB],
    rule,
  ),
  caption: [Median times on ClickHouse, without network time. "Sent" is before compression. With 32 requests at a time the server answered 219 views a second. A typical view is 6 by 4 degrees near one of ten cities.],
) <clickhouse>

*Size.* The counts at four hex sizes take 1.25 GB. Split by year, they grow 3.7 times in rows at hex size 5, and we expect about 0.8 GB for that table (from one area in 16). A row for every record, with its place, species, date, recorder and dataset, took 6.9 bytes, so all 3.3 billion would take about 23 GB (from 1% of the files). We did not load the full table.

*Filters.* Counts by year can answer the date filter for any view. Recorders and datasets need the record table. ClickHouse went through 22 million bird records in 0.42 seconds, so Britain's 72 million should take about 1.4 seconds and the whole world far longer. Wide views should therefore use counts prepared in advance. The app's other filters (photos, sounds, type of record, location accuracy, conservation status) each need another column.

*Estimates on request.* With a filter on, NEST must run again for every hex in view. For all of Britain, on four cores, that took 5 seconds for birds (3,614 hexes), 6 for moths and 10 for plants, after fetching the counts in under a second. Frescalo took about 2 seconds for each. A normal screen holds fewer hexes. The honest design is to colour the map by recorded species at once and let the estimates fill in.

*What it would take.*

+ A server like the one tested: 4 dedicated cores, 16 GB of memory and 160 GB of disk (Hetzner's CCX23, €73.49 a month). ClickHouse's own cloud costs \$0.218 an hour for 8 GB of memory, about \$160 a month if never idle, plus under \$1 for storage. It can stop when idle, and the first visitor would then wait for it to start.
+ A monthly job that reads GBIF's public snapshot (275 GB, no copy needed), builds the new tables beside the old ones, checks their totals and swaps them.
+ A small service in front. It accepts only a species group, a hex size, an area and known filters, and never raw queries. The database itself stays off the public internet, for example behind a Cloudflare Tunnel.
+ Caching by snapshot date. Answers change once a month, so most unfiltered views would never reach the server.
+ Limits on query time, memory and requests per visitor, with backups, monitoring and a fallback to GBIF when the server is down.

== Zooming, and how far to trust it

The study tested hexes of size 5 only. We repeated the thinning test on well-visited hexes around the world at sizes 4 to 6, keeping 10, 30 or 100 visits. This check was added afterwards and is not part of the protocol.

#figure(
  table(
    columns: (1fr, auto, auto, auto, auto),
    align: (left, right, right, right, right),
    rule,
    table.header([*Group*], [*Size 4*], [*Size 5*], [*Size 6*], [*Truth in 90% range*]),
    rule,
    [Birds], [0.27], [0.22], [0.20], [93 to 96%],
    [Plants], [0.68], [0.71], [0.59], [65 to 77%],
    [Moths and butterflies], [0.78], [0.71], [0.60], [63 to 72%],
    rule,
  ),
  caption: [NEST's error (RMSLE) by hex size; lower is better. Each figure rests on 120 hexes, or 98 for moths at size 4.],
) <sizes>

Changing the hex size does not break the method, so a zoomable map is sound for birds. For plants and moths NEST gave 36% to 84% more species than the hex's full list. Some of that is species nobody has recorded yet, but the ranges held the full list too rarely, so those layers need a clear warning. The share recorded was closer: typically within 5 to 8 percentage points of the true figure in every group.

Size 6 hexes (about 36 km²) are the smallest we would show. Closer in, the map should go back to its normal hexes.

== On the existing map

The map already swaps its hexes for another layer when Spread is on, and the survey layer can follow that path whichever option supplies the data:

- a third view beside Migration and Spread, with a choice of species group instead of a species, kept in the link like the others;
- a source and fill layer for the survey hexes, a legend, a hex tip and a share picture;
- H3 hexes, since GBIF's own map hexes do not line up with the counts;
- a "too little data" style, which 35% to 55% of recorded hexes will need;
- updates to the service worker, the architecture guide and, if a database is used, the privacy and terms pages, because a request would then carry the area being viewed and the filters.

== Freshness and rights

"Real time" here means worked out when asked for. The data would still be GBIF's monthly snapshot, so new sightings can take a month to appear.

The snapshot mixes three licences, and some records allow non-commercial use only. Any public use should cite the snapshot's DOI, and a commercial product would have to leave those records out. Recorders' names are personal data; the tables tested hold only a number in place of each name.

= Recommendations for Taxonomap

+ *Stop using own-record estimators as the headline figure.* Keep Chao2 or ICE only for cells with hundreds of visits.
+ *Use NEST for the map, labelled as experimental.* It missed its criteria. We still suggest it, because it was never more than about 5% behind the best rival in any test, and every other neighbour method was at least 24% behind the leader in one of them. The cautious alternative is Frescalo, which is published and simpler.
+ *Show the range, and widen it where neighbours are thin.*
+ *Show nothing where NEST declines.*
+ *Prepare record counts per species and cell in advance*, and use GBIF's live service for a single selected cell.
+ *Apply the coordinate rules before counting*, but not the rule for capitals.
+ *Show recorded effort beside the estimates.* Records and recorded species per hex need no model, so they can be mapped for any group and year, including the groups where NEST's ranges are too narrow.
+ *Start with results as files.* It gives a zoomable survey layer for birds with no server and no new service to trust.
+ *Add ClickHouse when filters are needed.* It is the only option tested that can follow the year, recorder and dataset filters worldwide. Begin with the counts, about 2 GB, and add the full records if they prove useful.
+ *Choose Postgres only for a region, or if the app needs a database for something else.* For species lists alone, files split by area would do the same job without a server.
+ *Exclude absence records everywhere.* The app does not do so now, so its species counts can be too high.
+ *Say what coverage means*: a share of records or a share of species.

= Limits

- The study's tests and the sizes and times for hosting use counts made before the stricter cleaning. We expect little change, since it drops about 1% of records, but the main tests were not repeated.
- Only birds, plants, and moths and butterflies were studied, and all years since 1990 were taken together. Estimates by year were not tested.
- The full list of a well-recorded cell is itself incomplete, so the first test measures recovery of what heavy recording finds.
- Tested cells are well recorded, and so are many of their neighbours. The thinned test covers this only in part. Accuracy in remote regions is unknown.
- Costa Rica's plants and moths had 6 test cells each, and Kenya's plants (1) and moths (0) could not be scored.
- Ontario's birds use records from 2020 on, because the full set did not fit in memory. This was decided before scoring.
- Some atlas records may have reached GBIF through other datasets.
- Database times come from one four-core machine with nothing else running, and leave out the network. The full record table and the managed services were not tried.
- Lists include escaped and planted species where GBIF does not mark them.

= Reproducing this

The code, protocol and figures are in `research/richness` in the Taxonomap repository. The README gives the order in which to run them.

#set text(size: 9pt)
#bibliography("references.bib", style: "apa", title: "References")
