# Assessing inventory completeness and flagging under-surveyed grid cells

Scope note: about 17 tool calls (searches and fetches). Primary full texts read: Troia & McManamay 2016 (PMC), Meyer et al. 2015 (PMC), Ruete 2015 (PMC), and the KnowBR CRAN reference manual. Other items come from search-result summaries of abstracts and secondary citations, and are marked as such. The Lobo et al. 2018 full text, Hughes et al. 2021 full text, Sousa-Baena, Ballesteros-Mejia and Oliver et al. were not read (see Gaps).

## 1. KnowBR (Lobo et al. 2018) and similar: models, criteria, thresholds, classification

### Takeaway

KnowBR uses database records as a stand-in for survey effort and fits an accumulation curve per cell (default "Rational"; also Clench, Exponential, Saturation). It judges each cell on three numbers: the final slope, completeness (observed over predicted asymptotic richness) and the records-to-species ratio. The package's default "good" class is slope < 0.02, completeness > 90% and ratio > 15. Published studies use their own cutoffs, from 50% to 95% completeness, so no single standard threshold exists.

### Cited Findings

- Paper: Lobo, Hortal, Yela et al. 2018, "KnowBR: An application to map the geographical variation of survey effort and identify well-surveyed areas from biodiversity databases", _Ecological Indicators_ 91: 241–248, doi:10.1016/j.ecolind.2018.03.077. Records stand in for survey effort; "the final slope of the species accumulation curves and completeness percentages" separate well-surveyed units, using criteria the user chooses — [peeref](https://peeref.com/works/5214594); [ScienceDirect](https://www.sciencedirect.com/science/article/abs/pii/S1470160X18302322)
- Survey coverage per unit is "the final slope of the relationship between the number of collected species and the number of database records, which is used as a surrogate of the survey effort" — [KnowBR manual (r-universe)](https://cran.r-universe.dev/KnowBR/doc/manual.html)
- `curve` options are "Clench", "Exponential", "Saturation" and "Rational", with Rational the default in both `KnowB` and `KnowBPolygon`. The manual says Rational "can be used when there is no clear criterion which model to use" — [KnowBR reference manual](https://cran.stat.auckland.ac.nz/web/packages/KnowBR/refman/KnowBR.html)
- `estimator`: 1 = "exact" accumulation (Ugland et al. 2003), the default; 2 = "random" (records added in random order, 200 permutations); 0 = both, with completeness taken from the mean predicted richness. Completeness = observed richness / predicted richness — [KnowBR reference manual](https://cran.stat.auckland.ac.nz/web/packages/KnowBR/refman/KnowBR.html); [rdocumentation KnowB](https://www.rdocumentation.org/packages/KnowBR/versions/2.2/topics/KnowB)
- Input `format "A"` is species, longitude, latitude and count, where a count above 1 becomes that many records. `format "B"` is a site × species presence matrix. `KnowB` grids at `cell` = 60 arc-minutes by default (range 1–60′) — [KnowBR reference manual](https://cran.stat.auckland.ac.nz/web/packages/KnowBR/refman/KnowBR.html)
- Pre-filters: `cutoff` (default 1) marks a unit as lacking information when its records-to-species ratio is below this value. `cutoffCompleteness` (default 0) and `cutoffSlope` (default 1) suppress completeness when completeness is below, or slope above, those values. The manual's example uses `cutoffSlope = 0.1` — [KnowBR reference manual](https://cran.stat.auckland.ac.nz/web/packages/KnowBR/refman/KnowBR.html)
- Default `SurveyQ` classes: Good = slope < 0.02, completeness > 90%, ratio > 15. Poor = slope > 0.3, completeness < 50%, ratio < 3. Fair = anything between (implied, not stated) — [KnowBR reference manual](https://cran.stat.auckland.ac.nz/web/packages/KnowBR/refman/KnowBR.html)
- Thresholds used in published work (from search-result summaries):
  - Completeness ≥ 90% and slope ≤ 0.01, in a study by the KnowBR authors.
  - Rational curve, more than 100 records and completeness > 50%, in another study.
    — [search summary of KnowBR literature](https://www.rdocumentation.org/packages/KnowBR/versions/2.2/topics/KnowB)
- Completeness > 95%, ratio > 15, slope < 0.02 and at least 10 occurrences, following Alves et al. 2020 — reported in a search summary of [Mobilisation of data from natural history collections… (CSIC)](https://digital.csic.es/bitstream/10261/390187/1/Mobilisation%20of%20Data%20From%20Natural%20History%20Collections%20Can%20Increase%20the%20Quality%20and%20Coverage%20of%20Biodiversity%20Information.pdf)
- A 2024 bioRxiv preprint (published version on CSIC) ran KnowBR v2.2 on GBIF data downloaded in November 2023, with 100 km cells. Well-sampled meant > 20 records, completeness > 75% and an occurrences-to-species ratio > 5. It found museum-data mobilisation added well-surveyed cells — [bioRxiv 2024.11.20.624468](https://www.biorxiv.org/content/10.1101/2024.11.20.624468.full.pdf) (preprint; criteria from search summary)
- Medeiros et al. 2025 (_Insect Conservation and Diversity_, Brazilian mosquitoes) reported two resolutions. At 1°, 267 of 810 cells had records and 17 (2.1%) were well surveyed. At 0.5°, 404 of 3,048 had records and 25 (0.8%) were well surveyed — [Wiley (search summary; full text 403)](https://resjournals.onlinelibrary.wiley.com/doi/full/10.1111/icad.12827)
- A pre-KnowBR worked example in R computes completeness as the final slope of a smoothed accumulation curve, citing Lobo et al. 2018. Ecoregion values ranged from 0.0034 (Amazonas Lowlands) to 0.286 — [RPubs tutorial](https://rstudio-pubs-static.s3.amazonaws.com/392816_e531ac51f66e4be19a6f45a610e61c93.html)

### Inferences

- An honest three-way label (well surveyed / partly surveyed / poorly surveyed) can map directly onto KnowBR's Good/Fair/Poor. The default Good thresholds (slope < 0.02, completeness > 90%, ratio > 15) are the most defensible "cited default". The app should say they are conventions, not validated cutoffs.
- In KnowBR the records-to-species ratio works as a cheap gate: below about 3 (Poor), curve fitting is unreliable and the cell can simply be called "too few records to judge".
- Final slope is the number of new species expected per extra record at the end of the curve. A slope of 0.02 means about 1 new species per 50 more records. This is easy to explain to users.

### Gaps

- I could not read the Lobo et al. 2018 full text, so I have not confirmed that the 0.02/90%/15 defaults are argued for in the paper rather than only set in the package.
- I found no formal 2020–2026 critique of KnowBR specifically. Known general caveats (records are not independent sampling units; clustered GBIF records inflate the ratio; curves depend on record order) were not confirmed with a source in this session.

## 2. Other completeness approaches

### Takeaway

There are three families of method:

- **Curve and estimator criteria**: Chao2 completeness, slope and record-count tiers, as in Troia & McManamay 2016.
- **Observed over expected richness from expert range maps**: Meyer et al. 2015.
- **Coverage-based estimators**: Good–Turing sample coverage from singletons and doubletons (Chao & Jost 2012; Chao et al. 2020 four steps, iNEXT.4steps).

Large-scale results agree that only about 4–10% of cells reach "well surveyed" status in GBIF data.

### Cited Findings

- **Troia & McManamay 2016** (_Ecology and Evolution_ 6(14), doi:10.1002/ece3.2225):
  - Grid: 0.1° × 0.1° cells (about 80–112 km²), 83,545 cells over the contiguous US.
  - Scoring: each cell gets three metrics (records per cell, Chao2 completeness, final slope of the accumulation curve). A cell is well surveyed only if all three pass within a tier:
    - Low: ≥ 10 records, Chao2 ≥ 0.6, slope ≤ 0.15.
    - Moderate: ≥ 25 records, Chao2 ≥ 0.7, slope ≤ 0.10.
    - High: ≥ 50 records, Chao2 ≥ 0.8, slope ≤ 0.05.
  - Grouping: run separately per taxon (amphibians, birds, bivalves, crayfish, fish, fungi, insects, mammals, plants, reptiles), using the same thresholds for every group.
  - Periods: 1800–2013, 1990–2013 and 20-year bins.
  - Results: 5.2% of GBIF cells were well surveyed against 82.5% for systematic surveys (abstract). The results text gives 4.7% (all years) and 3.7% (contemporary). No crayfish cell met even the Low tier. GBIF plants were 1.4% (Moderate) and 0.3% (High).
    — [PMC4979697](https://pmc.ncbi.nlm.nih.gov/articles/PMC4979697)
- **Meyer, Kreft, Guralnick & Jetz 2015** (_Nature Communications_ 6:8221):
  - Method: completeness = "the percentage of expert-opinion species richness documented by mobilized records". There is no accumulation curve.
  - Data: 157 million GBIF point records of 21,170 terrestrial vertebrate species, on equal-area grids of 110, 220, 440 and 880 km.
  - Grain: at 110 km only 4.2% of 12,029 cells reach ≥ 80% completeness, mostly birds in North America, Europe and Australia. Coarser grains raised completeness in all groups.
  - Taxa: birds, mammals and amphibians were modelled separately. Mammals and amphibians were significantly less complete than birds.
  - Drivers: distance to researchers, research funding and participation in data-sharing networks.
    — [PMC4569846](https://pmc.ncbi.nlm.nih.gov/articles/PMC4569846)
- **Hughes et al. 2021**, "Sampling biases shape our view of the natural world" (_Ecography_ 44: 1259–1269, doi:10.1111/ecog.05926): 742 million records of 374,900 species. "Only 6.74% of the globe is sampled for animals"; tropics, high elevations and the deep sea are worst. Over 50% of records in most groups belong to under 2% of species, and citizen science makes the biases worse — [Zenodo](https://zenodo.org/record/4950129); [Dryad](https://datadryad.org/dataset/doi:10.5061/dryad.zw3r2287z) (abstract-level; method for "sampled" not read)
- **Girardello et al. 2019** (_Biological Conservation_ 236: 289–295): more than 19 million GBIF records of over 8,000 species in six butterfly families. Completeness is highest in Europe, North America, coastal Australia and southern Africa. Gaps go with low road density, few protected areas and low elevational range; road density mattered only at the finest resolution — [GBIF data-use](https://www.gbif.org/data-use/7HimTYRybmatuHIOM6B27e/global-analysis-of-gaps-in-butterfly-data)
- **Iberian mammals (GBIF)**: 10 km grid, completeness = observed / Chao2-expected richness. 620 of 5,874 cells with data (about 10%) were well sampled — reported in a search summary ([PMC8360587](https://pmc.ncbi.nlm.nih.gov/articles/PMC8360587); not verified directly)
- **Coverage approach**: Good–Turing sample coverage is estimated from singletons. Chao's version adds doubletons. The "coverage deficit" (1 − coverage) of Chao & Jost 2012 can be estimated accurately from the sample itself. Chao1 undetected richness is f1²/(2·f2), with a bias-corrected form when f2 = 0 — [Chao et al. 2015 Ecol. Monogr. (UVM)](https://www.uvm.edu/~ngotelli/manuscriptpdfs/ChaoEcolMon2015.pdf); [entropart Coverage docs](https://search.r-project.org/CRAN/refmans/entropart/html/Coverage.html)
- Extrapolation from rarefaction/extrapolation curves is reliable up to about twice the observed sample size — [spacc vignette](https://cran.nics.utk.edu/cran/web/packages/spacc/vignettes/richness-estimation.Rmd)
- The Chao et al. 2020 four-step framework (sample completeness profile, then diversity estimation, rarefaction/extrapolation and evenness) has been applied per grid cell at several resolutions to map completeness, using iNEXT.4steps — [Sorbonne 2023 supplement](https://hal.sorbonne-universite.fr/hal-04554845v1/file/Supplemental_Material_BC_2023.pdf)
- Map of Life's Species Sampling Effectiveness Index uses a different idea: the share of a species' expected range cells that hold records — reported in search summary of [Meyer et al./MOL context](https://www.nature.com/articles/ncomms9221)

### Inferences

- Troia & McManamay's tiered thresholds (10/25/50 records, Chao2 0.6/0.7/0.8, slope 0.15/0.10/0.05) are the most directly copyable published scheme for a per-cell, per-taxon label. They need only per-cell species abundance counts.
- I found no published fixed threshold on sample coverage for "well surveyed" (see Gaps). If the app uses coverage, it should show the value rather than a binary label.

### Gaps

- I did not reach Sousa-Baena et al. 2014, Ballesteros-Mejia et al. 2013, or "Oliver et al." (the reference is ambiguous). Their criteria are not reported here.
- I found no 2020–2026 paper that sets a sample-coverage cutoff (for example ≥ 0.9) as a "well surveyed" rule for GBIF cells.
- The Hughes et al. 2021 definition of a "sampled" cell (grid size, threshold) was not read; the HKU repository was unreachable.

## 3. Sensitivity to grid cell size, temporal span and taxonomic group

### Takeaway

All three matter a lot. Coarser cells and longer time spans raise completeness. Studies almost always compute completeness per taxonomic group (class or similar), never across all life. Meyer et al. found taxon mattered more than grain for what drives completeness.

### Cited Findings

- Coarser grains (440 and 880 km) increased completeness in all vertebrate groups (Kruskal–Wallis P < 0.001). Predictor importance varied more among taxa than among grains — [Meyer et al. 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4569846)
- Brazilian mosquitoes: 2.1% of cells well surveyed at 1°, against 0.8% at 0.5° — [Medeiros et al. 2025](https://resjournals.onlinelibrary.wiley.com/doi/full/10.1111/icad.12827) (search summary)
- Troia & McManamay note their 0.1° cell is "on the lower end" of sizes used. They report lower well-surveyed shares for the contemporary period (3.7%) than for all years (4.7%) — [PMC4979697](https://pmc.ncbi.nlm.nih.gov/articles/PMC4979697)
- Ruete: "the size of the grid cells (i.e. resolution) will affect the results of all implemented algorithms". Long periods smooth temporal variation in effort, provided habitat has not changed much — [Ruete 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4549634)
- Per-taxon practice:
  - Troia & McManamay ran 10 GBIF taxa separately.
  - Meyer et al. ran birds, mammals and amphibians separately.
  - Ruete builds scores per "reference taxonomic group" sampled with similar methods (birds; land mammals without bats; butterflies as Papilionoidea, not all Lepidoptera; Tracheophyta). Ruete warns against whole orders like Lepidoptera because moths and butterflies are sampled differently.
    — [Troia](https://pmc.ncbi.nlm.nih.gov/articles/PMC4979697); [Meyer](https://pmc.ncbi.nlm.nih.gov/articles/PMC4569846); [Ruete](https://pmc.ncbi.nlm.nih.gov/articles/PMC4549634)
- Correia et al. 2019 (Caatinga) found "a staggering taxonomic bias", with high ignorance scores in most cells for every group except plants. Mair & Ruete 2016 found different taxa suffer different spatial biases in Swedish citizen-science data — [GBIF data-use](https://www.gbif.org/data-use/12bdsqxopJZQ1SQKBsJBTx/assessing-sampling-effort-in-the-caatinga-using-ignorance-scores); [Mair, SLU](https://pub.epsilon.slu.se/14224/)

### Inferences

- A web app should compute and label completeness per taxonomic group (at least per class, ideally per group with similar recording methods). An "all life" completeness figure would be dominated by birds and plants and would mislead users.
- Labels should state the cell size and year range they apply to, because the same data can flip between well surveyed and under-surveyed with grain.

### Gaps

- I found no systematic 2022–2026 study that varies grain alone for GBIF completeness. The 2020 NERC-hosted Iberian/Balearic study reportedly tested five resolutions (62% of cells well surveyed at 5′, per search summary), but the PDF could not be parsed.

## 4. Handling recorder and taxonomic bias: zero-record groups, effort proxies, ignorance scores

### Takeaway

The ignorance score (Ruete 2015) turns the count of records of a reference group into a 0–1 "ignorance" value per cell. It uses no modelling, and cells with zero records score 1 (total ignorance), so absence of data is never read as absence of species. Effort proxies in the literature are mainly record counts. Meyer et al. also model drivers (distance to researchers, funding, data sharing).

### Cited Findings

- Ignorance scores range from 0 (certainty) to 1 (absolute ignorance). They come from raw records with "the fewest assumptions possible" and no prediction, on a 10 km grid in the Swedish example — [Ruete 2015, Biodiversity Data Journal](https://pmc.ncbi.nlm.nih.gov/articles/PMC4549634)
- Three algorithms (the formulas are images in the source; descriptions from text):
  - **Normalisation**: the count divided by the maximum count per cell (Nm), then 1 − that. Use it when the maximum is not far from the mean.
  - **Log-normalisation**: 1 − the normalised ln(N + 1). Unobserved cells score 1. Use it to separate "few" from "enough".
  - **Half-ignorance**: set by O0.5, the number of observations that halves ignorance. Recommended for comparing datasets with very different maxima. The text's example (O0.5 = 0.5 gives 0.333 after one observation) fits I = O0.5 / (N + O0.5); that form is inferred, not quoted.
    — [Ruete 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4549634)
- Count versus species index: use raw observation counts (Ni) for groups recorded by inventorying fixed sites (vascular plants, bryophytes). Use the species-observation index (Oi) for groups where observers aim for complete lists (birds) — [Ruete 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4549634)
- The reference group stands in for effort: species "sampled with the same methodology" share biases. Specialists or symbionts can be grouped with the species they interact with — [Ruete 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4549634)
- The work won the 2016 GBIF Ebbe Nielsen Challenge and is used in Swedish LifeWatch — [GBIF news](https://tools.gbif.org/news/82914)
- KnowBR and Troia & McManamay use the number of records as the effort proxy. Troia also requires a minimum record count (10/25/50) — [KnowBR manual](https://cran.r-universe.dev/KnowBR/doc/manual.html); [Troia](https://pmc.ncbi.nlm.nih.gov/articles/PMC4979697)

### Inferences

- A zero-record taxonomic group in a cell should be labelled "no records — unknown", never "absent". The ignorance score formalises this: its log or half-ignorance form gives a smooth 0–1 "how much do we know" bar per group per cell from counts alone.
- Half-ignorance with an explicit O0.5 (for example "10 records halves ignorance") is easy to explain and compare across cells. O0.5 is a user choice, though, not a published constant.

### Gaps

- I found no source in this session that uses number of recorders, recording days or datasets as effort proxies for completeness thresholds. These are plausible but uncited here.
- The exact ignorance formulas were not quotable (images in the source).

## 5. Computable from aggregate data versus needing per-record or per-visit data

### Takeaway

Most cell-level metrics need only a per-cell species × record-count table. That covers observed richness, records, the records-to-species ratio, singletons and doubletons, Chao1, Good–Turing coverage, the KnowBR "exact" accumulation (format A treats counts as records) and ignorance scores. Incidence-based estimators (Chao2, ICE, incidence coverage) and true visit-based accumulation curves need sampling units (visits, days, events), so they need per-record dates, recorders or event IDs.

### Cited Findings

- KnowBR format A takes species, coordinates and a count, and expands counts into records. Its "exact" estimator (Ugland et al. 2003) computes the expected accumulation analytically, without permutation — [KnowBR reference manual](https://cran.stat.auckland.ac.nz/web/packages/KnowBR/refman/KnowBR.html)
- Good–Turing coverage uses singletons, Chao's coverage adds doubletons, and Chao1 = S_obs + f1²/(2·f2). All come from abundance frequencies — [entropart Coverage](https://search.r-project.org/CRAN/refmans/entropart/html/Coverage.html); [spacc vignette](https://cran.nics.utk.edu/cran/web/packages/spacc/vignettes/richness-estimation.Rmd)
- Troia & McManamay used Chao2, an incidence-based estimator, which needs sampling units — [PMC4979697](https://pmc.ncbi.nlm.nih.gov/articles/PMC4979697)
- Ignorance scores need only counts per cell per reference group (Ni), or a species-observation index (Oi) — [Ruete 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4549634)
- Meyer-style completeness needs an expected species list per cell from expert range maps, an external dataset, not occurrence data — [Meyer et al. 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4569846)

### Inferences

- From GBIF facet counts (species × count per cell per class), an app can compute without any per-record download: records, observed richness, ratio, f1/f2, Chao1, coverage, an analytical expected accumulation curve with its final slope, and therefore a KnowBR-style Good/Fair/Poor label plus ignorance scores.
- Records per year can give a temporal-span caveat ("most records before 1990").
- Abundance-based measures treat each GBIF record as an individual. Mass uploads (one survey producing thousands of records of a few species) or duplicate records inflate the ratio and deflate singletons, making a cell look better surveyed than it is. This caveat applies to KnowBR too, since it treats records as effort.

### Gaps

- I found no published validation comparing aggregate-only (abundance-based) completeness with incidence-based completeness on GBIF cells.
