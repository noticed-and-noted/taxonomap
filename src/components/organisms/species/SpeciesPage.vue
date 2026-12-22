<script setup lang="ts">
/**
 * Species page body, shared by the pre-rendered route (rendered at build,
 * no hydration) and the /species/view fallback (rendered in the browser).
 * Interactive parts (gallery, sounds, mini-map, similar species, name meanings) come in through named slots so the
 * pre-rendered page can hydrate just those as islands.
 */
import { computed } from 'vue';
import RedListPill from '~/components/atoms/RedListPill.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import IntroSkeleton from '~/components/molecules/IntroSkeleton.vue';
import RadialSeasonality from '~/components/molecules/RadialSeasonality.vue';
import { compact, RANK_LABELS } from '~/lib/format';
import type { SpeciesData } from '~/lib/species/data';
import type { NamePart } from '~/lib/species/etymology';
import { redListLabel } from '~/lib/species/about';
import { aboutPath } from '~/lib/species/links';
import type { WikipediaIntro } from '~/lib/species/wikipedia';
import IntroducedRange from './IntroducedRange.vue';
import NameMeaning from './NameMeaning.vue';
import SpeciesIntro from './SpeciesIntro.vue';

const props = defineProps<{
  data: SpeciesData;
  /** Its Wikipedia intro, loaded apart from the data so the page needn't wait for it. */
  intro?: WikipediaIntro | null;
  isIntroLoading?: boolean;
  /** What each word of the scientific name means, from Wiktionary. */
  nameParts?: NamePart[] | null;
}>();

const speciesData = computed(() => props.data);
const displayName = computed(() => speciesData.value.commonName ?? speciesData.value.canonicalName);
const redList = computed(() => redListLabel(speciesData.value.redList));

const generated = computed(() => speciesData.value.generated.slice(0, 10));
const otherNames = computed(() =>
  speciesData.value.vernacular.filter((group) => group.code !== 'eng' && group.code !== 'en'),
);
const englishNames = computed(
  () => speciesData.value.vernacular.find((group) => group.code === 'eng' || group.code === 'en')?.names ?? [],
);
</script>

