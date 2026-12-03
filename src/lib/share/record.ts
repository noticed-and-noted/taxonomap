/** The share image's record panel: the record open in Explore's list, shown where the top species would be. */
import { capitalise } from '~/lib/format';
import type { Occurrence } from '~/lib/gbif';
import { accuracy, recordDate, recordRecorders, recordScientificName, typeLabel } from '~/lib/record-fields';
import type { SharePhoto } from './topSpecies';

/** One line of the record's details, under a small label. */
export interface RecordDetail {
  label: string;
  value: string;
}

export interface ShareRecord {
  name: string;
  /** It has no common name, so `name` is the scientific one. */
  isScientific: boolean;
  /** The scientific name, under a common name. */
  scientificName?: string | undefined;
  photo: SharePhoto | null;
  details: RecordDetail[];
}

const UNNAMED = 'Unnamed record';

/**
 * What the panel says about a record: its names, its first photo and the details its list shows.
 * @param commonName The species' common name, when it has one.
 */
export function shareRecord(occurrence: Occurrence, commonName: string | undefined, photo: SharePhoto | null) {
  const scientificName = recordScientificName(occurrence) ?? UNNAMED;
  const details: RecordDetail[] = [
    { label: 'Date', value: recordDate(occurrence) ?? '' },
    { label: 'Type', value: typeLabel(occurrence) },
    { label: 'Recorded by', value: recordRecorders(occurrence).join(', ') },
    { label: 'Accuracy', value: accuracy(occurrence) },
    { label: 'Source', value: occurrence.datasetName ?? occurrence.publisher ?? '' },
  ].filter((detail) => detail.value);
  const names = commonName
    ? { name: capitalise(commonName), isScientific: false, scientificName }
    : { name: scientificName, isScientific: true };
  return { ...names, photo, details } satisfies ShareRecord;
}
