/** The map's go-to-my-location button, a MapLibre control so it sits in the zoom and info stack and is styled with them. */
import type { IControl } from 'maplibre-gl';

export const LOCATE_LABEL = 'Go to my location';
const DENIED = 'Location is turned off for this site. Allow it in your browser’s settings.';
const UNAVAILABLE = 'Your location isn’t available right now.';
/** How long to wait for a location before calling it unavailable. */
const LOCATE_TIMEOUT_MS = 10_000;
/** How old a location the device already has may be and still be used, rather than reading a fresh one. */
const LOCATION_MAX_AGE_MS = 300_000;
const GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  timeout: LOCATE_TIMEOUT_MS,
  maximumAge: LOCATION_MAX_AGE_MS,
};

/** The locate button, its icon drawn by MapCanvas's styles. */
function createButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'maplibregl-ctrl-locate';
  button.title = LOCATE_LABEL;
  button.setAttribute('aria-label', LOCATE_LABEL);
  const icon = document.createElement('span');
  icon.className = 'maplibregl-ctrl-icon';
  icon.setAttribute('aria-hidden', 'true');
  button.append(icon);
  return button;
}

/**
 * Reads the device's location once.
 * @param onFound What to do with the location.
 * @param onSettled Called when the read ends: null on success, else why it failed.
 */
export function readLocation(onFound: (lng: number, lat: number) => void, onSettled: (failure: string | null) => void) {
  if (!('geolocation' in navigator)) return onSettled(UNAVAILABLE);
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      onSettled(null);
      onFound(coords.longitude, coords.latitude);
    },
    (positionError) => onSettled(positionError.code === positionError.PERMISSION_DENIED ? DENIED : UNAVAILABLE),
    GEO_OPTIONS,
  );
}

/**
 * The locate button as a MapLibre control: a press reads the location once and hands it on.
 * @param onFound What to do with the location (fly the map there).
 * @param onSettled Told how each read ended: null on success, else why it failed (to show it).
 */
export function createLocateControl(
  onFound: (lng: number, lat: number) => void,
  onSettled: (failure: string | null) => void = () => {},
): IControl {
  const container = document.createElement('div');
  container.className = 'maplibregl-ctrl maplibregl-ctrl-group';
  const button = createButton();

  /** Ends a read: the button is free again, its tip saying why it failed, if it did. */
  function settle(failure: string | null) {
    button.removeAttribute('aria-busy');
    button.title = failure ?? LOCATE_LABEL;
    onSettled(failure);
  }

  button.addEventListener('click', () => {
    if (button.hasAttribute('aria-busy')) return;
    button.setAttribute('aria-busy', 'true');
    readLocation(onFound, settle);
  });
  container.append(button);
  return { onAdd: () => container, onRemove: () => container.remove() };
}
