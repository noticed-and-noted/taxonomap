<script setup lang="ts">
/** Before the dive: how it works, the clock's switch, and the button that starts it or picks it up again. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import ToggleSwitch from '~/components/atoms/ToggleSwitch.vue';
import { SECONDS_PER_QUESTION } from '~/composables/useDeepDive';
import { $isUntimed, setUntimed } from '~/stores/deep-record';

defineProps<{ questionCount: number; answeredCount: number; isLoading: boolean }>();
const emit = defineEmits<{ start: [] }>();

const isUntimed = useStore($isUntimed);
const isTimed = computed({
  get: () => !isUntimed.value,
  set: (value) => setUntimed(!value),
});
</script>

<template>
  <div>
    <h2 class="font-display text-2xl">How to dive</h2>
    <ol class="mt-3 list-decimal space-y-2 pl-5 text-muted">
      <li>You get {{ questionCount }} questions. Answer each with one species.</li>
      <li>The fewer records your species has, the deeper you go.</li>
      <li>Your first answer that fits is final. Wrong ones cost only time.</li>
    </ol>
    <p class="mt-3 text-sm text-subtle">
      Common and scientific names both work. Few records means few people have logged a species, not that it’s rare.
    </p>
    <ToggleSwitch
      v-if="!answeredCount"
      v-model="isTimed"
      class="mt-4"
      label="Timer"
      :detail="`${SECONDS_PER_QUESTION} seconds for each question`"
    />
    <button
      type="button"
      class="mt-5 min-h-11 rounded-md bg-accent px-5 font-medium text-accent-contrast"
      :aria-disabled="isLoading"
      @click="emit('start')"
    >
      {{ answeredCount ? `Carry on from question ${answeredCount + 1}` : 'Start the dive' }}
    </button>
  </div>
</template>
