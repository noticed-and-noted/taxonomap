/** Whether a group's name fits a chart's slice or block, estimated from its letters: nothing is measured on the page. */

/** An average letter's width, in ems, erring wide so that a name said to fit does. */
const LETTER_EM = 0.6;
export const LINE_HEIGHT = 1.2;

/** About how wide a text is, in px. */
export const textWidth = (text: string, fontPx: number) => text.length * LETTER_EM * fontPx;

/** How many lines a name wraps to in a width; null when one of its words is wider than that. */
export function linesIn(name: string, width: number, fontPx: number): number | null {
  let lines = 1;
  let line = '';
  for (const word of name.split(' ')) {
    if (textWidth(word, fontPx) > width) return null;
    const longer = line ? `${line} ${word}` : word;
    const isWrapped = textWidth(longer, fontPx) > width;
    if (isWrapped) lines++;
    line = isWrapped ? word : longer;
  }
  return lines;
}
