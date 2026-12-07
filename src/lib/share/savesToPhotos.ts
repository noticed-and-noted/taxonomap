/**
 * Whether the share card should save its image through the share sheet: on iPhone and iPad a download lands in Files,
 * and the share sheet's Save Image is the only way a web page can put it in Photos.
 */

/** iPadOS asks for desktop pages by default, so its Safari reports a Mac; only a touch screen tells them apart. */
const IPAD_AS_MAC_TOUCH_POINTS = 1;

/**
 * Whether the device is an iPhone, iPad or iPod, whose Photos only the share sheet can reach.
 * @param userAgent The browser's user agent.
 * @param maxTouchPoints How many touches the screen takes at once (`navigator.maxTouchPoints`).
 */
export function savesToPhotos(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/.test(userAgent)) return true;
  return /Macintosh/.test(userAgent) && maxTouchPoints > IPAD_AS_MAC_TOUCH_POINTS;
}
