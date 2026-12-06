# Introduced and invasive species data

Where each species has been introduced, and where it is invasive, matched once to GBIF backbone keys and kept in the repo. Like the migration table beside it, it isn't fetched or baked: the app reads `griis.json` as a static file, loaded on first use (`src/lib/species/introduced.ts`), for the species page's introduced range, the marks in Analyse's country table and the picker's Introduced and Invasive tags.

| File                | Holds                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `griis.json`        | The lookup the app uses: GBIF taxon key → `[introduced countries, invasive countries]`    |
| `griis-matches.csv` | Where each key came from: every name in the sources and the GBIF key it matched (or none) |

Countries are ISO 3166 alpha-2 codes, space-separated and sorted. Every invasive country is also an introduced one. A species GRIIS doesn't list has no entry.

## Where it came from

- **Dataset**: Pagad, S. et al. (2022) _Country Compendium of the Global Register of Introduced and Invasive Species_, version 1.0, Zenodo, https://doi.org/10.5281/zenodo.6348164 (described in _Scientific Data_, https://doi.org/10.1038/s41597-022-01514-z). CC BY 4.0: the species page and the Analyse picker credit it, with the newer lists below (190 of them CC BY 4.0, 3 CC0).
- **What it holds**: the alien species checklists of 196 countries, one row per species per country. `isInvasive` is `INVASIVE` where the country has evidence the species harms biodiversity, or it is widespread, spreading fast or abundant.
- **Newer lists**: the 193 GRIIS checklists ISSG has updated on GBIF since the compendium (last changed after 2022-03-12, as of 2026-12-06), each from its Darwin Core archive. They only add: a country or an invasive flag a newer list gives is added, and nothing the compendium says is removed, as some newer lists cover only part of a country or a stretch of sea (the North Sea and Wadden Sea lists, and a Netherlands list of 376 species against the compendium's 2,789). Their layouts differ, so a row counts as introduced when `establishmentMeans` is `introduced…` or `alien` (any case), and as invasive when the species profile's `isInvasive` is `invasive` or `TRUE` or `degreeOfEstablishment` contains "invasive" (the USGS lists for the US).
- **Rows kept**: in the compendium, `establishmentMeans` of `ALIEN`. Rows marked `NATIVE|ALIEN` (native in part of the country) or `CRYPTOGENIC|UNCERTAIN` (origin unknown) are dropped, and so are names at genus rank.
- **Countries**: codes GBIF doesn't know as a country (`IC`, the Canary Islands) are dropped.
- **Matching**: each name (with its author) went through GBIF's `species/match` once (strict), keeping exact or fuzzy matches at 90% confidence or more, at species, subspecies, variety or form rank, and storing the accepted key, so an old name (_Fallopia japonica_) merges into its current one (_Reynoutria japonica_).

## Gaps

- Countries whose list hasn't been updated since the compendium are as they were in March 2022. A flag the newer lists drop stays, as the merge only adds.
- A country lists a species only once someone has assessed it there, so "Introduced" without "Invasive" can mean not yet assessed.

## Redoing it

Download `GRIIS - Country Compendium V1_0.csv` from the record above. List ISSG's datasets (`https://api.gbif.org/v1/organization/cdef28b1-db4e-4c58-aa71-3c5238c2d0b5/publishedDataset`), keep the GRIIS checklists changed since 2022-03-12, and download each one's `DWC_ARCHIVE` endpoint (most are on `cloud.gbif.org` or `ipt.gbif.us`; Belgium's is on `ipt.inbo.be`). Match each distinct name not already in `griis-matches.csv` with `https://api.gbif.org/v1/species/match?strict=true&name=…` under the rules above. Then collect each matched key's country codes, and its invasive ones, from the compendium's kept rows and every newer list's introduced rows, into the two lists.

Nothing a visitor does is sent to GRIIS, Zenodo or the checklists' hosts; they and GBIF's matcher were called once, while preparing the file.
