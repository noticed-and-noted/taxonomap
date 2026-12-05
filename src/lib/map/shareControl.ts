/** The map's share button, a MapLibre control so it sits in the zoom and info stack and is styled with them. */
import type { IControl } from 'maplibre-gl';

const LABEL = 'Share this view';
const TIP_ID = 'share-control-tip';

/** A tip shown beside the button unasked: its words, and a picture of what the button makes. */
export interface ShareHint {
  text: string;
  preview?: { src: string; alt: string };
}

/** The share button's control, which can be turned off while there is nothing to share. */
export interface ShareControl extends IControl {
  /** Turns the button off with a tip saying why, or on again with null. */
  setBlockedReason: (reason: string | null) => void;
  /** Keeps a tip showing beside the button, unasked, or takes it away with null. */
  setHint: (hint: ShareHint | null) => void;
}

/** The share button, its icon drawn by MapCanvas's styles. */
function createButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'maplibregl-ctrl-share';
  button.setAttribute('aria-label', LABEL);
  button.setAttribute('aria-haspopup', 'dialog');
  const icon = document.createElement('span');
  icon.className = 'maplibregl-ctrl-icon';
  icon.setAttribute('aria-hidden', 'true');
  button.append(icon);
  return button;
}

/** The tip shown beside the button, by MapCanvas's styles, while it is hovered or focused. */
function createTip(): HTMLElement {
  const tip = document.createElement('span');
  tip.id = TIP_ID;
  tip.className = 'share-tip';
  tip.setAttribute('role', 'tooltip');
  return tip;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const CLOSE_PATH = 'M6 6l12 12M18 6 6 18';
const INFO_PATH = 'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18zM12 11v5M12 8h.01';

/** A house stroke icon, hidden from screen readers as its control or words carry the meaning. */
function createIcon(pathData: string): SVGSVGElement {
  const icon = document.createElementNS(SVG_NS, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', pathData);
  icon.append(path);
  return icon;
}

/**
 * The small close button on a hint, drawn as the house close icon.
 * @param onClose What a press does (puts the hint away).
 */
function createCloseButton(onClose: () => void): HTMLButtonElement {
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'share-tip-close';
  close.setAttribute('aria-label', 'Close tip');
  close.append(createIcon(CLOSE_PATH));
  close.addEventListener('click', onClose);
  return close;
}

/** The hint's picture, square, at the size MapCanvas's styles give it. */
function createPreview({ src, alt }: NonNullable<ShareHint['preview']>): HTMLImageElement {
  const preview = document.createElement('img');
  preview.className = 'share-tip-preview';
  preview.src = src;
  preview.alt = alt;
  return preview;
}

/** What the tip holds: its words, and for a hint, its info icon, picture and close button. */
interface TipContent {
  text: string;
  infoIcon?: SVGSVGElement;
  preview?: HTMLImageElement | undefined;
  closeButton?: HTMLButtonElement;
}

/** Shows the tip beside the button, or takes it away with null. */
function showTip(button: HTMLButtonElement, tip: HTMLElement, content: TipContent | null) {
  const words = document.createElement('span');
  words.className = 'share-tip-text';
  words.textContent = content?.text ?? '';
  const parts = [content?.infoIcon, words, content?.closeButton, content?.preview].filter((part) => part !== undefined);
  tip.replaceChildren(...parts);
  tip.classList.toggle('is-hint', content?.closeButton !== undefined);
  tip.classList.toggle('has-preview', content?.preview !== undefined);
  if (content === null) {
    button.removeAttribute('aria-describedby');
    tip.remove();
    return;
  }
  button.setAttribute('aria-describedby', TIP_ID);
  button.parentElement?.append(tip);
}

/**
 * The share button as a MapLibre control.
 * @param onClick What a press does (opens the share card).
 * @param onCloseHint What the hint's close button does.
 */
export function createShareControl(onClick: () => void, onCloseHint: () => void): ShareControl {
  const container = document.createElement('div');
  container.className = 'maplibregl-ctrl maplibregl-ctrl-group';
  const button = createButton();
  const tip = createTip();
  const closeButton = createCloseButton(onCloseHint);
  const infoIcon = createIcon(INFO_PATH);
  infoIcon.classList.add('share-tip-info');
  let isBlocked = false;

  function setBlockedReason(reason: string | null) {
    isBlocked = reason !== null;
    // The browser's own tooltip would show beside the tip.
    button.title = isBlocked ? '' : LABEL;
    // Not `disabled`, which would keep the keyboard from reaching the tip.
    button.setAttribute('aria-disabled', String(isBlocked));
    showTip(button, tip, reason === null ? null : { text: reason });
  }

  /** A hint never covers the reason the button is off. */
  function setHint(hint: ShareHint | null) {
    if (isBlocked) return;
    const preview = hint?.preview && createPreview(hint.preview);
    showTip(button, tip, hint && { text: hint.text, infoIcon, preview, closeButton });
  }

  button.addEventListener('click', () => {
    if (!isBlocked) onClick();
  });
  container.append(button);
  setBlockedReason(null);
  return {
    onAdd: () => container,
    onRemove: () => container.remove(),
    setBlockedReason,
    setHint,
  };
}
