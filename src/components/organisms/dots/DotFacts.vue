<script setup lang="ts">
/** A record's facts as rows, each a name beside its value, with any detail under it. */
import type { RecordFact } from '~/lib/map/dotRecord';

defineProps<{ facts: readonly RecordFact[] }>();
</script>

<template>
  <dl class="text-sm">
    <div v-for="fact in facts" :key="fact.label" class="fact">
      <dt class="text-subtle">{{ fact.label }}</dt>
      <dd class="min-w-0 wrap-anywhere">
        {{ fact.value }}
        <span v-if="fact.detail" class="block text-muted">{{ fact.detail }}</span>
      </dd>
    </div>
  </dl>
</template>

<style scoped>
.fact {
  display: grid;
  grid-template-columns: 5.75rem minmax(0, 1fr);
  gap: 0.75rem;
  padding: 0.5rem 0;
}
.fact + .fact {
  border-top: 1px solid var(--border);
}
</style>
