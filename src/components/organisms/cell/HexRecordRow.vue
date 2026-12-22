<script setup lang="ts">
/**
 * One record's row in the cell's record list: photo, name, date and type code. Clicking it
 * toggles the details row below. Expanded, the photo moves into the details and the name
 * takes its column. `palette` gives the results panel's look: rounded rows with no rules between them
 * and a short date (the full one on hover). While a record is open (`hasMenuColumn`) every row gains a narrow last cell,
 * which holds the open record's "more" button (see `HexRecordMenuSheet`) and stays empty on the others.
 */
import type { StyleValue } from 'vue';
import NameSkeleton from '~/components/molecules/NameSkeleton.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import RowMenuToggle from '~/components/molecules/RowMenuToggle.vue';
import ThumbImage from '~/components/atoms/ThumbImage.vue';
import type { Occurrence, UsableImage } from '~/lib/gbif';
import { initials } from '~/lib/format';
import {
  recordDate,
  recordDateInWords,
  recordDateTime,
  recordScientificName,
  recordShortDate,
  typeCode,
  typeLabel,
} from '~/lib/record-fields';

/** The year the short dates are measured against. */
const THIS_YEAR = new Date().getFullYear();

defineProps<{
  occurrence: Occurrence;
  isExpanded: boolean;
  /** The id of the details row this row's button controls. */
  detailsId: string;
  /** The record's first photo that hasn't failed to load. */
  photo?: UsableImage | undefined;
  /** Whether the photo has loaded at some size, so its skeleton can go. */
  isPhotoLoaded: boolean;
  /** The species' common name, when known; the scientific name shows beneath it. */
  commonName?: string | undefined;
  /** The record's display name: its common name, else its scientific name. */
  name: string;
  /** Whether the common name is still being looked up: a skeleton holds its place above the scientific name. */
  isNamePending?: boolean;
  /** View-transition names for the photo and name while the row opens or closes. */
  photoStyle?: StyleValue | undefined;
  nameStyle?: StyleValue | undefined;
  /** View-transition name for the scientific name while it takes the place of a name that never came. */
  scientificNameStyle?: StyleValue | undefined;
  /** The results panel's look (see the file comment). */
  palette?: boolean;
  /** Whether the list has a last cell for the open record's menu button. */
  hasMenuColumn?: boolean;
  /** Whether the open record's menu is open. */
  isMenuOpen?: boolean;
}>();
const emit = defineEmits<{
  toggle: [];
  'toggle-menu': [];
  'photo-loaded': [photo: UsableImage];
  'photo-broken': [photo: UsableImage];
}>();
</script>

<template>
  <tr
    :data-record="occurrence.key"
    class="record cursor-pointer"
    :class="palette ? ['palette', { 'is-open': isExpanded }] : 'border-b border-border hover:bg-surface-2'"
    :data-type="occurrence.basisOfRecord"
    @click="emit('toggle')"
  >
    <td v-if="!isExpanded" :class="palette ? 'py-1.25 pl-2.5 pr-2.5' : 'py-1.5 pl-4 pr-2'">
      <span
        class="relative block size-8 overflow-hidden bg-photo"
        :class="palette ? 'rounded-md' : 'rounded-sm'"
        :style="photoStyle"
      >
        <template v-if="photo">
          <SkeletonBlock v-if="!isPhotoLoaded" class="absolute inset-0" height="100%" rounded="sm" aria-hidden="true" />
          <ThumbImage
            :image="photo"
            size="200x"
            class="relative size-full object-cover"
            @loaded="emit('photo-loaded', photo)"
            @broken="emit('photo-broken', photo)"
          />
        </template>
        <span v-else class="grid size-full place-items-center font-display text-xs text-subtle">
          {{ initials(name) }}
        </span>
      </span>
    </td>
    <td
      :colspan="isExpanded ? 2 : 1"
      :class="[
        palette ? 'py-1.25 pr-2.5' : 'py-1.5 pr-2',
        { 'pl-4': isExpanded && !palette, 'pl-2.5': isExpanded && palette },
      ]"
    >
      <!-- Two lines' height (h-9) so the row doesn't grow when a common name arrives. -->
      <button
        type="button"
        class="flex h-9 w-full min-w-0 cursor-pointer items-center text-left"
        :aria-expanded="isExpanded"
        :aria-controls="detailsId"
        @click.stop="emit('toggle')"
      >
        <span class="inline-block max-w-full align-top" :style="nameStyle">
          <span v-if="isNamePending" class="block"><NameSkeleton /></span>
          <span v-else-if="commonName" class="block truncate">{{ commonName }}</span>
          <span v-else class="sci-name block truncate" :style="scientificNameStyle">{{ name }}</span>
          <span
            v-if="(commonName || isNamePending) && recordScientificName(occurrence)"
            class="sci-name block truncate text-xs"
            :class="palette ? 'text-subtle' : 'text-muted'"
            :style="isNamePending ? scientificNameStyle : undefined"
            >{{ recordScientificName(occurrence) }}</span
          >
        </span>
      </button>
    </td>
    <td v-if="palette" class="py-1.25 pr-2 text-right text-xs text-subtle tabular-nums">
      <span
        v-if="recordShortDate(occurrence, THIS_YEAR)"
        class="tip"
        tabindex="0"
        :data-tip="recordDateTime(occurrence) ?? recordDateInWords(occurrence)"
        :aria-label="recordDateInWords(occurrence)"
        >{{ recordShortDate(occurrence, THIS_YEAR) }}</span
      >
      <template v-else>—</template>
    </td>
    <td v-else class="py-1.5 pr-2 text-right text-xs tabular-nums">
      <span
        v-if="recordDateTime(occurrence)"
        class="tip"
        tabindex="0"
        :data-tip="recordDateTime(occurrence)"
        :aria-label="recordDateTime(occurrence)"
        >{{ recordDate(occurrence) }}</span
      >
      <template v-else>{{ recordDate(occurrence) ?? '—' }}</template>
    </td>
    <td class="text-center" :class="palette ? 'py-1.25 pr-2.5' : 'py-1.5 pr-4'">
      <span class="type-code" tabindex="0" :data-tip="typeLabel(occurrence)" :aria-label="typeLabel(occurrence)">{{
        typeCode(occurrence)
      }}</span>
    </td>
    <td v-if="hasMenuColumn" :class="palette ? 'py-1.25 pr-0.5' : 'py-1.5 pr-0.5'">
      <RowMenuToggle
        v-if="isExpanded"
        class="ml-auto"
        :label="`Actions for ${name}`"
        :is-open="isMenuOpen"
        @click.stop="emit('toggle-menu')"
      />
    </td>
  </tr>
