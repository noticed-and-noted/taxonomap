<script setup lang="ts">
/**
 * A species' About as rendered at build, with no hydration: everything the pre-rendered page has to say, in the place
 * of the map's side panel or phone sheet. It is what search engines and readers without JavaScript get; AboutPanel
 * takes its place once the map's controls load.
 */
import { computed } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import AboutBars from '~/components/organisms/about/AboutBars.vue';
import AboutStats from '~/components/organisms/about/AboutStats.vue';
import { compact, RANK_LABELS } from '~/lib/format';
import { redListLabel } from '~/lib/species/about';
import { speciesCharts } from '~/lib/species/charts';
import type { SpeciesData } from '~/lib/species/data';
import type { SimilarItem } from '~/lib/species/links';
import type { WikipediaIntro } from '~/lib/species/wikipedia';
import IntroducedRange from './IntroducedRange.vue';
import SpeciesIntro from './SpeciesIntro.vue';

const props = defineProps<{
  data: SpeciesData;
  intro: WikipediaIntro | null;
  similar: readonly SimilarItem[];
}>();

const redList = computed(() => redListLabel(props.data.redList));
const countries = computed(() => speciesCharts(props.data).countries);
const generatedDate = computed(() => props.data.generated.slice(0, 'YYYY-MM-DD'.length));
</script>

<template>
  <aside class="species-page" aria-label="About">
    <div class="p-4">
      <nav aria-label="Classification" class="text-xs text-muted">
        <ol class="flex flex-wrap gap-x-1.5 gap-y-1">
          <li v-for="(taxon, index) in data.classification" :key="taxon.key">
            <span v-if="index" aria-hidden="true">› </span>
            <a :href="`/tree/?focus=${taxon.key}`" :title="RANK_LABELS[taxon.rank] ?? taxon.rank">{{ taxon.name }}</a>
          </li>
        </ol>
      </nav>
      <h2 class="mt-2 font-display text-[1.75rem] leading-tight" :class="{ 'sci-name': !data.commonName }">
        {{ data.commonName ?? data.canonicalName }}
      </h2>
      <p class="mt-1 text-muted">
        <span v-if="data.commonName" class="sci-name mr-1.5 text-text">{{ data.canonicalName }}</span>
        <span class="text-sm">{{ data.authorship }}</span>
      </p>
      <p class="mt-2 text-sm text-muted">
        {{ compact(data.count) }} records<template v-if="redList">
          · IUCN Red List:
          <a v-if="redList.href" :href="redList.href" target="_blank" rel="noopener">{{ redList.label }}</a><template
            v-else
            >{{ redList.label }}</template
          ></template
        >
      </p>
      <SpeciesIntro v-if="intro" class="mt-4" :intro="intro" :canonical-name="data.canonicalName" />
    </div>

    <section v-if="countries.length" class="px-2 pb-4">
      <ListSection title="Top countries" heading-tag="h3" />
      <AboutBars :bars="countries" />
    </section>
    <IntroducedRange v-if="data.distribution" class="px-4 pb-4" :distribution="data.distribution" />
    <AboutStats v-if="data.count > 0" :data="data" />

    <section v-if="data.vernacular.length" class="px-2 pb-4 text-sm">
      <ListSection title="Common names" heading-tag="h3" />
      <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-2">
        <template v-for="group in data.vernacular" :key="group.code">
          <dt class="text-subtle">{{ group.language }}</dt>
          <dd>{{ group.names.join(' · ') }}</dd>
        </template>
      </dl>
    </section>
    <section v-if="data.synonyms.length" class="px-2 pb-4 text-sm">
      <ListSection title="Synonyms" heading-tag="h3" />
      <ul class="space-y-1 px-2">
        <li v-for="synonym in data.synonyms" :key="synonym" class="sci-name">{{ synonym }}</li>
      </ul>
    </section>
    <section v-if="similar.length" class="px-2 pb-4 text-sm">
      <ListSection title="Similar species" detail="by records" heading-tag="h3" />
      <ul class="space-y-1 px-2">
        <li v-for="sibling in similar" :key="sibling.key">
          <a :href="sibling.href">{{ sibling.commonName ?? sibling.scientificName }}</a>
          <span v-if="sibling.commonName" class="sci-name ml-1.5 text-muted">{{ sibling.scientificName }}</span>
        </li>
      </ul>
    </section>

    <p class="border-t border-border p-4 text-xs text-subtle">
      Occurrence data from <a href="https://www.gbif.org">GBIF.org</a> and its data publishers<template
        v-if="data.redList"
        >; Red List category from the <a href="https://www.iucnredlist.org">IUCN Red List</a> via GBIF</template
      >. Snapshot {{ generatedDate }} ·
      <a :href="`https://www.gbif.org/species/${data.key}`" target="_blank" rel="noopener">GBIF species page</a>
    </p>
  </aside>
</template>

<style scoped>
/* Where SidePanel and a half-open BottomSheet sit, so little moves when About takes over. */
.species-page {
  position: absolute;
  z-index: 20;
  inset: 0.75rem 0.75rem 0.75rem auto;
  width: var(--panel-width);
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-panel);
}

@media (max-width: 767px) {
  .species-page {
    inset: 50% 0 0;
    width: auto;
    border-width: 1px 0 0;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  }
}
</style>
