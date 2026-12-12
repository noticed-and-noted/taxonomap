# Estimating expected richness of under-recorded cells from neighbours and regional species pools

Scope: methods (foundations plus 2015–2026) that infer what a poorly sampled grid cell probably holds, or is missing, from better-sampled neighbours or a regional pool. Each section ends with notes on whether the method could run in a browser from GBIF facet counts (per-cell species x record counts for a 3x3 block or a ring of cells).

Method note: about 18 web searches. Most findings come from abstracts, package documentation and search snippets, not full texts. Exact numbers should be checked against the originals before they appear in user-facing copy.

## 1. Alpha/beta/gamma partitioning and telling species-poor cells from under-recorded ones

### Takeaway

Multiplicative partitioning with Hill numbers (Jost 2007) gives beta as gamma/alpha: the "effective number of distinct communities" in a block of cells. Raw beta is confounded by incomplete sampling. The current standard is to compare cells at equal sample coverage (Chao et al. 2023, iNEXT.beta3D), not at raw counts. I found no paper that uses neighbour beta on its own to classify a cell as "genuinely poor" or "under-recorded". In practice that call comes from combining a per-cell completeness measure with what the neighbours hold (sections 2, 5 and 6).

### Cited Findings

- Jost (2007, _Ecology_ 88(10): 2427–2439) argues that additive beta is confounded with alpha. He proposes converting alpha, beta and gamma to effective numbers, so that Whittaker's multiplicative law (alpha x beta = gamma) holds for all indices. — [Jost 2007 (copy)](https://www.scribd.com/document/463871713/2007-Jost-pdf); [Chiu, Jost & Chao 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC3946064)
- Under this framework, beta is read as the effective number of completely distinct communities. Shannon entropy and Gini-Simpson do not satisfy the replication principle, which is why Hill numbers are used. — [Chiu, Jost & Chao 2014, PMC3946064](https://pmc.ncbi.nlm.nih.gov/articles/PMC3946064)
- The additive versus multiplicative question was debated (the Ellison forum in _Ecology_; Veech & Crist 2010; Jost 2010). — [Chiu, Jost & Chao 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC3946064)
- Chao et al. (2023, _Ecological Monographs_) give coverage-based rarefaction and extrapolation of gamma, alpha and beta for q = 0, 1, 2, plus four classes of dissimilarity. Their documentation states that size-based beta diversity is "not a statistically valid measure". Extrapolation of q = 0 goes up to twice the reference sample size. — [iNEXT.beta3D CRAN docs](https://cloud.r-project.org/web/packages/iNEXT.beta3D/index.html); [vignette](https://www.vps.fmvz.usp.br/CRAN/web/packages/iNEXT.beta3D/vignettes/Introduction.pdf)
- Survey completeness is "an overriding factor affecting observed richness" for a given location. Completeness is usually computed as observed/expected richness, with expected richness taken from species occurrence frequencies (Hortal et al. 2006; Soberón et al. 2007). — [Troia & McManamay 2016, PMC4979697](https://pmc.ncbi.nlm.nih.gov/articles/PMC4979697)

### Inferences

- A practical diagnostic for a focal cell in a 3x3 block: compute gamma (union of the 9 cells) and the focal cell's alpha. If the focal cell has low coverage (many singletons) and most of the neighbours' species are environmentally plausible there, the shortfall points to under-recording. If the focal cell has high coverage and high turnover with its neighbours, the cell is more likely genuinely different or poor. This is my synthesis, not a published rule.
- Beta from incidence (q = 0, Jaccard or Sørensen) is computable from GBIF species facets alone. Coverage-standardised beta needs the per-species record counts, which facets do give (counts per speciesKey per cell), so a simplified Chao-style coverage estimate (from singleton and doubleton record counts) is feasible client-side. Records are not independent individuals, so treat it as approximate.

### Gaps

- I found no study that validates "neighbour beta" as a classifier of under-recorded versus genuinely poor cells.
- I did not retrieve full Chao et al. 2023 formulas.

## 2. Species pool approaches: probabilistic pools, dark diversity, Beals, hypergeometric

### Takeaway

A cell's site-specific species pool is its observed species plus its "dark diversity" (suitable but absent species). Co-occurrence methods estimate dark diversity from a region's species x site matrix. Pärtel's group now prefers the hypergeometric method over Beals smoothing, because Beals is strongly biased by species frequency. Both methods are simple counting arithmetic over an incidence matrix, so they are browser-feasible for a few hundred species and cells.

### Cited Findings

- Pärtel, Szava-Kovats & Zobel (2011, _TREE_ 26(3): 124–128) define dark diversity as the part of the habitat-specific species pool absent from a site: regional species that can inhabit those conditions. — [typeset copy](https://typeset.io/pdf/dark-diversity-shedding-light-on-absent-species-5aqwx618v1.pdf); [Wikipedia summary](https://en.wikipedia.com/wiki/Dark_diversity)
- The Community Completeness Index (Pärtel, Szava-Kovats & Zobel 2013) is ln(observed richness / dark diversity). The authors recommend the log-ratio form for its statistical properties. — [Folia Geobotanica 2013](https://link.springer.com/doi/10.1007/s12224-013-9169-x); [Biodiversity & Conservation 2020 application](https://link.springer.com/article/10.1007/s10531-020-02050-1)
- Pärtel et al. (2025, _Nature_), using plot data globally: in regions with a minimal human footprint, about 35% of suitable plant species were present locally, against under 20% in highly affected regions. — [Pärtel et al. 2025 record](https://researchers.mq.edu.au/en/publications/global-impoverishment-of-natural-vegetation-revealed-by-dark-dive/); [DarkDivNet PDF](https://iris.unipa.it/bitstream/10447/676264/6/1_DarkDivNet.pdf)
- Lewis, Szava-Kovats & Pärtel (2016, _Methods Ecol Evol_ 7: 104–113) found that dark diversity "can be successfully estimated from readily available data by exploring species co-occurrence patterns", and that it did better than species ecological-requirement (indicator value) approaches. de Bello et al. (2016) found the co-occurrence approach agreed most closely with expert estimates. — [Lewis et al. 2016, PMC4877358](https://pmc.ncbi.nlm.nih.gov/articles/PMC4877358); [Carmona et al. preprint](https://www.biorxiv.org/content/10.1101/636753v1.full-text)
- Carmona, Szava-Kovats & Pärtel ("Estimating probabilistic dark diversity based on the hypergeometric distribution", bioRxiv 636753) compare, for each species pair, observed co-occurrences against those expected at random (hypergeometric). The method outperformed Beals and Favorability "in all considered aspects" in simulations. Beals values rise monotonically with a species' regional frequency, so Beals should be preferred only for predicting future arrivals. — [bioRxiv 636753](https://www.biorxiv.org/content/10.1101/636753v1.full-text)
- The CRAN package DarkDiv implements Hypergeometric (default), RawBeals, ThresholdBeals and Favorability. Thresholded Beals needs a user-chosen cutoff. — [DarkDiv docs](https://search.r-project.org/CRAN/refmans/DarkDiv/html/DarkDiv.html)
- In a Scandinavian mountain study, plot dark diversity was 17% higher at low elevation and 31% higher in low-richness areas, and drivers were "metric-dependent". — [search result summarising the study; abstract only](https://www.biorxiv.org/content/biorxiv/early/2023/02/19/2023.02.17.528269.full.pdf)
- Karger et al. (2016, _Global Ecology and Biogeography_ 25(4): 489–501) define probabilistic species pools from species-specific probabilities of dispersal, environmental suitability and biotic interactions within a time window, avoiding binary thresholds. Lessard et al. (2016) offer a parallel phylogeny-based probabilistic approach. — [Karger et al. 2016 PDF](https://publications.goettingen-research-online.de/bitstream/2/5798/2/geb12422.pdf); [Karger 2016, Frontiers of Biogeography](https://doaj.org/article/1c25c07073344ec7a8cce1e3472eb9eb)
- Cornell & Harrison (2014, _Annu Rev Ecol Evol Syst_ 45: 651) is the standard review. A species pool is the set of species that could colonise and establish at a focal site, and it can be used to test local versus regional control of local and beta diversity. — [Wikipedia: Species pool](https://en.wikipedia.com/wiki/Species_pool); [ESA 2015 abstract](https://eco.confex.com/eco/2015/webprogram/Paper52431.html)

### Inferences

- **Hypergeometric dark diversity for a 3x3 or ring block (browser sketch).** The regional matrix is the 9 to 25 cells' species lists from GBIF facets. For each pair of species j and k, compare observed co-occurrence against hypergeometric expectation, giving a standardised association. A focal-cell probability for absent species j is the average association of j with the species present. The cost is O(S^2 x N): fine for S of a few hundred. Caveats: 9 cells is a tiny sample for co-occurrence statistics, and DarkDivNet-style studies use hundreds of plots. A wider ring (for example 5x5) or a regional baked matrix would be more stable.
- The simplest pool proxy, "species recorded in at least k of the 8 neighbours but not in the focal cell", is effectively a thresholded frequency (Beals-like) score and inherits the frequency bias Carmona et al. describe.
- Co-occurrence across under-recorded cells can be dominated by recorder co-occurrence (the same observers recording the same common taxa), not ecology. Restrict the regional matrix to well-surveyed cells (section 5).

### Gaps

- I found no published study that estimates dark diversity directly from GBIF co-occurrences at grid-cell scale. The 2025 _Nature_ work uses vegetation plots.
- The Carmona et al. hypergeometric paper's peer-reviewed venue is not confirmed here; it was cited as a preprint.

## 3. Macroecological models, stacked SDMs and spatial interpolation of richness

### Takeaway

The classic approach fits richness against environment on well-surveyed cells only and predicts the rest: a macroecological model (MEM) or regression-kriging. Stacked SDMs, done properly (summing probabilities, not thresholds), perform about as well as MEMs. Both overpredict in poor sites and underpredict in rich ones. These approaches need environmental rasters and model fitting, so they suit an offline bake more than live browser computation.

### Cited Findings

- Calabrese et al. (2014, _GEB_): the view that S-SDMs overpredict richness is "driven largely by incorrect stacking methods". Thresholding site probabilities is almost always biased. Correctly stacked S-SDMs perform very like MEMs, and both overpredict in species-poor sites and underpredict in species-rich ones, so combining them adds little. — [Calabrese et al. 2014 PDF](https://www.biometrie.uni-freiburg.de/mitarbeiter/dormann/calabrese2014globalecolbiogeogr.pdf); [Smithsonian record](https://repository.si.edu/items/e50e866a-94e7-48b5-80ae-8af0ff63335b)
- Distler et al. (North American birds): MEMs and S-SDMs had similar validated accuracies. Biber et al. found that model type contributed most of the variation in projected vertebrate richness. — [Distler et al., J Biogeogr](https://wa.audubon.org/sites/default/files/distler_et_al._jbiog.pdf); [Biber et al. 2020 J Biogeogr](https://publikationen.ub.uni-frankfurt.de/opus4/files/55385/jbi.13696.pdf)
- Alves et al. (2020, _GEB_), "Unveiling geographical gradients of species richness from scant occurrence data": regression-kriging (environment plus spatial autocorrelation) recovered a simulated richness gradient using under 0.01% of sites. Accuracy depended more on adequate effort within each sampled cell than on the number of localities, and was higher when samples were spread evenly in geographic space. — [UFG repository record](https://repositorio.bc.ufg.br/items/b3272afa-7dd6-4969-9682-1ebf866ef474)
- Plain kriging struggles with zero-heavy community data. In a tropical forest test, co-kriging was among the poorest interpolators where covariates correlated weakly with diversity. — [VLIZ 213337](https://www.vliz.be/imisdocs/publications/ocrd/213337.pdf); [Env Monit Assess 2007](https://link.springer.com/doi/10.1007/s10661-006-0885-z)
- GBIF-specific bias: in the conterminous US only 5.2% of GBIF grid cells were well surveyed, against 82.5% for systematic surveys (BBS/FFS). Uneven coverage of environmental gradients degrades richness models. — [Troia & McManamay 2016, PMC4979697](https://pmc.ncbi.nlm.nih.gov/articles/PMC4979697)
- Hughes et al. ("Sampling biases shape our view of the natural world"): only 6.74% of the globe is sampled. Common biodiversity indices do not reliably recreate richness patterns and risk conflating richness with sampling intensity. — [Dryad dataset page](https://datadryad.org/dataset/doi:10.5061/dryad.zw3r2287z)
- A European GBIF analysis found that well-surveyed areas cover barely 1% of global climate variability. — [VLIZ 390202](https://www.vliz.be/imisdocs/publications/390202.pdf)

### Inferences

- A browser-scale analogue of regression-kriging over a ring of cells: inverse-distance-weighted mean of estimated richness (for example Chao1 per cell) over well-surveyed neighbours only. This is the "spatial" half without the environmental half, so it will smear real gradients such as coast and land, or altitude.
- Neighbours used as predictors must be environmentally similar (section 5). Otherwise an IDW estimate for a mountain-top cell borrows lowland richness.

### Gaps

- My searches found no specific 2018–2026 GBIF-trained random forest or boosted richness-gap model. One likely exists, but I did not confirm a citation.
- I did not get the full-text error metrics for Alves et al. 2020.

## 4. Spatially explicit and multi-site estimators: occupancy-detection, sparta, Frescalo

### Takeaway

For opportunistic records, the main families are (a) Bayesian occupancy-detection models that use visits and list length as effort (Isaac et al. 2014; Outhwaite et al. 2019; the sparta R package), (b) Frescalo (Hill 2012), which corrects each cell's effort from benchmark species in a similarity-weighted neighbourhood, and (c) multi-species occupancy models (MSOMs) with data augmentation, which estimate never-detected species. Frescalo is closest to the "borrow from neighbours" idea and is the one with a plausible lightweight browser analogue. Occupancy models need visit-level data and MCMC.

### Cited Findings

- Isaac et al. (2014, _Methods Ecol Evol_), "Statistics for citizen science", popularised list length (species per visit) as a proxy for recorder effort, to separate non-detection from absence in occupancy-detection models. — [Isaac et al. 2014 (CORE)](https://core.ac.uk/download/33450502.pdf); [NORA 508444](https://nora.nerc.ac.uk/id/eprint/508444/); [Rapacciuolo et al. citing it, PMC5362231](https://pmc.ncbi.nlm.nih.gov/articles/PMC5362231)
- Outhwaite et al. (2019, _Scientific Data_) fitted per-species Bayesian occupancy models to 24,118,549 records from 29 recording schemes, giving annual occupancy for 5,293 UK species in 31 groups (1970–2015) at 1 km resolution. — [Outhwaite et al. 2019](https://link.springer.com/10.1038/s41597-019-0269-1); [BRC record](https://www.brc.ac.uk/bibcite/reference/487)
- Frescalo (Hill 2012, _Methods Ecol Evol_ 3: 195–205), "Local frequency as a key to interpreting species occurrence data when recording effort is not known". It uses each cell's neighbourhood, defined by distance and (in Hill's version) plant-community similarity, to estimate local species frequencies. It then uses "benchmark" species in each period to index site-level recording effort. A Dutch implementation adds abiotic similarity. It is designed for coarse scales (for example multi-year, 100 km2). — [Frescalo method notes](https://estopinj.github.io/dam/contents/methods/detection/preliminary_data_correction/frescalo); [NORA 541759](https://nora.nerc.ac.uk/id/eprint/541759/1/N541759JA.pdf); [BLWG report](https://natuurtijdschriften.nl/pub/1021750/BLWGRapport15.pdf)
- Recent work: Goury et al. (2025) give a practical guide to Frescalo, and Pescott argues that Frescalo and occupancy-detection rest on the same statistical principles. — [EcoEvoRxiv 9152](https://ecoevorxiv.org/repository/object/9152/download/18994)
- MSOMs (Dorazio & Royle 2005; Dorazio et al. 2006) express site richness as the sum of species-level occurrence indicators. Data augmentation adds all-zero pseudospecies to estimate species never detected. Guillera-Arroita, Kéry & Lahoz-Monfort (2019) found total-richness estimates sensitive to model structure and often uncertain. MSOMs were developed for fairly homogeneous areas. — [Guillera-Arroita et al. 2019, PMC6362448](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6362448/); [Dorazio et al. 2006](https://www.uvm.edu/~tdonovan/Occupancy%20Exercises/Exercise15/Dorazio_et_al_2006.pdf); [flocker vignette](https://www.stats.bris.ac.uk/R/web/packages/flocker/vignettes/augmented_models.html)

### Inferences

- **Frescalo-lite for a ring (browser sketch).** Neighbourhood = focal cell plus ring, optionally weighted by similarity of species lists. For each species, estimate its neighbourhood frequency f_j (share of neighbour cells where it is recorded, weighted). Expected focal richness is then the sum of f_j over the neighbourhood pool, and the focal cell's "sampling effort index" is observed / expected. Species with high f_j that are absent from the focal cell are the "probably present but unrecorded" list. Real Frescalo also rescales f_j by each neighbour's own effort, using an iterative fit and a benchmark-species step. That matters when neighbours themselves are under-recorded.
- Occupancy-detection (sparta and similar) needs visit identity (date x location x recorder). GBIF facets do not give this directly. One could proxy visits with eventDate x cell facets, but that would be a server-side job, not a facet-count job.

### Gaps

- I did not retrieve Frescalo's exact equations (the iterative f_j rescaling to a target mean of about 0.27 benchmark is often cited, but I did not confirm it here, so it is omitted).
- I found no multi-site Chao estimator paper in these searches. iNEXT.beta3D (section 1) is the nearest equivalent.

## 5. Zero-record groups, and which neighbours to trust

### Takeaway

Three recurring rules: (1) judge effort per reference taxonomic group, not overall, because zero birds or bees in a cell usually means no recorders of that group (Ruete 2015 ignorance scores); (2) use only "well-surveyed" cells, defined by a flat accumulation curve or a completeness threshold (KnowBR), as training or reference neighbours; (3) weight neighbours by distance and by environmental or community similarity (Frescalo).

### Cited Findings

- Ruete (2015, _Biodiversity Data Journal_), ignorance maps: a reference taxonomic group recorded with similar methods shares a sampling bias, so its total records in a cell are a surrogate for effort. Absence of records for a group more likely reflects a lack of observers than true absence. Scores are scaled 0–1. Won the 2016 GBIF Ebbe Nielsen Challenge. — [Ruete 2015, PMC4549634](https://pmc.ncbi.nlm.nih.gov/articles/PMC4549634); [GBIF news](https://tools.gbif.org/news/82914)
- Mair & Ruete (2016) applied ignorance scores to 13 Swedish reference groups and found that the geographic drivers of effort varied substantially by group. Correia et al. (2019, Caatinga) found high ignorance across most cells for all groups except plants. — [Mair & Ruete 2016, PMC4731209](https://pmc.ncbi.nlm.nih.gov/articles/PMC4731209); [GBIF data-use: Caatinga](https://www.gbif.org/data-use/12bdsqxopJZQ1SQKBsJBTx/assessing-sampling-effort-in-the-caatinga-using-ignorance-scores)
- KnowBR (Lobo et al. 2018, _Ecological Indicators_ 91: 241–248) builds species accumulation curves against database records per cell, and computes completeness as observed / asymptote-predicted richness. It uses the slope of the curve end and the records-per-species ratio to flag well-surveyed cells. The default curve uses the Ugland et al. (2003) "exact" estimator. CRAN v2.2 (2023) supports cells of 1–60 arc-minutes. — [KnowBR CRAN docs](https://cran.r-project.org/web/packages/KnowBR/refman/KnowBR.html); [Lobo et al. 2019 Ecol Ind](https://digitum.um.es/digitum/bitstream/10201/149482/1/Lobo%20etal%202019%20Ecol_Ind.pdf)
- KnowBR use on GBIF bees: the "well surveyed" threshold was a slope of 1 new species per 100 records, met in under 1% of cells. — [GBIF data-use: KnowBR](https://www.gbif.org/es/data-use/2W7iyY5stRuAnh1uwpWPqe/knowbr)
- Frescalo neighbourhoods are defined by physical distance plus plant-community similarity (Hill), or plus abiotic similarity (Dutch version). — [Frescalo notes](https://estopinj.github.io/dam/contents/methods/detection/preliminary_data_correction/frescalo); [BLWG report](https://natuurtijdschriften.nl/pub/1021750/BLWGRapport15.pdf)
- Regression-kriging accuracy depends more on effort within each sampled cell being adequate than on the number of cells, which argues for training only on well-surveyed cells. — [Alves et al. 2020](https://repositorio.bc.ufg.br/items/b3272afa-7dd6-4969-9682-1ebf866ef474)

### Inferences

- For a group (for example Lepidoptera) with zero records in the focal cell: if the cell's other groups are well recorded but this one is not, treat it as "not surveyed for this group", not as "zero richness". The ignorance score for that group is then about 1.
- A neighbour-trust filter computable from facets: keep a neighbour only if its records/species ratio, or a Chao1-based completeness (S_obs/Chao1), passes a threshold. Weight survivors by 1/distance times the Jaccard similarity with the focal cell's recorded list. Similarity on a near-empty focal list is unreliable, so fall back to distance only below some minimum.

### Gaps

- I found no consensus completeness threshold. Studies use 70–90% or slope criteria; the 1-per-100-records bee figure is one example.

## 6. Lightweight approaches feasible from aggregate per-cell species x count data for a 3x3 or ring

### Takeaway

From GBIF facet counts (species keys with record counts per cell, plus totals per higher taxon), these are all computable in milliseconds client-side: per-cell completeness (Chao1 from singletons and doubletons, records/species ratio, accumulation slope); ignorance scores per reference group; neighbourhood pool and expected richness (Frescalo-lite); hypergeometric or Beals co-occurrence probabilities for missing species; and incidence-based alpha/beta/gamma for the block. Full occupancy models, MSOMs, regression-kriging with environmental covariates and S-SDMs need offline computation.

### Cited Findings

- Completeness = observed / expected richness, with expected richness from occurrence frequencies, is the standard per-cell measure. — [Troia & McManamay 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4979697)
- Accumulation-curve slope near zero indicates richness is close to its asymptote for the available records. — [GBIF data-use: KnowBR](https://www.gbif.org/es/data-use/2W7iyY5stRuAnh1uwpWPqe/knowbr)
- Ignorance scores need only simple occurrence data (records per reference group per cell). — [Ruete 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4549634); [SLU news](https://slu.se/en/ew-news/2016/10/alejandro-ruete-far-pris-for-verktyg-som-visar-var-data-om-arter-saknas)
- Hypergeometric dark diversity needs only a species x site incidence matrix. — [DarkDiv docs](https://search.r-project.org/CRAN/refmans/DarkDiv/html/DarkDiv.html); [Carmona et al.](https://www.biorxiv.org/content/10.1101/636753v1.full-text)
- Co-occurrence-based dark diversity outperformed habitat-requirement approaches in empirical tests. — [Lewis et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4877358)

### Inferences

A suggested pipeline for one focal cell plus 8 (or 24) neighbours, all from facet data. This is my synthesis, not a published method.

1. **Effort and completeness per cell**: n = records, S = species, f1 and f2 = species with exactly 1 or 2 records. Chao1 ≈ S + f1^2/(2 f2), with a bias-corrected form when f2 = 0. Completeness C = S/Chao1. Records are not individuals, so present this as indicative.
2. **Reference-group ignorance**: per higher taxon (class or order facet), records in cell → score = 1 − n/(n + half-saturation constant). Flags groups that are effectively unsurveyed.
3. **Trusted neighbours**: those with C above a threshold (for example 0.7) and above a minimum record count. Weight by distance times Jaccard similarity.
4. **Neighbourhood pool and expected richness**: pool = union of trusted neighbours' species. For each species, weighted frequency f_j. Expected focal richness E = Σ f_j (Frescalo-lite). Expected missing list = species with high f_j not recorded in the focal cell. Optionally rank them by hypergeometric association with the focal cell's recorded species.
5. **Classify**: low C and large E − S suggests under-recorded. High C and S well below E suggests a genuinely poorer or different cell (check turnover: high beta with neighbours plus high C points to a genuinely different habitat).
6. **Report** a community completeness index ln(S/(E − S)) or simply S/E, with a range rather than a single number.

Caveats to carry into the report: 9 cells give noisy co-occurrence statistics. A habitat edge inside the ring (coast, altitude, urban) breaks the neighbour assumption. Expected-from-neighbours inherits the neighbours' recording biases toward conspicuous taxa. GBIF facets cap the number of species returned per request, so large pools need paging.

### Gaps

- I found no published validation of any lightweight neighbour-only estimator against systematic survey truth at GBIF grid scales.
- I did not check GBIF facet limits or paging in these searches. They belong to the API-focused research thread.
