<script setup lang="ts">
/**
 * A stock-ticker style change since last year: a triangle and how many more or fewer ("▲ 1.2K"), green when
 * up, red when down and quiet when unchanged. Nothing shows while the change is still loading or unknown.
 */
import { computed } from 'vue';
import { compact } from '~/lib/format';

const props = defineProps<{ change: number | null | undefined }>();

const direction = computed(() => {
  if (!props.change) return 'flat';
  return props.change > 0 ? 'up' : 'down';
});
const ARROWS = { up: '▲', down: '▼', flat: '▬' } as const;
const COLOURS = { up: 'text-gain', down: 'text-danger', flat: 'text-subtle' } as const;
const WORDS = { up: 'More than', down: 'Fewer than', flat: 'Same as' } as const;
</script>

<template>
  <span
    v-if="change !== null && change !== undefined"
    class="text-xs leading-4 whitespace-nowrap tabular-nums"
    :class="COLOURS[direction]"
    :title="`${WORDS[direction]} the year before`"
  >
    <span aria-hidden="true">{{ ARROWS[direction] }}</span>
    {{ compact(Math.abs(change)) }}
    <span class="text-subtle">this year</span>
    <span class="sr-only">{{ WORDS[direction].toLowerCase() }} the year before</span>
  </span>
</template>
