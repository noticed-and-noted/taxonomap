<script setup lang="ts">
/**
 * One species as a playing card: its photo, its group, and its score in each contest, with the one being fought over
 * picked out. Holds no controls of its own, so a hand can wrap it in a button.
 */
import { computed } from 'vue';
import DotTag from '~/components/atoms/DotTag.vue';
import PathIcon from '~/components/atoms/PathIcon.vue';
import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import { compact, full, pluralise } from '~/lib/format';
import { CONTEST_IDS, CONTESTS, type Card, type ContestId } from '~/lib/turf-war/cards';
import { type Face, faceName } from '~/lib/turf-war/faces';
import { GROUPS } from '~/lib/turf-war/groups';

const props = defineProps<{
  card: Card;
  face: Face | undefined;
  isPhotoPending: boolean;
  /** The contest being fought over, whose score is picked out. */
  contest?: ContestId | undefined;
}>();

const group = computed(() => GROUPS[props.card.group]);
const name = computed(() => (props.face ? faceName(props.face) : 'Looking up its name…'));

/** What the scores come from, in a line. */
const factLine = computed(() => {
  const { localRecords, worldRecords, monthsSeen, firstYear } = props.card.facts;
  return [
    `${full(localRecords)} ${pluralise(localRecords, 'record')} here`,
    `${compact(worldRecords)} worldwide`,
    `seen in ${monthsSeen} ${pluralise(monthsSeen, 'month')}`,
    ...(firstYear === null ? [] : [`since ${firstYear}`]),
  ].join(' · ');
});
</script>

<template>
  <span class="turf-card">
    <span class="photo">
      <SpeciesThumb :image="face?.image" :pending="isPhotoPending" :name="name" size="400x" class="size-full" />
      <DotTag class="group-tag"><PathIcon :path="group.icon" class="size-3.5" />{{ group.label }}</DotTag>
    </span>
    <span class="body">
      <span class="name">{{ name }}</span>
      <span class="sci-name latin">{{ face?.commonName ? face.scientificName : '' }}</span>
      <span class="scores">
        <span v-for="id in CONTEST_IDS" :key="id" class="score" :class="{ contested: id === contest }">
          <span class="truncate">{{ CONTESTS[id].label }}</span>
          <span class="bar" aria-hidden="true"><span :style="{ width: `${card.scores[id]}%` }"></span></span>
          <span class="value">{{ card.scores[id] }}</span>
        </span>
      </span>
      <span class="facts">{{ factLine }}</span>
    </span>
  </span>
</template>

<style scoped>
.turf-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  text-align: left;
}

.photo {
  position: relative;
  display: block;
  aspect-ratio: 4 / 3;
  overflow: hidden;
}

.photo > :deep(:first-child) {
  /* Out of the flow, or a tall photo would stretch the frame. */
  position: absolute;
  inset: 0;
  border-radius: 0;
}

.group-tag {
  position: absolute;
  bottom: 0.375rem;
  left: 0.375rem;
  color: var(--text);
}

.body {
  display: flex;
  flex: 1;
  flex-direction: column;
  padding: 0.5rem 0.625rem 0.625rem;
}

.name {
  font-family: var(--font-serif);
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.latin {
  min-height: 1.125rem;
  color: var(--text-muted);
  font-size: 0.75rem;
}

.scores {
  display: grid;
  gap: 0.125rem;
  margin-top: 0.375rem;
}

.score {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 2.25rem 1.5rem;
  align-items: center;
  gap: 0.375rem;
  padding: 0.125rem 0.25rem;
  border-radius: var(--radius-sm);
  color: var(--text-muted);
  font-size: 0.75rem;
}

.score.contested {
  background: var(--accent-soft);
  color: var(--text);
  font-weight: 600;
}

.bar {
  height: 0.25rem;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
}

.bar > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--ramp-4);
}

.value {
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.facts {
  margin-top: auto;
  padding-top: 0.5rem;
  color: var(--text-subtle);
  font-size: 0.6875rem;
  line-height: 1.4;
}
</style>