<template>
  <article class="species-page mx-auto max-w-6xl px-4 pt-6 sm:px-6">
    <nav aria-label="Classification" class="mb-3 text-xs text-subtle">
      <ol class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <li v-for="(taxon, index) in speciesData.classification" :key="taxon.key" class="flex items-center gap-1.5">
          <a
            :href="`/tree/?focus=${taxon.key}`"
            class="hover:text-text hover:underline"
            :title="RANK_LABELS[taxon.rank] ?? taxon.rank"
          >
            <span :class="taxon.rank === 'GENUS' ? 'sci-name' : ''">{{ taxon.name }}</span>
          </a>
          <span v-if="index < speciesData.classification.length - 1" aria-hidden="true">›</span>
        </li>
      </ol>
    </nav>

    <header class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div class="min-w-0">
        <h1 class="font-display text-4xl leading-tight sm:text-5xl" :class="{ 'sci-name': !speciesData.commonName }">
          {{ displayName }}
        </h1>
        <p class="mt-1 text-lg text-muted">
          <span class="sci-name text-text">{{ speciesData.canonicalName }}</span>
          <span v-if="speciesData.authorship" class="ml-1.5 text-sm">{{ speciesData.authorship }}</span>
        </p>
        <div class="mt-2 flex flex-wrap gap-2 text-xs">
          <component
            :is="redList.href ? 'a' : 'span'"
            v-if="redList"
            :href="redList.href || undefined"
            :target="redList.href ? '_blank' : undefined"
            :rel="redList.href ? 'noopener' : undefined"
            class="relative inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 py-0.5 pr-2.5 pl-0.5 before:absolute before:inset-x-0 before:-inset-y-3 before:content-['']"
            :class="{ group: redList.href }"
          >
            <RedListPill :category="redList" />
            <span class="sr-only">IUCN Red List:</span>
            <span class="underline-offset-2 group-hover:underline">{{ redList.label }}</span>
          </component>
          <span class="rounded-full border border-border px-2.5 py-0.5 text-muted">{{
            RANK_LABELS[speciesData.rank] ?? speciesData.rank
          }}</span>
          <span
            v-if="speciesData.status && speciesData.status !== 'ACCEPTED'"
            class="rounded-full border border-border px-2.5 py-0.5 text-muted"
          >
            {{ speciesData.status.toLowerCase() }}
          </span>
          <span class="rounded-full bg-accent-soft px-2.5 py-0.5 text-text"
            >{{ compact(speciesData.count) }} records</span
          >
        </div>
      </div>
      <div class="flex gap-2 text-sm">
        <a :href="aboutPath(speciesData.key)" class="rounded-md bg-accent px-3 py-2 font-medium text-accent-contrast"
          >View on map</a
        >
        <a
          :href="`/tree/?focus=${speciesData.key}`"
          class="rounded-md border border-border px-3 py-2 hover:border-accent"
          >Tree of Life</a
        >
      </div>
    </header>

    <div class="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div>
        <slot name="gallery">
          <div class="grid aspect-[4/3] place-items-center rounded-lg bg-photo text-sm text-subtle">
            No openly licensed photos yet
          </div>
        </slot>
        <slot name="sounds" />
        <SpeciesIntro v-if="intro" class="mt-5" :intro="intro" :canonical-name="speciesData.canonicalName" />
        <IntroSkeleton v-else-if="isIntroLoading" />
      </div>
      <div class="space-y-4">
        <!-- The map arrives inside an <astro-island> (display: contents), which space-y can't give a margin to. -->
        <div v-if="$slots.map">
          <slot name="map" />
        </div>
        <IntroducedRange v-if="speciesData.distribution" :distribution="speciesData.distribution" />
        <section v-if="englishNames.length || speciesData.vernacular.length" aria-labelledby="names-h">
          <h2 id="names-h" class="mb-2 font-display text-xl">Common names</h2>
          <p v-if="englishNames.length" class="text-sm">{{ englishNames.join(' · ') }}</p>
          <details v-if="otherNames.length" class="mt-2 text-sm">
            <summary class="cursor-pointer text-muted hover:text-text">
              <UiIcon name="chevron-right" class="chevron" /> {{ otherNames.length }} other languages
            </summary>
            <dl
              class="fade-list fade-scroll mt-2 grid max-h-[8lh] grid-cols-[auto_1fr] gap-x-3 gap-y-1 overflow-y-auto"
            >
              <template v-for="group in otherNames" :key="group.code">
                <dt class="text-subtle">{{ group.language }}</dt>
                <dd>{{ group.names.join(' · ') }}</dd>
              </template>
            </dl>
          </details>
        </section>
        <!-- The pre-rendered page fills this with a live Wiktionary lookup; see LiveNameMeaning.vue. -->
        <slot name="meaning">
          <NameMeaning :name-parts="nameParts ?? null" />
        </slot>
      </div>
    </div>

    <section v-if="speciesData.count > 0" class="mt-10" aria-labelledby="records-h">
      <h2 id="records-h" class="mb-4 font-display text-2xl">Records</h2>
      <div class="grid gap-8 md:grid-cols-2">
        <!-- Charts hydrate as islands (client:visible) for their hover tips; see PlotChart.vue. -->
        <slot name="years" />
        <slot name="months">
          <RadialSeasonality :counts="speciesData.months" :size="240" title="Records by month" />
        </slot>
        <slot name="countries" />
        <slot name="datasets" />
      </div>
    </section>
    <p v-else class="mt-10 rounded-md bg-surface-2 p-4 text-sm text-muted">
      GBIF has no occurrence records for this taxon yet.
    </p>

    <section v-if="speciesData.siblings.length" class="mt-10" aria-labelledby="similar-h">
      <h2 id="similar-h" class="mb-1 font-display text-2xl">Similar species</h2>
      <p class="mb-4 text-sm text-muted">
        Other species in the genus
        <span class="sci-name">{{ speciesData.classification.find((taxon) => taxon.rank === 'GENUS')?.name }}</span>, by
        records.
      </p>
      <!-- Cards hydrate as an island (SimilarSpecies), which looks up their photos. -->
      <slot name="similar" />
    </section>

    <section v-if="speciesData.synonyms.length" class="mt-10" aria-labelledby="syn-h">
      <h2 id="syn-h" class="mb-2 font-display text-xl">Synonyms</h2>
      <details class="text-sm">
        <summary class="cursor-pointer text-muted hover:text-text">
          <UiIcon name="chevron-right" class="chevron" /> {{ speciesData.synonyms.length }} names
        </summary>
        <ul class="mt-2 columns-1 gap-6 sm:columns-2">
          <li v-for="synonym in speciesData.synonyms" :key="synonym" class="sci-name py-0.5">{{ synonym }}</li>
        </ul>
      </details>
    </section>

    <footer class="page-credit mt-12 border-t border-border pt-4 text-xs text-subtle">
      Occurrence data from <a href="https://www.gbif.org">GBIF.org</a> and its data publishers ({{
        compact(speciesData.count)
      }}
      records, top datasets listed above).<template v-if="speciesData.redList">
        Red List category from the <a href="https://www.iucnredlist.org">IUCN Red List</a> via GBIF.</template
      >
      Photos are shown under their stated licences. Snapshot {{ generated }} ·
      <a :href="`https://www.gbif.org/species/${speciesData.key}`" target="_blank" rel="noopener"
        >GBIF species page <UiIcon name="external"
      /></a>
    </footer>
  </article>
</template>
