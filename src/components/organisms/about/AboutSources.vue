<script setup lang="ts">
/** Where About's records, Red List category, text and first photo came from, at the end of Overview. */
import { computed } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import type { UsableImage } from '~/lib/gbif';
import { LICENCE_URLS } from '~/lib/gbif/licence';
import { redListLabel } from '~/lib/species/about';
import type { SpeciesData } from '~/lib/species/data';
import type { WikipediaIntro } from '~/lib/species/wikipedia';

const props = defineProps<{
  data: SpeciesData;
  intro: WikipediaIntro | null;
  /** The first photo, credited here as it has no room for its own label. */
  leadPhoto?: UsableImage | undefined;
}>();

const redListPage = computed(() => redListLabel(props.data.redList)?.href);
const photoCredit = computed(() => props.leadPhoto?.creator ?? props.leadPhoto?.rightsHolder);
</script>

<template>
  <section class="border-t border-border px-2 pb-4 text-xs" aria-label="Sources">
    <ListSection title="Sources" heading-tag="h3" />
    <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-2">
      <dt class="text-subtle">Records</dt>
      <dd>
        <a :href="`https://www.gbif.org/species/${data.key}`" target="_blank" rel="noopener"
          >GBIF <UiIcon name="external"
        /></a>
      </dd>
      <template v-if="data.redList">
        <dt class="text-subtle">Red List</dt>
        <dd>
          <a v-if="redListPage" :href="redListPage" target="_blank" rel="noopener">IUCN Red List</a
          ><template v-else>IUCN Red List</template> via GBIF
        </dd>
      </template>
      <template v-if="intro">
        <dt class="text-subtle">Text</dt>
        <dd>
          <a :href="intro.url" target="_blank" rel="noopener">“{{ intro.title }}” on Wikipedia</a>,
          <a :href="LICENCE_URLS['CC-BY-SA']" target="_blank" rel="license noopener">CC BY-SA 4.0</a>
        </dd>
      </template>
      <template v-if="leadPhoto">
        <dt class="text-subtle">First photo</dt>
        <dd class="[overflow-wrap:anywhere]">
          <template v-if="photoCredit">© {{ photoCredit }}, </template>
          <a :href="LICENCE_URLS[leadPhoto.licence]" target="_blank" rel="license noopener">{{ leadPhoto.licence }}</a>
        </dd>
      </template>
    </dl>
  </section>
</template>
