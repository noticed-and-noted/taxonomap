<script setup lang="ts">
/**
 * A panel's Share this view button, for its title bar (a phone sheet's too).
 */
import { toggleMapShare } from '~/stores/share';
import QuietIconButton from './QuietIconButton.vue';
</script>

<template>
  <QuietIconButton
    icon="share"
    label="Share this view"
    title="Share this view"
    aria-haspopup="dialog"
    @click="toggleMapShare"
  />
</template>
