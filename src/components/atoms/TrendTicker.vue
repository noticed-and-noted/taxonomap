<script setup lang="ts">
/**
 * A stock-ticker style change: a triangle and how many more or fewer ("▲ 1.2K this year"), green when up, red when
 * down and quiet when unchanged. Nothing shows while the change is still loading or unknown. Since last year unless
 * `period` and `before` say otherwise ("vs Mar", "the month before").
 */
import { computed } from 'vue';
import { compact } from '~/lib/format';

const props = withDefaults(defineProps<{ change: number | null | undefined; period?: string; before?: string }>(), {
  period: 'this year',
  before: 'the year before',
});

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
    :title="`${WORDS[direction]} ${before}`"
  >
    <span aria-hidden="true">{{ ARROWS[direction] }}</span>
    {{ compact(Math.abs(change)) }}
    <span class="text-subtle">{{ period }}</span>
    <span class="sr-only">{{ WORDS[direction].toLowerCase() }} {{ before }}</span>
  </span>
</template>
