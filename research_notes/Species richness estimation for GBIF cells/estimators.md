# Non-parametric and coverage-based species richness estimators on opportunistic (GBIF / citizen-science) data

Research date: 2026-12-12. About 20 search and fetch calls. bioRxiv, Wiley and r-universe returned HTTP 403, and two key PDFs (Chao et al. 2009 Ecology; Chao & Jost 2012 Appendix F) came back as unreadable binaries. So several formulas below come from secondary but authoritative pages (mothur wiki, CRAN docs) or are marked **unverified in this session**.

## 1. What each estimator assumes, and which assumptions GBIF records break

### Takeaway

Every estimator here infers undetected species from the rare tail of the frequency counts: singletons and doubletons (f1, f2), or uniques and duplicates (Q1, Q2). They assume independent random sampling from a fixed assemblage, and they assume a rare count means a rare species. GBIF records break that. A record is not an individual. Effort clusters on charismatic or easy taxa. Duplicates and multi-record events inflate counts. Misidentifications create spurious singletons. All of this distorts f1/f2 directly, so abundance-based (records-as-individuals) estimators are the most exposed.

### Cited Findings

- Chao1 (bias-corrected) is S_obs + n1(n1−1)/(2(n2+1)), where n1 is the number of singletons and n2 the number of doubletons. It is computed from the singleton and doubleton counts only. — [mothur wiki: Chao1](https://mothur.org/wiki/chao/)
- ACE splits species into "rare" (≤10 individuals, the default threshold) and "abundant" (>10). It uses rare-group coverage C_ACE = 1 − n1/N_rare and a squared coefficient of variation γ̂². It switches to a bias-corrected γ̃² when γ̂ ≥ 0.80. Formula: S_ACE = S_abund + S_rare/C_ACE + (n1/C_ACE)·γ̂². — [mothur wiki: ACE](https://mothur.org/wiki/ace/)
- iChao1 (Chiu, Wang, Walther & Chao 2014, _Biometrics_ 70:671–682) adds a correction built from f3 and f4. It raises Chao1 when the rare tail is heavy and reduces to Chao1 when f4 = 0. — [spacc vignette (via search snippet)](https://ftp.fau.de/cran/web/packages/spacc/vignettes/richness-estimation.html)
- Incidence-based estimators (Chao2, jackknife, bootstrap, iChao2) suit cases where only presence or absence per sampling unit is reliable. The spacc vignette calls them the appropriate choice for most survey types. — [spacc vignette (search snippet)](https://ftp.fau.de/cran/web/packages/spacc/vignettes/richness-estimation.html)
- **Records are not individuals.** Kusumoto et al. (2023, _Science Advances_ 9:eadh9719) chose incidence over abundance because raw occurrence records mix spot sampling, expeditions and plot surveys. That mix "can overrepresent rare species and underrepresent common ones". Presence or absence per subcell is immune to those abundance-recording errors. — [Kusumoto et al. 2023, PMC10558125](https://pmc.ncbi.nlm.nih.gov/articles/PMC10558125/)
- **Species-identity error** distorts the rare counts the estimators depend on. "Identity error may seriously make observed richness biased", and an adjustment before estimation is proposed. — [Richness estimation with species identity error, arXiv 2012.07485](https://arxiv.org/pdf/2012.07485)
- **Singletons from short or opportunistic events inflate Chao1.** On eBird checklists (Taiwan, 564 checklists vs 1,010 BBS visits), Chao1 bias rose with the singleton share. Singletons were more common in short checklists, Chao1 widened SEs and CIs, and the authors advise checking the singleton proportion before applying Chao1. — [Shen, Ding & Tsai 2023, _Sci Rep_ 13:1214](https://pmc.ncbi.nlm.nih.gov/articles/PMC9867693/)
- **Heterogeneous detection.** A 2022/2023 estimator (Ω, _Phil Trans R Soc B_, doi 10.1098/rstb.2022.0187) explicitly models how spatial abundance patterns affect detection. Its simulations with imperfect local observation and spatial heterogeneity showed a better bias, precision and accuracy balance than Chao1, ACE and Jackknife1 (R package _Richness_). — [Theory and application of an improved species richness estimator](https://royalsocietypublishing.org/doi/10.1098/rstb.2022.0187); [PMC10225866](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10225866/)
- A design-based analysis (_JRSS C_, 2025) found the common non-parametric estimators in SPADE "suffer from a massive negative bias" in its BCI and Harvard Forest simulations. The Lee & Chao (1994) estimator performed better, and adding lists of rare species reduced underestimation. — [doi 10.1093/jrsssc/qlaf005](https://doi.org/10.1093/jrsssc/qlaf005) (search snippet only; full text not read)
- Occupancy comparisons (older work, Mc New 2015 and similar) found single-visit jackknife and Chao estimators significantly biased when detection varies in space. Multispecies occupancy models were more precise and generally less biased. — [Mc New & Handel 2015, _Ecol Appl_](https://esajournals.onlinelibrary.wiley.com/doi/abs/10.1890/14-1248.1) (abstract via search)
- For opportunistic data, model-based approaches that represent the sampling process (log-Gaussian Cox process) are argued to be needed, since many studies "ignore their opportunistic nature". — [Belgian bryophytes, PMC6911062](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6911062/) (search snippet)
- GBIF itself says richness counts "can be used as an indication of richness only" and do not represent true species counts. — [GBIF (via search result summary)](https://www.gbif.org/analytics/global)

### Inferences

- Effort concentrated on popular taxa produces many records for common, conspicuous species and few for cryptic ones. That breaks the shared-detectability assumption in a way the estimators cannot see. They model rarity in the sample, not taxon-specific observer preference. Estimates should be read as lower bounds for the observed recording community (Chao1 and Chao2 are lower bounds by construction), not as true richness.
- Duplicates (the same specimen in several datasets, or iNaturalist plus eBird mirrors) turn true singletons into doubletons or more. That deflates f1 and pushes Chao1 down. Multi-photo or multi-record events inflate counts the same way. Incidence aggregation (one presence per species per unit) neutralises both.
- ACE's ≤10 "rare" threshold assumes counts of individuals. With records it lumps species arbitrarily, so there is no reason to prefer ACE or ICE over Chao-type estimators here.

### Gaps

- The verbatim iChao1/iChao2 formula could not be retrieved (Biometrics paper not fetched). The form commonly cited is iChao1 = Chao1 + (f3/(4·f4))·max(f1 − f2·f3/(2·f4), 0), with incidence version iChao2 = Chao2 + ((T−3)/T)·(Q3/(4Q4))·max(Q1 − ((T−3)/(2(T−1)))·Q2·Q3/Q4, 0). This is **from memory, unverified**: check Chiu et al. 2014 before implementing.
- No study found that quantifies how GBIF duplicate records specifically bias Chao1.

## 2. Abundance-based or incidence-based for GBIF and citizen-science data, and which sampling units

### Takeaway

Recent GBIF-scale work uses **incidence-based** estimation, treating spatial sub-cells (or checklists or visits) as sampling units and counting how many units each species occurs in. Kusumoto et al. 2023 is the clearest template: about 10 km subcells inside 100 km cells, with incidence frequencies feeding coverage-based Hill-number rarefaction and extrapolation. Treating records per species as abundances is not recommended.

### Cited Findings

- Kusumoto, Chao, Eiserhardt, Svenning, Shiono & Kubota (2023) converted 13,959,780 woody-angiosperm occurrence records (82,974 species) to incidence in roughly 10 × 10 km equal-area subcells. They aggregated these into 100 km cells (also 200, 400 and 800 km). For each species they counted the occupied subcells, then ran coverage-based rarefaction and extrapolation of Hill numbers (q = 0, 1, 2) using an incidence coverage estimator built from uniques and duplicates. — [PMC10558125](https://pmc.ncbi.nlm.nih.gov/articles/PMC10558125/)
- Coverage standardisation "mitigated the effect of uneven sample completeness". The standardised diversity showed sharper latitudinal and longitudinal gradients than the raw data and improved environmental prediction. — [Kusumoto et al. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10558125/)
- Shen et al. (2023) used individual eBird checklists (≥6 min, ≤4 km, sunrise to +4 h) and BBS visits as sampling units, with Chao1 via iNEXT, standardised to 60 minutes. Chao1 raised eBird richness from 56% to 69% of mean observed BBS richness. The authors recommend combining checklists to reduce singleton effects. — [Sci Rep 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC9867693/)
- Chanachai et al. (2024, _Diversity and Distributions_, doi 10.1111/ddi.13862) estimated tree-inventory completeness from GBIF for 100 × 100 km cells and ecoregions. Mean completeness was 0.71 ± 0.20 for cells and 0.77 ± 0.17 for ecoregions, unevenly distributed. — [Wiley (search snippet; full text 403)](https://onlinelibrary.wiley.com/doi/10.1111/ddi.13862)
- KnowBR (Lobo et al. 2018, _Ecol Indic_ 91:241–248) uses **the number of database records as the effort surrogate**. It computes completeness and the final slope of the species–records accumulation curve per spatial unit. Its docs say the input should be the exhaustive database, "including apparently redundant records". — [CRAN KnowBR manual](https://cran.r-project.org/web/packages/KnowBR/refman/KnowBR.html); [GBIF data-use summary](https://www.gbif.org/es/data-use/2W7iyY5stRuAnh1uwpWPqe/knowbr)
- The b3gbi R package (GBIF occurrence cubes, JOSS) computes sample coverage per cube cell "as a deterministic sample statistic using iNEXT methods". It does not support CIs. — [b3gbi, JOSS](https://joss.theoj.org/papers/10.21105/joss.10963.pdf)
- Chao et al. (2020, _Ecological Research_ 35:292–314) generalise sample completeness to a profile over order q ≥ 0. At q = 0 it equals observed / true richness. iNEXT.4steps (v1.0.1, 2024-06-18) implements this and warns: "If there are only a few species in users' data, it is likely that data are too sparse." — [CRAN iNEXT.4steps](https://cran.r-project.org/web/packages/iNEXT.4steps/index.html); [vignette](https://www.stats.bris.ac.uk/R/web/packages/iNEXT.4steps/vignettes/Vignette-iNEXT.4steps-April10.html)

### Inferences

- For an app working from GBIF aggregate counts in a hex cell, the closest match to Kusumoto et al. is: sub-cells (finer hexes or grid squares) as sampling units T, and Q_k = the number of species found in exactly k sub-cells. Other defensible units, with no peer-reviewed GBIF benchmark found for any of them:
  - distinct eventDate (day)
  - distinct recordedBy × day (a "visit")
  - year
  - datasetKey

  Sub-cells and days both have the advantage of being computable from GBIF facets.

- Day or visit units capture temporal replication but correlate with recorder. A few prolific recorders produce many units that are not independent. Spatial sub-cells partly avoid this but confound habitat turnover (beta diversity) with undersampling.
- Records-as-abundance remains usable as a cheap completeness proxy (KnowBR-style records/species ratio, or Good–Turing 1 − f1/n), but not for an asymptotic richness estimate.

### Gaps

- No 2020–2026 study was found that compares unit choices (day vs sub-cell vs recorder) on GBIF data against a known truth.
- Whether Kusumoto's records came from GBIF specifically is not stated in the Methods summary ("existing databases and literature", Table S1).

## 3. Behaviour at low sample size and low coverage: minimum thresholds

### Takeaway

There is no single published universal minimum. Practice in GBIF-scale studies:

- exclude cells with fewer than about 6 species or 6 sampling units, or where every species is a singleton or unique (Kusumoto 2023);
- extrapolate richness no further than about 2× the reference sample (iNEXT guidance; Kusumoto notes exceeding it as a limitation);
- standardise or compare at a common coverage (Kusumoto used about 0.82, around the 40th percentile across cells);
- treat cells with coverage below about 0.5 as poorly known.

Chao1 and Chao2 blow up when f2 or Q2 is 0 and are dominated by singletons in short or opportunistic samples.

### Cited Findings

- Kusumoto et al. 2023 dropped cells with **fewer than 6 observed species, fewer than 6 occupied subcells, or where all species were singletons** (found in one subcell). They standardised at the 40th percentile of coverage (figures report **C = 0.82**). Priority areas were defined as coverage below the 30th percentile (**< 0.52**). They flag that some estimates extrapolate beyond double the reference sample size. — [PMC10558125](https://pmc.ncbi.nlm.nih.gov/articles/PMC10558125/)
- When n1 > 0 and n2 = 0, the Chao1 variance needs a separate formula (below). With n1 = 0 the CI uses a different expression based on P = e^(−N/S_obs). — [mothur wiki](https://mothur.org/wiki/chao/)
- In short eBird checklists, singleton-heavy samples biased Chao1 upward and widened CIs. Pooling checklists is recommended. — [Shen et al. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC9867693/)
- Across 62 inventories (bioRxiv 2022, "Accuracy of non-parametric species richness estimators across taxa and regions"), jackknife estimators outperformed Chao estimators. The **first-order incidence jackknife** was proposed as a "universal estimator" regardless of taxon, scale or completeness. — [bioRxiv 2022.08.23.504921 (search snippet; full text 403)](https://www.biorxiv.org/content/10.1101/2022.08.23.504921v1.full)
- An older comparison (Walther & Moore-style review, ResearchGate) found Chao2 and Jack1 performed best overall, with Chao1 mid-range. — [Comparative performance of species richness estimation methods](https://www.researchgate.net/publication/13698038_Comparative_performance_of_species_richness_estimation_methods) (search snippet)
- KnowBR identifies "well-surveyed" units by user cutoffs on final slope and completeness. In a GBIF bee dataset, slopes below 0.01 (one new species per 100 records) occurred in under 1% of cells. — [GBIF data-use summary](https://www.gbif.org/es/data-use/2W7iyY5stRuAnh1uwpWPqe/knowbr); [CRAN KnowBR](https://cran.r-project.org/web/packages/KnowBR/refman/KnowBR.html)
- iNEXT.4steps warns that data with few species are too sparse for the analysis. — [CRAN iNEXT.4steps vignette](https://www.stats.bris.ac.uk/R/web/packages/iNEXT.4steps/vignettes/Vignette-iNEXT.4steps-April10.html)

### Inferences

- A defensible display rule for the app combines the findings above:
  - show "estimated richness" only if S_obs ≥ 6, T (units) ≥ 6, Q1 < S_obs (not all uniques) and Q2 > 0;
  - otherwise show observed richness plus a "too few records to estimate" note;
  - grade confidence by sample coverage (for example ≥ 0.9 good, 0.5–0.9 fair, < 0.5 poor);
  - cap any extrapolated value at 2× the reference sample (2T or 2n).

  The coverage bands are a design choice informed by Kusumoto's 0.52 and 0.82 marks, not a published standard.

- Jack1 is far more stable than Chao2 at tiny Q2 (no division by Q2), but it is bounded at about 2× S_obs and is known to over- or under-shoot at extremes. Showing Chao2 with its log-normal CI, plus sample coverage, is the most interpretable pairing.

### Gaps

- No peer-reviewed minimum "records per species" threshold for GBIF cells was found.
- KnowBR's paper-recommended cutoffs (often quoted as slope < 0.02 to 0.05, completeness > 70–90%, records/species ratio > 3 to 15) could not be verified in this session.

## 4. Formulae for implementation (CIs, coverage, coverage-based extrapolation)

### Takeaway

Everything needed can be computed from the frequency counts f1…f4 (abundance) or Q1…Q4 plus T (incidence). The log-normal CI keeps the lower bound at or above S_obs. The Chao–Jost coverage estimator improves on Good–Turing using f2.

### Cited Findings

- **Chao1 (bias-corrected):** S = S_obs + n1(n1−1)/(2(n2+1)). — [mothur](https://mothur.org/wiki/chao/)
- **Var(Chao1), n1 > 0 and n2 > 0:** n1(n1−1)/(2(n2+1)) + n1(2n1−1)²/(4(n2+1)²) + n1²n2(n1−1)²/(4(n2+1)⁴). — [mothur](https://mothur.org/wiki/chao/)
- **Var(Chao1), n1 > 0 and n2 = 0:** n1(n1−1)/2 + n1(2n1−1)²/4 − n1⁴/(4·S_chao1). — [mothur](https://mothur.org/wiki/chao/)
- **Var(Chao1), n1 = 0:** S_obs·e^(−N/S_obs)·(1 − e^(−N/S_obs)), with N the total number of individuals. — [mothur](https://mothur.org/wiki/chao/)
- **95% log-normal CI (Chao 1987)**, with T0 = S_chao1 − S_obs:
  - C = exp(1.96·√ln(1 + Var/T0²));
  - lower = S_obs + T0/C;
  - upper = S_obs + T0·C.
  - If n1 = 0: P = e^(−N/S_obs); lower = max(S_obs, S_obs/(1−P) − 1.96·√(S_obs·P/(1−P))); upper = S_obs/(1−P) + 1.96·√(S_obs·P/(1−P)).

  — [mothur](https://mothur.org/wiki/chao/); the same design (log-transform T0 so the lower bound ≥ S_obs, Chao 1987 variance) is described in the [spacc vignette](https://ftp.fau.de/cran/web/packages/spacc/vignettes/richness-estimation.html)

- **Good–Turing coverage:** Ĉ = 1 − f1/n. **Chao & Jost (2012, _Ecology_ 93:2533–2547):** Ĉ = 1 − (f1/n)·[(n−1)f1 / ((n−1)f1 + 2f2)] when f2 > 0. When f2 = 0, use (n−1)(f1−1) / ((n−1)(f1−1) + 2). Coverage of rarefied samples uses a separate MVUE. The extrapolation version reduces to the reference formula at zero extra samples. — [Chao et al. 2014 Ecol Monogr, ChaoHill.pdf](https://www.uvm.edu/~ngotelli/manuscriptpdfs/ChaoHill.pdf); [Chao 2013 (Harvard DASH)](https://dash.harvard.edu/bitstream/1/11148822/1/Chao2013.pdf) (both via search extract: verify the typesetting)
- The incidence coverage estimator in Kusumoto et al. uses "the numbers of uniques and duplicates". — [PMC10558125](https://pmc.ncbi.nlm.nih.gov/articles/PMC10558125/)

### Inferences (standard formulae; **not verified against primary text in this session**, check Chao et al. 2009 _Ecology_ 90:1125, Chao & Jost 2012, Colwell et al. 2012 _J Plant Ecol_ 5:3–21, and Hsieh, Ma & Chao 2016 _MEE_ before coding)

- **Chao2 (bias-corrected):** S_obs + ((T−1)/T)·Q1(Q1−1)/(2(Q2+1)). Classic, when Q2 > 0: S_obs + ((T−1)/T)·Q1²/(2Q2). The log-normal CI is the same as for Chao1 with Q in place of f.
- **Jack1 (incidence):** S_obs + Q1·(T−1)/T.
- **Jack2:** S_obs + Q1(2T−3)/T − Q2(T−2)²/(T(T−1)).
- **Abundance analogues:** Jack1 = S_obs + f1, Jack2 = S_obs + 2f1 − f2 (large-n forms).
- **Incidence coverage (Chao et al. 2014):** Ĉ = 1 − (Q1/U)·[(T−1)Q1/((T−1)Q1 + 2Q2)], where U = ΣQ_k·k is total incidences.
- **Undetected-species estimate (abundance):** f̂0 = ((n−1)/n)·f1²/(2f2), or ((n−1)/n)·f1(f1−1)/2 if f2 = 0.
- **Extrapolated richness to n+m:** S(n+m) = S_obs + f̂0·[1 − (1 − f1/(n·f̂0 + f1))^m].
- **Extrapolated coverage:** C(n+m) = 1 − (f1/n)·[(n−1)f1/((n−1)f1 + 2f2)]^(m+1).
- **Incidence analogues:** replace n by T and f by Q, and use U in the coverage denominator.
- **Additional samples to reach a fraction g of estimated richness (Chao et al. 2009):** m ≈ (n·f1/(2f2))·log(f̂0/((1−g)·Ŝ)).
- **iNEXT CIs** are bootstrap-based (assemblage reconstructed from detected plus estimated undetected species). That is not closed-form; it is implementable but heavier.

### Gaps

- The Chao2 variance formula and the analytic variance of coverage-based extrapolation were not retrieved. iNEXT uses bootstrap rather than analytic intervals.
- Sample-size-for-target-coverage formula: verbatim text not obtained.

## 5. Recent benchmarks (2018–2026) on biased or citizen-science data

### Takeaway

The evidence is thin and mixed:

- Jackknife (especially incidence Jack1) tends to beat Chao estimators in empirical inventory benchmarks (2022 preprint).
- Chao1 helps semi-structured citizen-science data but is singleton-sensitive (2023).
- Newer work (Ω estimator 2023; design-based JRSS C 2025; occupancy models) shows classic non-parametrics underestimate under spatial detection heterogeneity.
- Coverage-based standardisation (Kusumoto 2023) is the main peer-reviewed approach for GBIF-scale opportunistic data.
- No benchmark directly tests all of these estimators on iNaturalist- or GBIF-type records against known truth.

### Cited Findings

- 62 real inventories: jackknives beat Chao estimators, with incidence Jack1 proposed as universal. — [bioRxiv 2022](https://www.biorxiv.org/content/10.1101/2022.08.23.504921v1.full)
- eBird vs BBS: Chao1 closed part of the gap (56% to 69% of BBS) but was biased by singletons. — [Shen et al. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC9867693/)
- The Ω estimator beat Chao1, ACE and Jack1 under spatial heterogeneity and imperfect detection in simulation. — [Phil Trans B 2023](https://royalsocietypublishing.org/doi/10.1098/rstb.2022.0187)
- The SPADE non-parametrics showed massive negative bias in a design-based simulation; Lee & Chao 1994 was best. — [JRSS C 2025](https://doi.org/10.1093/jrsssc/qlaf005)
- Coverage-standardised GBIF-scale woody-plant diversity showed sharper gradients and better environmental prediction than raw counts. — [Kusumoto et al. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10558125/)
- GBIF tree inventories: mean completeness about 0.71 per 100 km cell. — [Chanachai et al. 2024](https://onlinelibrary.wiley.com/doi/10.1111/ddi.13862)

### Inferences

- For a map UI, the consensus-compatible choice is:
  - incidence-based, from sub-cells or days;
  - sample coverage (Chao–Jost) as the headline "how well recorded" figure;
  - Chao2 (or Jack1) with log-normal CI as a lower-bound estimate, gated by the thresholds in section 3;
  - coverage-standardised richness for comparing cells, as in Kusumoto.

### Gaps

- Full texts of the 2022 jackknife preprint, Chanachai 2024 and the JRSS C 2025 paper could not be read (403 or not fetched), so effect sizes beyond the snippets are unknown.
- No 2024–2026 simulation was found that targets recorder-preference bias specifically.
