<script setup lang="ts">
/** Sends a challenge or a result: the device's share sheet where there is one, else words and link copied together. */
import { computed, onMounted, ref } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';

const props = defineProps<{
  /** The button's label, e.g. "Send the challenge". */
  action: string;
  /** The words sent with the link. */
  words: string;
  /** The part of the link after the #. */
  fragment: string;
}>();

const status = ref('');
const canShare = ref(false);
onMounted(() => (canShare.value = typeof navigator.share === 'function'));

const link = computed(() => `${window.location.origin}${window.location.pathname}#${props.fragment}`);

/** Copies the words and link, ready to paste into a chat. */
async function copy() {
  try {
    await navigator.clipboard.writeText(`${props.words}\n${link.value}`);
    status.value = 'Copied. Paste it to a friend.';
  } catch {
    status.value = 'Couldn’t copy it. Select the link below instead.';
  }
}

async function send() {
  if (!canShare.value) return copy();
  try {
    await navigator.share({ text: props.words, url: link.value });
  } catch (error) {
    // Closing the share sheet rejects with AbortError: the viewer changed their mind, which needs no message.
    if (!(error instanceof DOMException && error.name === 'AbortError')) await copy();
  }
}

/** Selects the whole link, ready to copy by hand. */
const selectAll = (event: FocusEvent) => (event.target as HTMLInputElement).select();
</script>

<template>
  <div class="mx-auto max-w-xl rounded-lg border border-border bg-surface p-4">
    <p class="whitespace-pre-line text-sm">{{ words }}</p>
    <div class="mt-3 flex flex-wrap gap-2">
      <button type="button" class="primary-action" @click="send"><UiIcon name="share" />{{ action }}</button>
      <button v-if="canShare" type="button" class="row-action" @click="copy"><UiIcon name="link" />Copy</button>
    </div>
    <input class="link-box" type="text" readonly aria-label="Link" :value="link" @focus="selectAll" />
    <p class="mt-2 min-h-5 text-xs text-muted" role="status">{{ status }}</p>
  </div>
</template>

<style scoped>
.link-box {
  width: 100%;
  margin-top: 0.75rem;
  padding: 0.5rem 0.625rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
  color: var(--text-muted);
  font-size: 0.75rem;
  text-overflow: ellipsis;
}
</style>
