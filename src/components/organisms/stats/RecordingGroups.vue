<script setup lang="ts">
/**
 * How well each group is recorded in the rated hexagon: its species found, and its step on the scale. With
 * `isPickable`, pressing a row picks its group.
 */
import ListSection from '~/components/atoms/ListSection.vue';
import RecordingMeter from '~/components/atoms/RecordingMeter.vue';
import { full } from '~/lib/format';
import type { GroupRating } from '~/lib/richness/recording';
import { SHORT_RECORDING_LABELS } from '~/lib/stats/wording';

defineProps<{ title: string; detail: string; groups: readonly GroupRating[]; isPickable?: boolean }>();
const emit = defineEmits<{ pick: [group: number] }>();
</script>

<template>
  <section class="px-2 pb-3">
    <ListSection :title="title" :detail="detail" heading-tag="h3" />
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
          <tr
            v-for="group in groups"
            :key="group.group"
            class="border-t border-border"
            :class="{ 'relative hover:bg-surface-2 pointer-coarse:h-11': isPickable }"
          >
            <th scope="row" class="py-1.5 text-left font-normal">
              <!-- Its press area is the whole row. -->
              <button
                v-if="isPickable"
                type="button"
                class="text-left after:absolute after:inset-0"
                @click="emit('pick', group.group)"
              >
                {{ group.title }}
              </button>
              <template v-else>{{ group.title }}</template>
            </th>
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
