<script setup lang="ts">
/** A species' Wikipedia intro: its first paragraph, the rest behind Read more, and the credit. */
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { LICENCE_URLS } from '~/lib/gbif/licence';
import { nameRuns, type WikipediaIntro } from '~/lib/species/wikipedia';

const props = defineProps<{
  intro: WikipediaIntro;
  canonicalName: string;
  /** Leaves out the credit line; whatever shows the intro then has to credit Wikipedia itself. */
  isCreditedElsewhere?: boolean;
}>();

const paragraphs = computed(() => props.intro.paragraphs.map((paragraph) => nameRuns(paragraph, props.canonicalName)));
</script>

<template>
  <section class="species-intro max-w-prose space-y-3 leading-relaxed" aria-label="About this species">
    <!-- No JS on the pre-rendered page: every paragraph is rendered, and CSS shows the rest while the toggle is open. -->
    <p v-for="(paragraph, index) in paragraphs" :key="index" :class="{ more: index > 0 }">
      <template v-for="(run, runIndex) in paragraph" :key="runIndex">
        <i v-if="run.isName" class="sci-name">{{ run.text }}</i>
        <template v-else>{{ run.text }}</template>
      </template>
    </p>
    <details v-if="paragraphs.length > 1" class="text-sm">
      <summary class="cursor-pointer text-muted hover:text-text">
        <UiIcon name="chevron-right" class="chevron" />
        <span class="when-closed">Read more</span>
        <span class="when-open">Show less</span>
      </summary>
    </details>
    <p v-if="!isCreditedElsewhere" class="text-xs text-subtle">
      From <a :href="intro.url" rel="noopener">“{{ intro.title }}” on Wikipedia</a>, under
      <a :href="LICENCE_URLS['CC-BY-SA']" rel="license noopener">CC BY-SA 4.0</a>.
    </p>
  </section>
</template>

<style scoped>
.species-intro:not(:has(details[open])) .more,
details[open] .when-closed,
details:not([open]) .when-open {
  display: none;
}

/* Once open, the toggle sits under the text, so its chevron points back up. */
details[open] .chevron {
  transform: rotate(-90deg);
}
</style>
