<script setup lang="ts">
/** Settings entry for onboarding: restart the guided tour. */
import FieldRow from '~/components/atoms/FieldRow.vue';
import { restartTour } from '~/stores/onboarding';
</script>

<template>
  <FieldRow label="A short walk through the map">
    <button type="button" class="row-action" @click="restartTour">Restart tour</button>
  </FieldRow>
</template>
