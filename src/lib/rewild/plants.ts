/** Draws each form of plant, its foot at 0,0 and one unit tall, so the caller only moves and scales. */
import type { ValleyColours } from './colours';
import type { Form } from './types';

type Pen = CanvasRenderingContext2D;
type Leaves = 'leaf' | 'leafPale';
/** A round patch: its middle, across and up from the foot, then half its width and height. */
type Patch = readonly [across: number, up: number, halfWidth: number, halfHeight: number];

const FULL_TURN = Math.PI * 2;

/** Fills round patches of leaves. */
function patches(pen: Pen, colour: string, crown: readonly Patch[]): void {
  pen.fillStyle = colour;
  for (const [across, up, halfWidth, halfHeight] of crown) {
    pen.beginPath();
    pen.ellipse(across, -up, halfWidth, halfHeight, 0, 0, FULL_TURN);
    pen.fill();
  }
}

/** Fills a trunk that narrows as it rises. */
function trunk(pen: Pen, colour: string, foot: number, top: number, height: number): void {
  pen.fillStyle = colour;
  pen.beginPath();
  pen.moveTo(-foot, 0);
  pen.lineTo(-top, -height);
  pen.lineTo(top, -height);
  pen.lineTo(foot, 0);
  pen.fill();
}

const BLADES = [-0.45, -0.22, 0, 0.2, 0.42];

function tuft(pen: Pen, colour: string): void {
  pen.fillStyle = colour;
  for (const lean of BLADES) {
    pen.beginPath();
    pen.moveTo(lean * 0.3 - 0.06, 0);
    pen.quadraticCurveTo(lean * 0.4, -0.6, lean, Math.abs(lean) - 1);
    pen.quadraticCurveTo(lean * 0.4 + 0.1, -0.5, lean * 0.3 + 0.06, 0);
    pen.fill();
  }
}

function bloom(pen: Pen, colour: string, petals: string): void {
  tuft(pen, colour);
  patches(pen, petals, [
    [-0.42, 0.62, 0.15, 0.13],
    [0, 0.98, 0.17, 0.15],
    [0.4, 0.66, 0.15, 0.13],
  ]);
}

const TIERS: readonly (readonly [foot: number, top: number, half: number])[] = [
  [0.2, 0.62, 0.24],
  [0.42, 0.82, 0.19],
  [0.64, 1, 0.13],
];

function conifer(pen: Pen, colour: string, bark: string): void {
  trunk(pen, bark, 0.035, 0.025, 0.4);
  pen.fillStyle = colour;
  for (const [foot, top, half] of TIERS) {
    pen.beginPath();
    pen.moveTo(-half, -foot);
    pen.lineTo(0, -top);
    pen.lineTo(half, -foot);
    pen.fill();
  }
}

interface TreeForm {
  trunk?: readonly [foot: number, top: number, height: number];
  crown: readonly Patch[];
}

/** The forms that are only a trunk and round patches of leaves. */
const TREE_FORMS: Readonly<Record<'bush' | 'slim' | 'round' | 'umbrella' | 'baobab', TreeForm>> = {
  bush: {
    crown: [
      [-0.42, 0.36, 0.42, 0.36],
      [0.4, 0.34, 0.42, 0.34],
      [0, 0.6, 0.46, 0.4],
    ],
  },
  slim: {
    trunk: [0.022, 0.014, 0.5],
    crown: [
      [0, 0.6, 0.15, 0.36],
      [0.03, 0.78, 0.1, 0.22],
    ],
  },
  round: {
    trunk: [0.045, 0.03, 0.5],
    crown: [
      [-0.17, 0.58, 0.2, 0.19],
      [0.18, 0.6, 0.2, 0.19],
      [0, 0.76, 0.24, 0.23],
    ],
  },
  umbrella: {
    trunk: [0.035, 0.02, 0.8],
    crown: [
      [0, 0.84, 0.42, 0.09],
      [-0.1, 0.92, 0.26, 0.08],
    ],
  },
  baobab: {
    trunk: [0.15, 0.1, 0.78],
    crown: [
      [-0.2, 0.84, 0.16, 0.07],
      [0.2, 0.86, 0.16, 0.07],
      [0, 0.93, 0.2, 0.07],
    ],
  },
};

/** Draws a plant of some form. */
export function drawPlant(pen: Pen, form: Form, leaves: Leaves, colours: ValleyColours): void {
  const colour = colours[leaves];
  if (form === 'tuft') return tuft(pen, colour);
  if (form === 'bloom') return bloom(pen, colour, colours.bloom);
  if (form === 'conifer') return conifer(pen, colour, colours.trunk);
  const { trunk: stem, crown } = TREE_FORMS[form];
  if (stem) trunk(pen, colours.trunk, ...stem);
  patches(pen, colour, crown);
}
