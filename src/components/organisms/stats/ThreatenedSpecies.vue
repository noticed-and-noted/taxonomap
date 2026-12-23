<script setup lang="ts">
/** Species seen in a place that are threatened worldwide, worst off first, without those introduced to its country. */
import { computed, ref } from 'vue';
import RedListPill from '~/components/atoms/RedListPill.vue';
import { useStat } from '~/composables/useStat';
import { compact, countryName, pluralise } from '~/lib/format';
import type { OccurrenceFilter } from '~/lib/gbif';
import { redListLabel } from '~/lib/species/about';
import { threatenedSpecies, type ThreatenedCategory } from '~/lib/stats/speciesLists';
import StatsSpeciesList from './StatsSpeciesList.vue';

const props = defineProps<{ area: OccurrenceFilter }>();

const section = ref<HTMLElement>();
const { value, error, isTooLarge, reload } = useStat({
  section,
  inputs: () => JSON.stringify(props.area),
  load: (signal) => threatenedSpecies(props.area, signal),
});
const country = computed(() => value.value?.country);
const labelOf = (category: ThreatenedCategory | undefined) => redListLabel(category && { code: category });
</script>

<template>
  <div ref="section">
    <StatsSpeciesList
      title="Rare species"
      :species="value?.species"
      :error="error"
      :is-too-large="isTooLarge"
      empty-text="No species seen here is listed as threatened worldwide."
      @retry="reload"
    >
      <template #detail="{ species }">
        <span class="flex items-center gap-2">
          <template v-if="labelOf(species.category)">
            <RedListPill :category="labelOf(species.category)!" />
            <span class="sr-only">{{ labelOf(species.category)!.label }}</span>
          </template>
          <span class="min-w-14">{{ compact(species.records) }} {{ pluralise(species.records, 'record') }}</span>
        </span>
      </template>
      <template #note>
        Threatened worldwide on the IUCN Red List: critically endangered (CR), endangered (EN) or vulnerable (VU).
        <template v-if="country">
          Species <a href="https://griis.org" target="_blank" rel="noopener">GRIIS</a> lists as introduced ({{
            countryName(country)
          }}) are left out.
        </template>
        Some planted or escaped ones can still appear.
      </template>
    </StatsSpeciesList>
  </div>
</template>
