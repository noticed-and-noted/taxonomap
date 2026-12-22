<script setup lang="ts">
/** The countries a species was introduced to and those where it is invasive, with their source. */
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { countryName } from '~/lib/format';
import type { IntroducedRange } from '~/lib/species/introduced';

const props = defineProps<{ distribution: IntroducedRange }>();

// Introduced lists run to dozens of countries; the rest sit behind a disclosure.
const INTRODUCED_SHOWN = 5;

const countryNames = (codes: string[]) => codes.map(countryName).sort((left, right) => left.localeCompare(right));
const range = computed(() => {
  const introduced = countryNames(props.distribution.introduced);
  return {
    introduced: introduced.slice(0, INTRODUCED_SHOWN),
    moreIntroduced: introduced.slice(INTRODUCED_SHOWN),
    invasive: countryNames(props.distribution.invasive),
  };
});
</script>

<template>
  <section aria-labelledby="range-h">
    <h2 id="range-h" class="mb-2 font-display text-xl">Introduced range</h2>
    <div class="space-y-1.5 text-sm">
      <div class="introduced">
        <!-- No JS on the pre-rendered page: the extra countries are always rendered, and CSS shows them while the toggle is open. -->
        <p class="fade-list fade-scroll max-h-[8lh] overflow-y-auto">
          Introduced to {{ range.introduced.join(' · ')
          }}<span v-if="range.moreIntroduced.length" class="more"> · {{ range.moreIntroduced.join(' · ') }}</span>
        </p>
        <details v-if="range.moreIntroduced.length" class="mt-1">
          <summary class="cursor-pointer text-muted hover:text-text">
            <UiIcon name="chevron-right" class="chevron" />
            <span class="when-closed">{{ range.moreIntroduced.length }} more</span>
            <span class="when-open">Show less</span>
          </summary>
        </details>
      </div>
      <p v-if="range.invasive.length" class="flex gap-2">
        <span class="mt-1.5 size-2 shrink-0 rounded-full bg-(--range-invasive)" aria-hidden="true"></span>
        <span>Invasive in {{ range.invasive.join(' · ') }}</span>
      </p>
    </div>
    <p class="mt-2 text-xs text-subtle">
      Adapted from the Global Register of Introduced and Invasive Species: the
      <a href="https://doi.org/10.5281/zenodo.6348164">Country Compendium</a> (Pagad et al. 2022) and the
      <a href="https://www.gbif.org/publisher/cdef28b1-db4e-4c58-aa71-3c5238c2d0b5"
        >country checklists published since by ISSG</a
      >
      on GBIF, matched to GBIF species. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
    </p>
  </section>
</template>

<style scoped>
.introduced:not(:has(details[open])) .more,
details[open] .when-closed,
details:not([open]) .when-open {
  display: none;
}

/* Once open, the toggle sits under the text, so its chevron points back up. */
details[open] .chevron {
  transform: rotate(-90deg);
}
</style>
