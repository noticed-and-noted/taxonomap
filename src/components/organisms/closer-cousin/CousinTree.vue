<script setup lang="ts">
/**
 * The answer on the tree of life: the subject and its closer cousin joined first, the other joining them further back.
 * The two joints differ in shape as well as colour, and the key under them names the group each stands for.
 */
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { sharedClade } from '~/lib/closer-cousin/kinship';
import { gbifKeyOf } from '~/lib/closer-cousin/photos';
import type { CousinQuestion } from '~/lib/closer-cousin/questions';
import { labelOf } from '~/lib/closer-cousin/species';
import { aboutPath } from '~/lib/species/links';
import CousinPhoto from './CousinPhoto.vue';

const props = defineProps<{ question: CousinQuestion }>();

const tips = computed(() => [props.question.subject, props.question.closer, props.question.farther]);
const near = computed(() => sharedClade(props.question.subject, props.question.closer));
const far = computed(() => sharedClade(props.question.subject, props.question.farther));
</script>

<template>
  <figure class="cousin-tree">
    <div class="flex">
      <!-- Rows are 48 px, so the tips sit at 24, 72 and 120. -->
      <svg viewBox="0 0 96 144" width="96" height="144" aria-hidden="true">
        <path class="far-branch" d="M4 84H20M20 48V120H96M20 48H60" />
        <path class="near-branch" d="M96 24H60V72H96" />
        <circle class="far-joint" cx="20" cy="84" r="5" />
        <circle class="near-joint" cx="60" cy="48" r="6" />
      </svg>
      <ul class="min-w-0 flex-1">
        <li v-for="id in tips" :key="id" class="tip">
          <CousinPhoto :id="id" class="tip-photo" />
          <span v-if="id === 'you'">You</span>
          <!-- In a new tab, so looking one up doesn't end the run. -->
          <a v-else :href="aboutPath(gbifKeyOf(id))" target="_blank" class="tip-link">
            <span class="truncate">{{ labelOf(id) }}</span>
            <UiIcon name="map-pin" class="text-subtle" />
            <span class="sr-only">on the map, in a new tab</span>
          </a>
        </li>
      </ul>
    </div>
    <figcaption>
      <p>The smallest group that holds:</p>
      <p>
        <span class="key near-key" aria-hidden="true"></span>
        <span
          >First two: <strong>{{ near.name }}</strong> ({{ near.scientificName }})</span
        >
      </p>
      <p>
        <span class="key far-key" aria-hidden="true"></span>
        <span
          >All three: <strong>{{ far.name }}</strong> ({{ far.scientificName }})</span
        >
      </p>
    </figcaption>
  </figure>
</template>

<style scoped>
svg {
  flex: none;
  fill: none;
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.far-branch {
  stroke: var(--text-subtle);
}

.near-branch {
  stroke: var(--accent);
}

.near-joint {
  fill: var(--accent);
}

.far-joint {
  fill: var(--surface);
  stroke: var(--text-subtle);
}

.tip {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  height: 3rem;
}

.tip-photo {
  flex: none;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: var(--radius-sm);
}

.tip-link {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  min-width: 0;
  min-height: 2.75rem;
}

.tip-link:hover {
  color: var(--accent);
}

figcaption {
  display: grid;
  gap: 0.25rem;
  margin-top: 0.5rem;
  color: var(--text-muted);
  font-size: 0.8125rem;
}

figcaption p {
  display: flex;
  gap: 0.5rem;
}

figcaption strong {
  color: var(--text);
  font-weight: 500;
}

.key {
  flex: none;
  width: 0.625rem;
  height: 0.625rem;
  margin-top: 0.3125rem;
  border: 2px solid var(--text-subtle);
  border-radius: 50%;
}

.near-key {
  border-color: var(--accent);
  background: var(--accent);
}
</style>
