<script setup lang="ts">
/**
 * A side panel's Share this view button, for its title bar. Desktop only: phones have Share in the bottom bar.
 */
import { toggleMapShare } from '~/stores/share';
import QuietIconButton from './QuietIconButton.vue';
</script>

<template>
  <!-- A wrapper, as the button's own display would win over `hidden`. -->
  <span class="hidden md:contents">
    <QuietIconButton
      icon="share"
      label="Share this view"
      title="Share this view"
      aria-haspopup="dialog"
      @click="toggleMapShare"
    />
  </span>
</template>
