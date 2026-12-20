<script setup lang="ts">
/**
 * An open species row's details, laid out like an open record's: a square photo (which enlarges) beside how its
 * records here changed over the past year, when it was last recorded here, its records here by month, and buttons
 * to show it on the map, list its records here or open its page.
 */
import { ref, watch, type StyleValue } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import TrendTicker from '~/components/atoms/TrendTicker.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import CellSparkline from '~/components/molecules/CellSparkline.vue';
import OpenRowPhoto from '~/components/molecules/OpenRowPhoto.vue';
import { recentActivity, type RecentActivity } from '~/composables/useHexSummary';
import { useLatestLoad } from '~/composables/useLatestLoad';
import { recordsByMonth } from '~/lib/analyse/months';
import { capitalise, MONTHS, timeAgo } from '~/lib/format';
import type { OccurrenceFilter, UsableImage } from '~/lib/gbif';
import { recordDate, recordShortDate } from '~/lib/record-fields';

const props = defineProps<{
  speciesKey: number;
  name: string;
  photo?: UsableImage | undefined;
  /** The area listed, which the stats are narrowed from. */
  area: OccurrenceFilter | null;
  /** The species' page. */
  href: string;
  /** The photo's view-transition name while the row opens or closes. */
  photoStyle?: StyleValue | undefined;
}>();
const emit = defineEmits<{ show: []; records: []; enlarge: [] }>();

const today = new Date();
/** The species' activity here: undefined while it loads; a stat GBIF could not answer is null. */
const activity = ref<{ recent: RecentActivity; months: number[] | null }>();
const load = useLatestLoad();

watch(
  () => [props.speciesKey, JSON.stringify(props.area)],
  () => {
    activity.value = undefined;
    const area = props.area;
    if (!area) return load.cancel();
    const speciesHere = { ...area, speciesKeys: [props.speciesKey] };
    void load.run(async (signal) => {
      const [recent, months] = await Promise.all([
        recentActivity(speciesHere, signal),
        // A missing chart is better than an error over the stats beside it.
        recordsByMonth(speciesHere, signal).catch(() => null),
      ]);
      if (!signal.aborted) activity.value = { recent, months };
    });
  },
  { immediate: true },
);
</script>

<template>
  <!-- Phones stack a wide photo over the facts and actions, as two columns there squeeze the month chart. -->
  <div class="grid grid-cols-2 items-start gap-3 px-2.5 pt-0.5 pb-2.5 max-sm:grid-cols-1">
    <OpenRowPhoto
      class="max-sm:aspect-video"
      :photo="photo"
      :name="name"
      :photo-style="photoStyle"
      @enlarge="emit('enlarge')"
    />

    <div class="flex min-w-0 flex-col gap-2 self-stretch text-xs" aria-live="polite">
      <SkeletonBlock v-if="activity === undefined" height="100%" label="Loading its records here" />
      <template v-else>
        <dl class="flex flex-col gap-1.5">
          <div>
            <dt class="text-subtle">Records here</dt>
            <dd class="h-4 leading-4">
              <TrendTicker v-if="activity.recent.trend" :change="activity.recent.trend.records" />
              <template v-else>–</template>
            </dd>
          </div>
          <div>
            <dt class="text-subtle">Latest record here</dt>
            <dd class="truncate">
              <template v-if="activity.recent.newest && recordDate(activity.recent.newest)">
                {{ capitalise(timeAgo(recordDate(activity.recent.newest)!)) }}
                <span class="text-muted tabular-nums">
                  · {{ recordShortDate(activity.recent.newest, today.getFullYear()) }}
                </span>
              </template>
              <template v-else>–</template>
            </dd>
          </div>
        </dl>
        <div v-if="activity.months">
          <p class="text-subtle">By month</p>
          <CellSparkline
            class="mt-1"
            :values="activity.months"
            :labels="[...MONTHS]"
            :selected="today.getMonth()"
            unit="month"
          />
        </div>
      </template>

      <div class="mt-auto flex flex-wrap gap-1.5 max-sm:grid max-sm:grid-cols-[1fr_1fr_auto]">
        <button
          type="button"
          class="row-action"
          :aria-label="`Show ${name} on the map`"
          :title="`Show ${name} on the map`"
          @click="emit('show')"
        >
          Map
        </button>
        <button type="button" class="row-action" @click="emit('records')">Records</button>
        <a :href="href" class="row-action row-action-icon" :aria-label="`About ${name}`" :title="`About ${name}`">
          <UiIcon name="info" />
        </a>
      </div>
    </div>
  </div>
</template>
