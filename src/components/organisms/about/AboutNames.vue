<script setup lang="ts">
/** About's Names tab: common names by language, what the scientific name means, and its synonyms. */
import { computed, ref } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import NameMeaning from '~/components/organisms/species/NameMeaning.vue';
import { viewerLanguageFirst } from '~/lib/species/about';
import type { SpeciesData } from '~/lib/species/data';
import type { NamePart } from '~/lib/species/etymology';

const props = defineProps<{ data: SpeciesData; nameParts: NamePart[] | null }>();

/** Languages, and synonyms, listed before Show all. */
const ROWS_SHOWN = 6;

const languages = computed(() => viewerLanguageFirst(props.data.vernacular, navigator.language));
const isShowingLanguages = ref(false);
const isShowingSynonyms = ref(false);
const shownLanguages = computed(() =>
  isShowingLanguages.value ? languages.value : languages.value.slice(0, ROWS_SHOWN),
);
const shownSynonyms = computed(() =>
  isShowingSynonyms.value ? props.data.synonyms : props.data.synonyms.slice(0, ROWS_SHOWN),
);
</script>

<template>
  <div class="px-2 pb-4 text-sm">
    <template v-if="languages.length">
      <ListSection title="Common names" heading-tag="h3" />
      <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-2">
        <template v-for="group in shownLanguages" :key="group.code">
          <dt class="text-subtle">{{ group.language }}</dt>
          <dd>{{ group.names.join(' · ') }}</dd>
        </template>
      </dl>
      <button
        v-if="languages.length > ROWS_SHOWN"
        type="button"
        class="show-all"
        :aria-expanded="isShowingLanguages"
        @click="isShowingLanguages = !isShowingLanguages"
      >
        {{ isShowingLanguages ? 'Show fewer' : `Show all ${languages.length} languages` }}
      </button>
    </template>
    <NameMeaning class="px-2 pt-3" :name-parts="nameParts" />
    <template v-if="data.synonyms.length">
      <ListSection class="mt-2" title="Synonyms" heading-tag="h3" />
      <ul class="space-y-1 px-2">
        <li v-for="synonym in shownSynonyms" :key="synonym" class="sci-name">{{ synonym }}</li>
      </ul>
      <button
        v-if="data.synonyms.length > ROWS_SHOWN"
        type="button"
        class="show-all"
        :aria-expanded="isShowingSynonyms"
        @click="isShowingSynonyms = !isShowingSynonyms"
      >
        {{ isShowingSynonyms ? 'Show fewer' : `Show all ${data.synonyms.length} synonyms` }}
      </button>
    </template>
  </div>
</template>

<style scoped>
/* The house text link, as a button. */
.show-all {
  min-height: 2.75rem;
  padding: 0 0.5rem;
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
}

.show-all:hover {
  color: var(--accent);
}
</style>
