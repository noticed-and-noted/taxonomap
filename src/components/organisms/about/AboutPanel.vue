<script setup lang="ts">
/**
 * A species or group's About, filling the map's side panel or phone sheet: its photos, name and figures, then tabs.
 * It scrolls as one over a fixed foot, the tabs sticking to its top.
 * Its figures cover all the taxon's records, whatever else the map is filtered to. It shows one taxon: key it by
 * `taxonKey`.
 */
import { useStore } from '@nanostores/vue';
import { computed, ref, watch } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import PanelTabs, { type PanelTab } from '~/components/atoms/PanelTabs.vue';
import RedListPill from '~/components/atoms/RedListPill.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import IntroSkeleton from '~/components/molecules/IntroSkeleton.vue';
import NameSkeleton from '~/components/molecules/NameSkeleton.vue';
import StatsStrip, { type StatCell } from '~/components/molecules/StatsStrip.vue';
import { useAboutSpecies } from '~/composables/useAboutSpecies';
import { SHEET_QUERY } from '~/lib/breakpoints';
import { compact } from '~/lib/format';
import { ABOUT_TABS, filledTabs, lineageLinks, redListLabel, type AboutTab } from '~/lib/species/about';
import { $aboutTab } from '~/stores/about';
import { $panel } from '~/stores/explorer';
import AboutNames from './AboutNames.vue';
import AboutOverview from './AboutOverview.vue';
import AboutPhotos from './AboutPhotos.vue';
import AboutRange from './AboutRange.vue';
import AboutRelatives from './AboutRelatives.vue';
import AboutSounds from './AboutSounds.vue';
import AboutStats from './AboutStats.vue';

const props = defineProps<{
  taxonKey: number;
  /** Its records matching the map's filters, which All records opens on: null while counting, undefined if that failed. */
  matchingTotal: number | null | undefined;
}>();

const { data, intro, isIntroLoading, nameParts, photos, sounds, error, reload } = useAboutSpecies(props.taxonKey);

/** In a phone's sheet; read once, as a swap between sheet and side panel mounts this anew (ResponsivePanel). */
const isInSheet = window.matchMedia(SHEET_QUERY).matches;

const TAB_LABELS: Record<AboutTab, string> = {
  overview: 'Overview',
  range: 'Range',
  stats: 'Stats',
  names: 'Names',
  relatives: 'Relatives',
  sounds: 'Sounds',
};
const storedTab = useStore($aboutTab);
/** Until the recordings are looked up, only a link that opens the Sounds tab shows it. */
const hasSoundsTab = computed(() => (sounds.value ? sounds.value.length > 0 : storedTab.value === 'sounds'));
const tabs = computed<PanelTab<AboutTab>[]>(() => {
  const shown = data.value
    ? filledTabs(data.value, hasSoundsTab.value)
    : ABOUT_TABS.filter((value) => value !== 'sounds' || hasSoundsTab.value);
  return shown.map((value) => ({ value, label: TAB_LABELS[value] }));
});
/** The open tab; Overview when a link names one this taxon has nothing for. */
const tab = computed<AboutTab>({
  get: () => (tabs.value.some(({ value }) => value === storedTab.value) ? storedTab.value : 'overview'),
  set: (next) => $aboutTab.set(next),
});

const tabBody = ref<HTMLElement>();
/** Starts a newly picked tab at its top, just under the stuck tabs, when the last one was scrolled past it. */
function showTabTop() {
  const body = tabBody.value;
  if (!body) return;
  const isScrolledPast = body.getBoundingClientRect().top < body.previousElementSibling!.getBoundingClientRect().bottom;
  if (isScrolledPast) body.scrollIntoView({ block: 'start' });
}
watch(tab, showTabTop, { flush: 'post' });

/** The groups it sits in, each linking to its place in the tree; a group's own lineage ends with itself, left out. */
const crumbs = computed(() => {
  const groups = data.value?.classification.filter((taxon) => taxon.key !== props.taxonKey) ?? [];
  return lineageLinks(groups, ['CLASS', 'ORDER', 'FAMILY']);
});

