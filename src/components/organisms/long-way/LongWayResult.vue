<script setup lang="ts">
/** What the last choice did, kept in view above the next one. */
import type { Game } from '~/lib/long-way/types';

defineProps<{ result: NonNullable<Game['result']> }>();

const signed = (value: number) => `${value > 0 ? '+' : '−'}${Math.abs(Math.round(value))}`;
</script>

<template>
  <p
    class="mb-3 border-l-2 pl-3 text-sm"
    :class="result.tone === 'bad' ? 'border-danger' : 'border-border-strong'"
    role="status"
  >
    {{ result.text }}
    <span v-if="Math.round(result.energy)" class="whitespace-nowrap text-muted tabular-nums">
      {{ signed(result.energy) }} energy
    </span>
    <span v-if="result.health" class="whitespace-nowrap text-muted">{{ signed(result.health) }} health</span>
  </p>
</template>
