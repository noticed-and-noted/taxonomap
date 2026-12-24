<script setup lang="ts">
/** What the papers say about the turn just played, the biggest story first. */
import { computed } from 'vue';
import type { NewsItem } from '~/lib/patient-zero/types';

const props = defineProps<{ news: readonly NewsItem[]; year: number }>();

const lead = computed(() => props.news[0]!);
const rest = computed(() => props.news.slice(1));
/** Says how each story bears on the player without relying on colour. */
const MARKS = { good: '▲', bad: '▼', plain: '·' } as const;
const COLOURS = { good: 'text-gain', bad: 'text-danger', plain: 'text-subtle' } as const;
</script>

<template>
  <section aria-labelledby="outbreak-news" aria-live="polite">
    <h2 id="outbreak-news" class="sr-only">News, {{ year }}</h2>
    <p class="font-display text-xl leading-snug text-balance">{{ lead.text }}</p>
    <ul v-if="rest.length" class="mt-2 space-y-1 text-sm text-muted">
      <li v-for="story in rest" :key="story.text" class="flex gap-2">
        <span :class="COLOURS[story.tone]" class="w-3 shrink-0 text-center" aria-hidden="true">{{
          MARKS[story.tone]
        }}</span>
        {{ story.text }}
      </li>
    </ul>
  </section>
</template>