</template>

<style scoped>
/* The open row's details already mark which record has focus, so its name needs no ring as well. */
.record button[aria-expanded='true']:focus-visible {
  outline: none;
}
/* Type colours: ≥4.5:1 on the code's tint in each theme, on an open or hovered row too. */
.record {
  --type: var(--text-muted);
  --type-tint: 16%;
}
:root[data-theme='light'] .record {
  --type-tint: 8%;
}
.record[data-type='HUMAN_OBSERVATION'] {
  --type: #5dcaa5;
}
.record[data-type='FOSSIL_SPECIMEN'] {
  --type: #f0997b;
}
.record[data-type='PRESERVED_SPECIMEN'],
.record[data-type='LIVING_SPECIMEN'] {
  --type: #afa9ec;
}
.record[data-type='MACHINE_OBSERVATION'] {
  --type: #b4b2a9;
}
.record[data-type='MATERIAL_SAMPLE'],
.record[data-type='MATERIAL_CITATION'] {
  --type: #85b7eb;
}
:root[data-theme='light'] .record[data-type='HUMAN_OBSERVATION'] {
  --type: #0f6e56;
}
:root[data-theme='light'] .record[data-type='FOSSIL_SPECIMEN'] {
  --type: #993c1d;
}
:root[data-theme='light'] .record[data-type='PRESERVED_SPECIMEN'],
:root[data-theme='light'] .record[data-type='LIVING_SPECIMEN'] {
  --type: #534ab7;
}
:root[data-theme='light'] .record[data-type='MACHINE_OBSERVATION'] {
  --type: #5f5e5a;
}
:root[data-theme='light'] .record[data-type='MATERIAL_SAMPLE'],
:root[data-theme='light'] .record[data-type='MATERIAL_CITATION'] {
  --type: #185fa5;
}
.tip {
  position: relative;
}
/* Rounded rows: the table is border-separate in this look, so the end cells carry the corners and the fill. A
   transparent bottom border the fill stops short of parts the rows by 2px yet keeps the hover unbroken; an open row
   has none, joining its details row. It runs square to the panel's edges, over the list's side padding. */
.record.palette > td {
  border-bottom: 2px solid transparent;
  background-clip: padding-box;
}
.record.palette:hover > td,
.record.palette.is-open > td {
  background-color: var(--surface-2);
}
.record.palette.is-open > td {
  border-bottom-width: 0;
}
.record.palette > td:first-child {
  border-radius: var(--radius) 0 0 var(--radius);
}
.record.palette > td:last-child {
  border-radius: 0 var(--radius) var(--radius) 0;
}
.record.palette.is-open > td {
  border-radius: 0;
}
.record.palette.is-open > td:first-child {
  box-shadow: calc(-1 * var(--list-inset)) 0 0 var(--surface-2);
}
.record.palette.is-open > td:last-child {
  box-shadow: var(--list-inset) 0 0 var(--surface-2);
}
.type-code {
  position: relative;
  display: inline-block;
  padding: 0.0625rem 0.25rem;
  border-radius: var(--radius-sm);
  font-size: 0.6875rem;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: var(--type);
  background: color-mix(in srgb, var(--type) var(--type-tint), transparent);
}
/* Tooltip to the left, so the scroll box never clips it above or below. Hover devices only: on touch
   it is never seen, and its hidden box sits over the list's scroll surface. */
@media (hover: hover) {
  .type-code::after,
  .tip::after {
    content: attr(data-tip);
    position: absolute;
    right: calc(100% + 0.375rem);
    top: 50%;
    translate: 0 -50%;
    z-index: 2;
    padding: 0.125rem 0.375rem;
    border-radius: var(--radius-sm);
    background: var(--text);
    color: var(--bg);
    font-weight: 400;
    letter-spacing: 0;
    white-space: nowrap;
    pointer-events: none;
    opacity: 0;
    transition: opacity 120ms;
  }
  .type-code:hover::after,
  .type-code:focus-visible::after,
  .tip:hover::after,
  .tip:focus-visible::after {
    opacity: 1;
  }
}
</style>
