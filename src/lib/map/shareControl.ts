/** The map's share button, a MapLibre control so it sits in the zoom and info stack and is styled with them. */
import type { IControl } from 'maplibre-gl';

const LABEL = 'Share this view';
const TIP_ID = 'share-control-tip';

/** The share button's control, which can be turned off while there is nothing to share. */
export interface ShareControl extends IControl {
  /** Turns the button off with a tip saying why, or on again with null. */
  setBlockedReason: (reason: string | null) => void;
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

/**
 * The share button as a MapLibre control.
 * @param onClick What a press does (opens the share card).
 */
export function createShareControl(onClick: () => void): ShareControl {
  const container = document.createElement('div');
  container.className = 'maplibregl-ctrl maplibregl-ctrl-group';
  const button = createButton();
  const tip = createTip();
  let isBlocked = false;

  function setBlockedReason(reason: string | null) {
    isBlocked = reason !== null;
    tip.textContent = reason;
    // The browser's own tooltip would show beside the tip.
    button.title = isBlocked ? '' : LABEL;
    // Not `disabled`, which would keep the keyboard from reaching the tip.
    button.setAttribute('aria-disabled', String(isBlocked));
    if (isBlocked) {
      button.setAttribute('aria-describedby', TIP_ID);
      container.append(tip);
    } else {
      button.removeAttribute('aria-describedby');
      tip.remove();
    }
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
  };
}