const name = computed(() => data.value?.commonName ?? data.value?.canonicalName ?? '');
const redList = computed(() => redListLabel(data.value?.redList));

const figures = computed<StatCell[]>(() => {
  const loaded = data.value;
  // shortcut: GBIF doesn't flag placeholder dates such as 1500-01-01, so a few species show too early a year;
  // leave out records dated 1 January if that matters.
  const firstYear = loaded?.years[0]?.[0];
  return [
    {
      label: 'Records',
      value: loaded && compact(loaded.count),
      loadingLabel: 'Counting records',
      loadingWidth: '2.5rem',
    },
    ...(loaded && !redList.value
      ? []
      : [
          {
            label: 'Red List',
            value: redList.value?.label ?? null,
            loadingLabel: 'Loading Red List status',
            loadingWidth: '1.75rem',
          },
        ]),
    ...(loaded && !firstYear
      ? []
      : [
          {
            label: 'First record',
            value: firstYear ? String(firstYear) : null,
            loadingLabel: 'Finding the first record',
            loadingWidth: '2rem',
          },
        ]),
  ];
});
</script>

<template>
  <InlineAlert v-if="error" class="m-4" :kind="error" @retry="reload">
    {{
      error === 'not-found'
        ? 'GBIF has no species or group with this key.'
        : error === 'unavailable'
          ? 'GBIF is busy right now, so this could not be loaded.'
          : 'This could not be loaded.'
    }}
  </InlineAlert>
  <div v-else class="about flex min-h-0 flex-1 flex-col">
    <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <AboutPhotos v-if="!isInSheet" :photos="photos" :name="name" />

      <nav v-if="!data || crumbs.length" class="crumbs" aria-label="Classification">
        <SkeletonBlock v-if="!data" height="0.75rem" width="12rem" label="Loading classification" />
        <template v-for="(crumb, index) in crumbs" :key="crumb.href">
          <UiIcon v-if="index" name="chevron-right" size="0.75rem" class="shrink-0 text-subtle" />
          <a :href="crumb.href" class="crumb">{{ crumb.label }}</a>
        </template>
      </nav>
      <AboutPhotos v-if="isInSheet" :photos="photos" :name="name" />
      <!-- A phone's sheet has the name as its title. -->
      <header
        class="shrink-0 border-b border-border px-4 pb-4 max-md:hidden"
        :class="!data || crumbs.length ? 'pt-0.5' : 'pt-3.5'"
      >
        <NameSkeleton v-if="!data" />
        <template v-else>
          <h2 class="font-display text-[1.75rem] leading-tight" :class="{ 'sci-name': !data.commonName }">
            {{ name }}
          </h2>
          <p class="mt-1 text-muted">
            <span v-if="data.commonName" class="sci-name mr-1.5 text-text">{{ data.canonicalName }}</span>
            <span class="text-sm">{{ data.authorship }}</span>
          </p>
        </template>
      </header>

      <StatsStrip class="figures" :cells="figures" is-thin>
        <template v-if="redList" #value-1>
          <component
            :is="redList.href ? 'a' : 'span'"
            :href="redList.href || undefined"
            :target="redList.href ? '_blank' : undefined"
            :rel="redList.href ? 'noopener' : undefined"
            :title="redList.label"
            class="relative rounded-full no-underline before:absolute before:-inset-x-2 before:-inset-y-3 before:content-['']"
            :class="{ 'underline-offset-2 hover:underline': redList.href }"
          >
            <RedListPill class="text-xs" :category="redList" />
            <span class="sr-only">IUCN Red List: {{ redList.label }}</span>
          </component>
        </template>
      </StatsStrip>

      <!-- Stuck 1px high: the sheet's height is rarely whole pixels, and rounding left a line of rows above the tabs. -->
      <PanelTabs
        v-model="tab"
        class="sticky -top-px z-10 shrink-0 bg-surface"
        :tabs="tabs"
        label="About"
        id-prefix="about"
      />

      <div
        :id="`about-panel-${tab}`"
        ref="tabBody"
        class="tab-body"
        role="tabpanel"
        :aria-labelledby="`about-tab-${tab}`"
      >
        <div v-if="!data" class="px-4"><IntroSkeleton /></div>
        <AboutOverview
          v-else-if="tab === 'overview'"
          :data="data"
          :intro="intro"
          :is-intro-loading="isIntroLoading"
          :lead-photo="photos?.[0]"
        />
        <AboutRange v-else-if="tab === 'range'" :data="data" />
        <AboutStats v-else-if="tab === 'stats'" :data="data" />
        <AboutNames v-else-if="tab === 'names'" :data="data" :name-parts="nameParts" />
        <AboutSounds v-else-if="tab === 'sounds'" :sounds="sounds" />
        <AboutRelatives v-else :data="data" />
        <p v-if="data?.count === 0" class="mx-4 mb-4 rounded-md bg-surface-2 p-3 text-sm text-muted">
          GBIF has no occurrence records for this taxon yet.
        </p>
      </div>
    </div>

    <div class="foot">
      <button type="button" @click="$panel.set('results')">
        All records
        <span v-if="typeof matchingTotal === 'number'" class="text-subtle tabular-nums">
          {{ compact(matchingTotal) }}
        </span>
        <SkeletonBlock v-else-if="matchingTotal === null" height="0.75rem" width="2.5rem" label="Counting records" />
      </button>
      <a :href="`/tree/?focus=${taxonKey}`">View on tree of life</a>
    </div>
  </div>
