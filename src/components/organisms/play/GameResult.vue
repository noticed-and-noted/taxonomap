<script setup lang="ts">
/** How the game ended: the marks to paste, the streak, and when the next board comes. */
import { useStore } from '@nanostores/vue';
import { computed, onMounted, ref } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { useTimedNotice } from '~/composables/useTimedNotice';
import { pluralise } from '~/lib/format';
import { $playRecord } from '~/stores/four-of-a-kind';

const props = defineProps<{
  isWon: boolean;
  mistakes: number;
  /** The result to paste. */
  result: string;
  /** Opened by its number: it doesn't count towards the streak. */
  isTrial: boolean;
}>();

const NOTICE_MS = 4000;

const record = useStore($playRecord);
const heading = ref<HTMLElement>();
const { notice, announce } = useTimedNotice(NOTICE_MS);

const title = computed(() => {
  if (!props.isWon) return 'Not this time';
  if (props.mistakes === 0) return 'Solved with no mistakes';
  return `Solved with ${props.mistakes} ${pluralise(props.mistakes, 'mistake')}`;
});
const marks = computed(() => props.result.split('\n').slice(1).join('\n'));

/** Copies the result, with a link to the game. */
async function copyResult() {
  try {
    await navigator.clipboard.writeText(`${props.result}\n${window.location.origin}${window.location.pathname}`);
    announce('Copied');
  } catch {
    announce('Couldn’t copy. Select the marks above instead.');
  }
}

// The tiles and buttons that had the focus are gone.
onMounted(() => heading.value?.focus());
</script>

<template>
  <section class="flex flex-col gap-2 text-sm">
    <h3 ref="heading" tabindex="-1" class="text-xl outline-none">{{ title }}</h3>
    <pre class="marks" aria-label="Your guesses">{{ marks }}</pre>
    <p v-if="isTrial" class="text-muted">This is a trial board, so it doesn’t count towards your streak.</p>
    <p v-else class="tabular-nums text-muted">
      Streak {{ record.streak }} · Solved {{ record.solved }} of {{ record.played }} · Next board tomorrow. You can miss
      a day and keep your streak.
    </p>
    <div class="flex items-center gap-3">
      <button type="button" class="tour-btn primary" @click="copyResult">
        <UiIcon name="share" size="1rem" />
        Copy result
      </button>
      <span role="status" class="text-muted">{{ notice }}</span>
    </div>
  </section>
</template>

<style scoped>
.marks {
  font-family: inherit;
  font-size: 1.125rem;
  line-height: 1.35;
}
</style>
