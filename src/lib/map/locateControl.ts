/** The map's go-to-my-location button, a MapLibre control so it sits in the zoom and info stack and is styled with them. */
import type { IControl } from 'maplibre-gl';

const LABEL = 'Go to my location';
const DENIED = 'Location permission was declined';
const UNAVAILABLE = 'Your location isn’t available right now';
const GEO_OPTIONS: PositionOptions = { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 };

/** The locate button, its icon drawn by MapCanvas's styles. */
function createButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'maplibregl-ctrl-locate';
  button.title = LABEL;
  button.setAttribute('aria-label', LABEL);
  const icon = document.createElement('span');
  icon.className = 'maplibregl-ctrl-icon';
  icon.setAttribute('aria-hidden', 'true');
  button.append(icon);
  return button;
}

/**
 * The locate button as a MapLibre control: a press reads the location once and hands it on.
 * @param onFound What to do with the location (fly the map there).
 */
export function createLocateControl(onFound: (lng: number, lat: number) => void): IControl {
  const container = document.createElement('div');
  container.className = 'maplibregl-ctrl maplibregl-ctrl-group';
  const button = createButton();

  /** Ends a read: the button is free again, its tip saying why it failed, if it did. */
  function settle(failure: string | null) {
    button.removeAttribute('aria-busy');
    button.title = failure ?? LABEL;
  }

  button.addEventListener('click', () => {
    if (button.hasAttribute('aria-busy')) return;
    if (!('geolocation' in navigator)) return settle(UNAVAILABLE);
    button.setAttribute('aria-busy', 'true');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        settle(null);
        onFound(coords.longitude, coords.latitude);
      },
      (positionError) => settle(positionError.code === positionError.PERMISSION_DENIED ? DENIED : UNAVAILABLE),
      GEO_OPTIONS,
    );
  });
  container.append(button);
  return { onAdd: () => container, onRemove: () => container.remove() };
}
