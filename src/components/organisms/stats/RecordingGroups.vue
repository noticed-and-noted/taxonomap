<script setup lang="ts">
/** How well each main group is recorded in the rated hexagon: its species found, and its step on the scale. */
import RecordingMeter from '~/components/atoms/RecordingMeter.vue';
import ListSection from '~/components/atoms/ListSection.vue';
import { full } from '~/lib/format';
import type { Recording } from '~/lib/richness/recording';
import { SHORT_RECORDING_LABELS } from '~/lib/stats/wording';

defineProps<{ recording: Recording }>();
</script>

<template>
  <section class="px-2 pb-3">
    <ListSection
      title="How well each group is recorded"
      :detail="`${full(recording.hex.widthKm)} km hexagon`"
      heading-tag="h3"
    />
    <div class="px-2">
      <table class="w-full text-sm">
        <thead class="text-xs text-subtle">
          <tr>
            <th scope="col" class="py-1 text-left font-normal">Group</th>
            <th scope="col" class="py-1 text-right font-normal">Species found</th>
            <th scope="col" class="py-1 pl-5 text-left font-normal">Recorded</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="group in recording.groups" :key="group.title" class="border-t border-border">
            <th scope="row" class="py-1.5 text-left font-normal">{{ group.title }}</th>
            <td class="py-1.5 text-right text-muted tabular-nums">{{ full(group.found) }}</td>
            <td class="py-1.5 pl-5">
              <span class="flex items-center gap-2.5">
                <RecordingMeter :step="group.step" />
                <span class="text-xs whitespace-nowrap text-muted">{{ SHORT_RECORDING_LABELS[group.step] }}</span>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
