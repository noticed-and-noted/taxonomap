<script setup lang="ts">
/** Who eats whom: every species in its tier, as big as it is common, with lines to what it feeds on. */
import { computed } from 'vue';
import type { Species } from '~/lib/rewild/types';
import type { Year } from '~/lib/rewild/ecology';
import { webLinks, webNodes, type WebLink } from '~/lib/rewild/web';
import RewildSpeciesPhoto from './RewildSpeciesPhoto.vue';

const props = defineProps<{ cast: readonly Species[]; year: Year; picked: number | null }>();
defineEmits<{ pick: [place: number] }>();

const nodes = computed(() => webNodes(props.cast));
const links = computed(() => webLinks(props.cast, nodes.value));

const isLiving = (place: number) => props.year.numbers[place]! > 0;
const touches = ({ eater, eaten }: WebLink) => eater.place === props.picked || eaten.place === props.picked;

function strengthOf(link: WebLink): string {
  const isAlive = isLiving(link.eater.place) && isLiving(link.eaten.place);
  if (props.picked !== null) return touches(link) ? 'is-picked' : 'is-faint';
  return isAlive ? 'is-alive' : 'is-faint';
}

/** From half size when barely there to full size when common. */
const scaleOf = (place: number) => 0.55 + 0.45 * props.year.numbers[place]!;
</script>

<template>
  <div class="web">
    <svg class="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <line
        v-for="link in links"
        :key="`${link.eater.place}-${link.eaten.place}`"
        :x1="link.eater.x"
        :y1="link.eater.y"
        :x2="link.eaten.x"
        :y2="link.eaten.y"
        :class="strengthOf(link)"
      />
    </svg>
    <button
      v-for="node in nodes"
      :key="node.place"
      type="button"
      class="node"
      :class="{ 'is-gone': !isLiving(node.place), 'is-picked': node.place === picked }"
      :style="{ left: `${node.x}%`, top: `${node.y}%`, '--scale': scaleOf(node.place) }"
      :aria-label="`${cast[node.place]!.english}${isLiving(node.place) ? '' : ', not here'}`"
      :aria-pressed="node.place === picked"
      @click="$emit('pick', node.place)"
    >
      <RewildSpeciesPhoto :species="cast[node.place]!" class="photo" />
      <span class="name">{{ cast[node.place]!.english }}</span>
    </button>
  </div>
</template>

<style scoped>
.web {
  position: absolute;
  inset: 4.5rem 0.75rem 1.25rem;
}

line {
  stroke: var(--border-strong);
  stroke-width: 1px;
  vector-effect: non-scaling-stroke;
  transition: opacity var(--dur) var(--ease);
}

line.is-alive {
  stroke: var(--ramp-4);
  opacity: 0.8;
}

line.is-faint {
  opacity: 0.35;
}

line.is-picked {
  stroke: var(--accent);
  stroke-width: 2px;
}

.node {
  position: absolute;
  width: 2.75rem;
  height: 2.75rem;
  transform: translate(-50%, -50%);
}

.photo {
  display: block;
  width: 100%;
  height: 100%;
  border: 2px solid var(--bg);
  border-radius: 50%;
  transform: scale(var(--scale));
  transition: transform var(--dur-slow) var(--ease);
}

.is-gone .photo {
  border: 2px dashed var(--border-strong);
  filter: grayscale(1);
  opacity: 0.45;
}

.node.is-picked .photo {
  border-color: var(--accent);
}

.name {
  position: absolute;
  top: 100%;
  left: 50%;
  z-index: 1;
  display: none;
  padding: 0 0.375rem;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
  color: var(--text);
  font-size: 0.75rem;
  white-space: nowrap;
  transform: translateX(-50%);
}

.node:is(:hover, :focus-visible, .is-picked) {
  z-index: 2;
}

.node:is(:hover, :focus-visible, .is-picked) .name {
  display: block;
}

@media (max-width: 767.98px) {
  .web {
    inset: 3.75rem 0.25rem 0.75rem;
  }

  .node {
    width: 1.875rem;
    height: 1.875rem;
  }
}
</style>
