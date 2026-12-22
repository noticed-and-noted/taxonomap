/**
 * Drag and spin for a dial of steps under a fixed marker: the dial follows a pointer dragged along it, picking the
 * step under the marker as it goes, and a flick spins it on, coasting to a stop on a step.
 */
import { computed, ref, type Ref } from 'vue';

/** How far a pointer moves before a press counts as a drag rather than a tap on a step. */
const DRAG_THRESHOLD_PX = 4;
/** How long a flick coasts on at the speed it was let go, which sets how far a spin carries. */
const COAST_MS = 220;
/** A pointer held still this long before letting go has stopped, so the dial doesn't coast. */
const STILL_MS = 80;
/** How much each new pointer move counts towards the speed, smoothing out jittery samples. */
const VELOCITY_WEIGHT = 0.7;

/** What the dial tells its spin. */
export interface DialSpinOptions {
  /** The width of one step, in px. */
  stepPx: number;
  /** The dial's resting position, in steps. */
  position: Ref<number>;
  /** Keeps a position on the dial: unchanged where it loops round, held within its ends where it doesn't. */
  clampPosition: (position: number) => number;
  /** Moves the dial to a slot and picks its step. */
  pickSlot: (slot: number) => void;
  /** Called as a drag starts, to stop playback. */
  onDragStart: () => void;
}

/** A press on the dial: where it started, and how fast it was last moving (px a millisecond). */
interface Press {
  pointerId: number;
  startX: number;
  startPosition: number;
  lastX: number;
  lastTime: number;
  velocity: number;
}

/** Follows a pointer along the dial; returns the position to draw it at and the handlers for the dial. */
export function useDialSpin(options: DialSpinOptions) {
  /** Where the dial sits under a dragging pointer, between steps as it moves; null while nothing drags it. */
  const dragPosition = ref<number | null>(null);
  /** Where a released spin began coasting, so the dial can draw every step it slides past; null at rest. */
  const coastStart = ref<number | null>(null);
  let press: Press | null = null;

  const shownPosition = computed(() => dragPosition.value ?? options.position.value);
  const isDragging = computed(() => dragPosition.value !== null);
  /** True while a released spin coasts to its stop, which the dial animates more slowly. */
  const isSettling = computed(() => coastStart.value !== null);

  /** Starts watching a press; it becomes a drag once it moves past the threshold. */
  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    const { pointerId, clientX, timeStamp } = event;
    press = {
      pointerId,
      startX: clientX,
      startPosition: options.position.value,
      lastX: clientX,
      lastTime: timeStamp,
      velocity: 0,
    };
  }

  /** Moves the dial with a dragging pointer, picking each step as it reaches the marker. */
  function onPointerMove(event: PointerEvent) {
    if (press?.pointerId !== event.pointerId) return;
    if (!isDragging.value) {
      if (Math.abs(event.clientX - press.startX) < DRAG_THRESHOLD_PX) return;
      // Captured only once it's a drag, so a tap still lands on the step it was on.
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      coastStart.value = null;
      options.onDragStart();
    }
    trackVelocity(press, event);
    dragPosition.value = options.clampPosition(press.startPosition - (event.clientX - press.startX) / options.stepPx);
    const nearest = Math.round(dragPosition.value);
    if (nearest !== options.position.value) options.pickSlot(nearest);
  }

  /** Lets go of a drag: the dial coasts on by its speed and settles on the nearest step. */
  function onPointerUp(event: PointerEvent) {
    if (press?.pointerId !== event.pointerId) return;
    const released = dragPosition.value;
    const isStill = event.timeStamp - press.lastTime > STILL_MS;
    const velocity = isStill ? 0 : press.velocity;
    press = null;
    // A tap: the step's own click picks it.
    if (released === null) return;
    const target = Math.round(options.clampPosition(released - (velocity * COAST_MS) / options.stepPx));
    // Already resting on its step, the dial has nothing to animate, so no transition would end the settling.
    coastStart.value = target !== released ? released : null;
    dragPosition.value = null;
    options.pickSlot(target);
  }

  /** Ends the slower animation once the dial has come to rest. */
  const onSettled = () => (coastStart.value = null);

  return { shownPosition, coastStart, isDragging, isSettling, onPointerDown, onPointerMove, onPointerUp, onSettled };
}

/** Updates a press's speed from its latest move, smoothed so one jittery sample doesn't fling the dial. */
function trackVelocity(press: Press, event: PointerEvent) {
  const elapsed = event.timeStamp - press.lastTime;
  if (elapsed > 0) {
    const latest = (event.clientX - press.lastX) / elapsed;
    press.velocity = VELOCITY_WEIGHT * latest + (1 - VELOCITY_WEIGHT) * press.velocity;
  }
  press.lastX = event.clientX;
  press.lastTime = event.timeStamp;
}
