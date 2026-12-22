<script setup lang="ts">
/** About's first tab: the Wikipedia intro, the taxon's recordings and where everything came from. */
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import IntroSkeleton from '~/components/molecules/IntroSkeleton.vue';
import SpeciesIntro from '~/components/organisms/species/SpeciesIntro.vue';
import SpeciesSounds from '~/components/organisms/species/SpeciesSounds.vue';
import type { UsableImage } from '~/lib/gbif';
import { LICENCE_URLS } from '~/lib/gbif/licence';
import { isAnimal, type SpeciesData } from '~/lib/species/data';
import { redListLabel } from '~/lib/species/about';
import type { WikipediaIntro } from '~/lib/species/wikipedia';

const props = defineProps<{
  data: SpeciesData;
  intro: WikipediaIntro | null;
  isIntroLoading: boolean;
  /** The first photo, credited here as it has no room for its own label. */
  leadPhoto?: UsableImage | undefined;
}>();

const redListPage = computed(() => redListLabel(props.data.redList)?.href);
const photoCredit = computed(() => props.leadPhoto?.creator ?? props.leadPhoto?.rightsHolder);
</script>

<template>
  <div class="px-4 py-4 text-[0.9375rem]">
    <SpeciesIntro v-if="intro" :intro="intro" :canonical-name="data.canonicalName" />
    <IntroSkeleton v-else-if="isIntroLoading" class="mt-0!" />
    <p v-else class="text-sm text-muted">Wikipedia has no introduction for this {{ data.rank.toLowerCase() }} yet.</p>
    <SpeciesSounds :taxon-key="data.key" :rank="data.rank" :is-animal="isAnimal(data.classification)" />
    <p class="mt-5 text-xs text-subtle">
      Records from
      <a :href="`https://www.gbif.org/species/${data.key}`" target="_blank" rel="noopener"
        >GBIF <UiIcon name="external" /></a
      >.<template v-if="data.redList">
        Red List category from the
        <a v-if="redListPage" :href="redListPage" target="_blank" rel="noopener">IUCN Red List</a
        ><template v-else>IUCN Red List</template> via GBIF.</template
      >
      <template v-if="leadPhoto">
        First photo
        <a :href="LICENCE_URLS[leadPhoto.licence]" target="_blank" rel="license noopener">{{
          leadPhoto.licence
        }}</a><template v-if="photoCredit"> © {{ photoCredit }}</template
        >; open any photo for its own credit.
      </template>
    </p>
  </div>
</template>
