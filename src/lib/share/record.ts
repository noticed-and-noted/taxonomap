/** The share image's record panel: the record open in Explore's list, shown where the top species would be. */
import { capitalise } from '~/lib/format';
import type { Occurrence } from '~/lib/gbif';
import { accuracy, recordDateInWords, recordRecorders, recordScientificName, typeLabel } from '~/lib/record-fields';
import type { PhotoFocus, SharePhoto } from './topSpecies';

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

/** The record with its photo cropped at `focus`, as the viewer framed it. */
export function withPhotoFocus(record: ShareRecord, focus: PhotoFocus): ShareRecord {
  return record.photo ? { ...record, photo: { ...record.photo, focus } } : record;
}

/** What the panel names a record by, beside the record itself and its photo. */
export interface RecordNames {
  /** The species' common name, when it has one. */
  commonName?: string | undefined;
  /** The publishing organisation's name, looked up from its key. */
  publisher?: string | undefined;
}

/** What the panel says about a record: its names, its first photo and the details its list shows. */
export function shareRecord(occurrence: Occurrence, { commonName, publisher }: RecordNames, photo: SharePhoto | null) {
  const scientificName = recordScientificName(occurrence) ?? UNNAMED;
  // Accuracy only for observations, as the record view: a specimen's uncertainty is the collector's, not a sighting's.
  const isObservation = occurrence.basisOfRecord === 'HUMAN_OBSERVATION';
  const details: RecordDetail[] = [
    { label: 'Date', value: recordDateInWords(occurrence) ?? '' },
    { label: 'Type', value: typeLabel(occurrence) },
    { label: 'Recorded by', value: recordRecorders(occurrence).join(', ') },
    { label: 'Accuracy', value: isObservation ? accuracy(occurrence) : '' },
    { label: 'Publisher', value: publisher ?? '' },
    { label: 'Source', value: occurrence.datasetName ?? occurrence.publisher ?? '' },
  ].filter((detail) => detail.value);
  const names = commonName
    ? { name: capitalise(commonName), isScientific: false, scientificName }
    : { name: scientificName, isScientific: true };
  return { ...names, photo, details } satisfies ShareRecord;
}
