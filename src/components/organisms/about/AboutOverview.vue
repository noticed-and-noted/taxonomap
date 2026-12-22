<script setup lang="ts">
/** About's first tab: the Wikipedia intro and where everything came from. */
import IntroSkeleton from '~/components/molecules/IntroSkeleton.vue';
import SpeciesIntro from '~/components/organisms/species/SpeciesIntro.vue';
import type { UsableImage } from '~/lib/gbif';
import type { SpeciesData } from '~/lib/species/data';
import type { WikipediaIntro } from '~/lib/species/wikipedia';
import AboutSources from './AboutSources.vue';

defineProps<{
  data: SpeciesData;
  intro: WikipediaIntro | null;
  isIntroLoading: boolean;
  leadPhoto?: UsableImage | undefined;
}>();
</script>

<template>
  <div>
    <div class="p-4 text-[0.9375rem]">
      <SpeciesIntro v-if="intro" :intro="intro" :canonical-name="data.canonicalName" is-credited-elsewhere />
      <IntroSkeleton v-else-if="isIntroLoading" class="mt-0!" />
      <p v-else class="text-sm text-muted">Wikipedia has no introduction for this {{ data.rank.toLowerCase() }} yet.</p>
    </div>
    <AboutSources :data="data" :intro="intro" :lead-photo="leadPhoto" />
  </div>
</template>
