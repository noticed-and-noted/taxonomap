/**
 * The globe as MapLibre draws it looking straight down (the app never tilts it), in closed form: which place a pixel
 * shows, where a place falls and when the globe fills the canvas. MapLibre's own project and unproject give the same
 * answers one call at a time, but each inverts matrices, and finding the tiles in view while dragging takes hundreds.
 */
import type { Map as MlMap } from 'maplibre-gl';
import type { LngLat } from './occGrid';

const DEGREE = Math.PI / 180;
/** MapLibre's world is this many px round at zoom 0. */
const WORLD_PX = 512;
/** From this zoom MapLibre starts flattening the globe into Mercator, which this doesn't follow. */
const FLATTENS_FROM_ZOOM = 11;
/** How far past the horizon, in degrees, a place still counts as on the near side: cells there are a sliver. */
const HORIZON_SLACK_DEGREES = 0.5;

/** Where places and pixels fall on the globe, seen from straight above its centre. */
export interface GlobeView {
  /** The place under a pixel, or null when the pixel is off the globe. */
  placeAt: (pixelX: number, pixelY: number) => LngLat | null;
  /** Whether a place is on the canvas and on the globe's near side. */
  isOnScreen: (place: LngLat) => boolean;
}

/** The parts of the map the view is worked out from. */
type GlobeMap = Pick<
  MlMap,
  'getProjection' | 'getZoom' | 'getCenter' | 'getBearing' | 'getPitch' | 'getCanvas' | 'getVerticalFieldOfView'
>;

/** The camera's height above the globe's surface, in px. */
const cameraHeight = (canvasHeight: number, fieldOfViewDegrees: number) =>
  canvasHeight / 2 / Math.tan((fieldOfViewDegrees / 2) * DEGREE);

/** Whether MapLibre is drawing a true globe, upright and seen from straight above. */
function isPlainGlobe(map: GlobeMap): boolean {
  return (
    map.getProjection()?.type === 'globe' &&
    map.getZoom() < FLATTENS_FROM_ZOOM &&
    map.getBearing() === 0 &&
    map.getPitch() === 0
  );
}

/** The globe's size on screen and the camera's distance from it, in px, with the centre's latitude. */
function globeCamera(map: GlobeMap) {
  const { clientWidth: width, clientHeight: height } = map.getCanvas();
  const { lng: centreLng, lat: centreLat } = map.getCenter();
  const sinCentre = Math.sin(centreLat * DEGREE);
  const cosCentre = Math.cos(centreLat * DEGREE);
  const radius = (WORLD_PX * 2 ** map.getZoom()) / (2 * Math.PI) / cosCentre;
  const surfaceDistance = cameraHeight(height, map.getVerticalFieldOfView());
  const centreDistance = surfaceDistance + radius;
  return { width, height, centreLng, sinCentre, cosCentre, radius, surfaceDistance, centreDistance };
}

/**
 * The map's globe view as it is now; it doesn't follow the map as it moves.
 * @returns The view, or null when the map isn't a plain globe, so MapLibre must be asked instead.
 */
export function globeView(map: GlobeMap): GlobeView | null {
  if (!isPlainGlobe(map)) return null;
  const { width, height, centreLng, sinCentre, cosCentre, radius, surfaceDistance, centreDistance } = globeCamera(map);
  const horizonDegrees = Math.acos(radius / centreDistance) / DEGREE + HORIZON_SLACK_DEGREES;
  const cosHorizon = Math.cos(horizonDegrees * DEGREE);

  /** How far along the ray through a pixel (1 being the plane the canvas lies in) the globe is; NaN past its rim. */
  const reach = (right: number, up: number) => {
    const raySquared = right ** 2 + up ** 2 + surfaceDistance ** 2;
    const toward = centreDistance * surfaceDistance;
    return (toward - Math.sqrt(toward ** 2 - raySquared * (centreDistance ** 2 - radius ** 2))) / raySquared;
  };

  return {
    placeAt: (pixelX, pixelY) => {
      const right = pixelX - width / 2;
      const up = height / 2 - pixelY;
      const along = reach(right, up);
      if (Number.isNaN(along)) return null;
      // The point on a globe of radius 1: to the right, up the screen and towards the camera.
      const east = (along * right) / radius;
      const north = (along * up) / radius;
      const facing = (centreDistance - along * surfaceDistance) / radius;
      const sinLat = Math.max(-1, Math.min(1, north * cosCentre + facing * sinCentre));
      const turn = Math.atan2(east, facing * cosCentre - north * sinCentre);
      return [centreLng + turn / DEGREE, Math.asin(sinLat) / DEGREE];
    },
    isOnScreen: ([lng, lat]) => {
      const sinLat = Math.sin(lat * DEGREE);
      const cosLat = Math.cos(lat * DEGREE);
      const cosTurn = Math.cos((lng - centreLng) * DEGREE);
      const facing = sinLat * sinCentre + cosLat * cosCentre * cosTurn;
      if (facing < cosHorizon) return false;
      const scale = (surfaceDistance * radius) / (centreDistance - radius * facing);
      const right = scale * cosLat * Math.sin((lng - centreLng) * DEGREE);
      const up = scale * (sinLat * cosCentre - cosLat * sinCentre * cosTurn);
      return Math.abs(right) <= width / 2 && Math.abs(up) <= height / 2;
    },
  };
}

/**
 * The zoom from which the globe covers the whole canvas, corners too, wherever it is centred: it is drawn smallest
 * centred on the equator, so that sets it.
 */
export function globeFillsFromZoom(map: Pick<MlMap, 'getCanvas' | 'getVerticalFieldOfView'>): number {
  const { clientWidth: width, clientHeight: height } = map.getCanvas();
  const corner = Math.hypot(width, height) / 2;
  const share = corner ** 2 / cameraHeight(height, map.getVerticalFieldOfView());
  // The radius whose horizon, seen from the camera, falls on the corners.
  const radius = share + Math.sqrt(share ** 2 + corner ** 2);
  return Math.log2((2 * Math.PI * radius) / WORLD_PX);
}