</template>

<style scoped>
/* The way down the tree to this taxon, leading into its name. */
.crumbs {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  height: 1.75rem;
  padding: 0.75rem 1rem 0;
  box-sizing: content-box;
  color: var(--text-muted);
  font-size: 0.75rem;
}

.crumb {
  overflow: hidden;
  min-width: 0;
  padding: 0.25rem 0;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.crumb:hover {
  color: var(--text);
  text-decoration: underline;
}

/* Large text takes the last figure to a second line rather than cutting it short. */
.about .figures {
  flex-wrap: wrap;
  gap: 0.125rem 0.75rem;
}

/* The tabs' height (PanelTabs), so a tab scrolled to starts under them. */
.tab-body {
  scroll-margin-top: 2.75rem;
}

/* The species page's sections sit in this window as list sections do. */
.tab-body :deep(h2) {
  margin-bottom: 0.375rem;
  color: var(--text-muted);
  font-family: var(--font-sans);
  font-size: 0.75rem;
  font-weight: 500;
}

/* One bar split in two. */
.foot {
  display: grid;
  flex-shrink: 0;
  grid-template-columns: 1fr 1fr;
  border-top: 1px solid var(--border);
  background: var(--surface-2);
}

.foot > * {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  height: 2.75rem;
  color: var(--text);
  font-size: 0.875rem;
  text-decoration: none;
  white-space: nowrap;
  transition: background-color var(--dur-fast) var(--ease);
}

.foot > * + * {
  border-left: 1px solid var(--border);
}

.foot > *:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}

/* Only where hover is real: on a touch screen the fill would stick after a tap. */
@media (hover: hover) {
  .foot > *:hover {
    background: var(--surface-3);
  }
}

@media (max-width: 767px) {
  .crumbs {
    height: 2.5rem;
    padding-block: 0;
    border-bottom: 1px solid var(--border);
  }

  .crumb {
    padding: 0.75rem 0;
  }

  .tab-body {
    scroll-margin-top: 3rem;
  }

  /* Six tabs fit more phones when each is as wide as its label, sharing what is left over. */
  .about :deep([role='tablist']) {
    grid-auto-columns: auto;
  }

  /* One with the docked bottom bar under it. */
  .foot {
    background: var(--bg);
  }
}
</style>
