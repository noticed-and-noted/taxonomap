/** How one record reads in Dots' panel: its facts, and the page it came from. */
import { distance } from '~/lib/format';
import type { Occurrence } from '~/lib/gbif';
import { recordDateInWords, recordRecorders } from '~/lib/record-fields';
import { whereabouts } from './dotPlace';

/** One fact of a record. */
export interface RecordFact {
  label: string;
  value: string;
  detail?: string | undefined;
}

const INATURALIST_HOST = 'www.inaturalist.org';

/** How exact the record's place is, in words; undefined when its source doesn't say. */
export function accuracyText({ coordinateUncertaintyInMeters: metres }: Occurrence): string | undefined {
  return metres ? `Accurate to ${distance(metres)}` : undefined;
}

/** The record's facts, leaving out those it lacks. */
export function recordFacts(occurrence: Occurrence): RecordFact[] {
  const facts: { label: string; value: string | undefined; detail?: string | undefined }[] = [
    { label: 'Seen', value: recordDateInWords(occurrence) },
    { label: 'By', value: recordRecorders(occurrence).join(', ') },
    { label: 'Where', value: whereabouts(occurrence), detail: accuracyText(occurrence) },
    { label: 'Source', value: occurrence.datasetName ?? occurrence.publisher },
  ];
  return facts.flatMap(({ value, ...fact }) => (value ? [{ ...fact, value }] : []));
}

/** The record's own page: at its source when the source gives a web address, else at GBIF. */
export function recordPage({ key, references }: Occurrence): { href: string; label: string } {
  const gbifPage = { href: `https://www.gbif.org/occurrence/${key}`, label: 'View on GBIF' };
  if (!references || !URL.canParse(references)) return gbifPage;
  const { protocol, hostname, href } = new URL(references);
  // The address is the source's own text: only a secure web page is worth a link.
  if (protocol !== 'https:') return gbifPage;
  return { href, label: hostname === INATURALIST_HOST ? 'View on iNaturalist' : 'View at its source' };
}
