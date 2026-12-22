/** The path to the open group as the one-line bar over the chart shows it. */
import { textWidth } from './label-fit';
import { displayName, pathTo, type TreeNode } from './model';

/** A step on the path. A scientific name is set in italics. */
export interface PathStep {
  node: TreeNode;
  label: string;
  isScientific: boolean;
}

/** The path in full, up to this many steps; a longer one keeps its first step and its last two. */
const MAX_STEPS = 4;
const STEPS_AFTER_FOLD = 2;
const STEP_FONT_PX = 14;
/** A step's padding and the arrow after it. */
const STEP_SURROUND_PX = 20;

/**
 * The steps from Life to a group. A group with its sub-group's English name (the family and genus both "Crows") goes
 * by its scientific one, so no name follows itself.
 */
export function pathSteps(node: TreeNode): PathStep[] {
  const path = pathTo(node);
  return path.map((step, index) => {
    const next = path[index + 1];
    const isRepeated = next !== undefined && displayName(next) === displayName(step);
    const isScientific = step.rank !== 'ROOT' && (!step.common || isRepeated);
    return { node: step, label: isScientific ? step.name : displayName(step), isScientific };
  });
}

/**
 * The steps to show before and after the "…" that stands for the ones between; all are `before` on a short path, or
 * where the bar has the room for a longer one.
 * @param room The width for the steps, in px.
 */
export function foldPath(steps: readonly PathStep[], room = 0): { before: PathStep[]; after: PathStep[] } {
  const wholeWidth = steps.reduce((total, step) => total + textWidth(step.label, STEP_FONT_PX) + STEP_SURROUND_PX, 0);
  if (steps.length <= MAX_STEPS || wholeWidth <= room) return { before: [...steps], after: [] };
  return { before: steps.slice(0, 1), after: steps.slice(-STEPS_AFTER_FOLD) };
}
