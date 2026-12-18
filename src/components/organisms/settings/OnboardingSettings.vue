<script setup lang="ts">
/** Settings entry for onboarding: restart the guided tour. */
import { restartTour } from '~/stores/onboarding';
</script>

<template>
  <div>
    <p class="filter-label">Getting started</p>
    <div class="flex flex-wrap gap-1.5">
      <button type="button" class="filter-key px-3" @click="restartTour">Restart tour</button>
    </div>
    <p class="filter-hint">A short walk through the map.</p>
  </div>
</template>
