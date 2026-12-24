/** The file formats a still share image can be saved in, and which of them this browser can write. */

/** Each format's MIME type, file extension and label. */
export const SHARE_FORMATS = {
  png: { type: 'image/png', extension: 'png', label: 'PNG' },
  jpg: { type: 'image/jpeg', extension: 'jpg', label: 'JPG' },
  webp: { type: 'image/webp', extension: 'webp', label: 'WebP' },
  avif: { type: 'image/avif', extension: 'avif', label: 'AVIF' },
} as const;

export type ShareFormat = keyof typeof SHARE_FORMATS;

export const SHARE_FORMAT_NAMES = Object.keys(SHARE_FORMATS) as ShareFormat[];

/**
 * The formats this browser's canvas can encode. A canvas asked for a type it can't write hands back a PNG instead,
 * so a tiny canvas is asked for each and the answer's type checked.
 */
export function encodableFormats(): ShareFormat[] {
  const probe = document.createElement('canvas');
  probe.width = 1;
  probe.height = 1;
  return SHARE_FORMAT_NAMES.filter((name) =>
    probe.toDataURL(SHARE_FORMATS[name].type).startsWith(`data:${SHARE_FORMATS[name].type}`),
  );
}

/** The canvas as a file in the format (at the browser's default quality for the lossy ones). */
export function encodeCanvas(canvas: HTMLCanvasElement, format: ShareFormat): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The image could not be saved'))),
      SHARE_FORMATS[format].type,
    ),
  );
}
