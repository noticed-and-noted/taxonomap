/** What the layers panel calls each layer, and which it offers to add. */
import { groupOf, groupRef, type GroupCatalogue } from '~/lib/richness/catalogue';
import { nameOf, searchGroups } from '~/lib/richness/groupSearch';
import { subjectName, type LayerSubject, type MapLayer } from './layers';

const RECORDS_TITLE = 'Records';

/** A group's name; until the catalogue is in, the scientific one a link gives it. */
export function groupTitleIn(catalogue: GroupCatalogue | undefined, reference: string | null): string {
  if (!catalogue) return reference?.split('.')[0] ?? 'All life';
  return nameOf(catalogue.table, catalogue.names, groupOf(catalogue.table, reference)).title;
}

/** A layer's name. */
export function layerTitle(catalogue: GroupCatalogue | undefined, subject: LayerSubject): string {
  return subject.kind === 'records' ? RECORDS_TITLE : groupTitleIn(catalogue, subject.group);
}

/** A layer that can be added. */
export interface OfferedLayer {
  subject: LayerSubject;
  title: string;
}

/** The familiar groups, and the records, that aren't layers yet. */
export function offeredLayers(catalogue: GroupCatalogue, layers: readonly MapLayer[]): OfferedLayer[] {
  const { table, names } = catalogue;
  const groups = searchGroups(table, names, '').map(({ group, title }): OfferedLayer => ({
    subject: { kind: 'recorded', group: groupRef(table, group) },
    title,
  }));
  const shown = new Set(layers.map(({ subject }) => subjectName(subject)));
  const offered: OfferedLayer[] = [...groups, { subject: { kind: 'records' }, title: 'Number of records' }];
  return offered.filter(({ subject }) => !shown.has(subjectName(subject)));
}
