/**
 * The citizen science datasets Analyse and Explore's How filter can narrow to. GBIF doesn't mark a record or dataset as citizen science, so
 * this is a hand-picked list of the big platforms where the public record what they see; together they hold about
 * 2 billion records (eBird alone 1.7 billion). Keys checked against GBIF's dataset API.
 */
export const CITIZEN_SCIENCE_DATASETS = [
  { key: '4fa7b334-ce0d-4e88-aaae-2e0c138d049e', name: 'eBird' },
  { key: '50c9509d-22c7-4a22-a47d-8c48425ef4a7', name: 'iNaturalist' },
  { key: '8a863029-f435-446a-821e-275f4f641165', name: 'Observation.org' },
  { key: '6ac3f774-d9fb-4796-b3e9-92bf6c81c084', name: 'naturgucker' },
  { key: '7a3679ef-5582-4aaa-81f0-8c2545cafc81', name: 'Pl@ntNet' },
  { key: '7ebef267-9d72-4c21-a276-cc84281a8590', name: 'NatureMapr' },
  { key: 'cd7553aa-08aa-463e-bae3-aedd989b370a', name: 'iSpot' },
] as const;

/** The datasets' GBIF keys, for a filter. */
export const CITIZEN_SCIENCE_KEYS: readonly string[] = CITIZEN_SCIENCE_DATASETS.map((dataset) => dataset.key);

/** The platforms by name, for hints ("eBird, iNaturalist … and iSpot"). */
export const CITIZEN_SCIENCE_NAMES = CITIZEN_SCIENCE_DATASETS.map((dataset) => dataset.name)
  .join(', ')
  .replace(/, ([^,]*)$/, ' and $1');
