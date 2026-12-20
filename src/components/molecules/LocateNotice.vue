<script setup lang="ts">
/**
 * Note shown when a locate button found no location, saying why: a tooltip alone never shows on a phone.
 * Dismissing it, or a later read that works, clears it.
 */
import { useStore } from '@nanostores/vue';

import Notice from '~/components/atoms/Notice.vue';
import { $locateFailure } from '~/stores/fly-to-location';

const failure = useStore($locateFailure);

const dismiss = () => $locateFailure.set(null);
</script>

<template>
  <Notice action="Dismiss" @act="dismiss">{{ failure }}</Notice>
</template>
