/**
 * lib/head/imageUpload.ts
 *
 * Turns a user-picked image file into a data-URL mask the overlay compositor
 * can draw. Data-URL rather than a blob URL because the mask is cached by
 * source string and must survive a canvas `crossOrigin` draw without a fetch.
 *
 * Two normalisations happen here, once, rather than in the compositor (which
 * re-runs on every tint / opacity / blend edit):
 *
 * - The artwork is fitted into `FIT_FRACTION` of a square canvas, centred. A
 *   raw upload drawn edge-to-edge would wash the whole face.
 * - An opaque file is treated as ink on paper: alpha becomes `255 - luminance`,
 *   so a white background turns transparent and dark line art becomes the
 *   painted area. A file that already carries real transparency is trusted and
 *   only has its RGB dropped, because `compositeOverlays` floods `layer.color`
 *   through alpha — the image's own colour could never survive anyway.
 *
 * `ponytail:` ceiling — the result lives in memory only; `lib/session.ts`
 * strips upload layers before persisting, so an uploaded ink is gone on reload
 * and is not carried by an exported preset. Upgrade path: IndexedDB blob store
 * keyed by an id, when users ask to keep their uploads.
 */

const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const CANVAS_SIZE = 1024;
/** Fraction of the canvas the artwork occupies; the rest is a clear margin. */
const FIT_FRACTION = 0.38;
/** Luminance at or below this reads as full ink, not a faint wash. */
const NOISE_FLOOR = 10;
/** Matches `maskHasAlpha`'s threshold in `lib/head/overlayLayers.ts`. */
const ALPHA_THRESHOLD = 200;

function decode(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = src;
  });
}

/** True when the buffer already carries real transparency. */
function hasTransparency(d: Uint8ClampedArray): boolean {
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] < ALPHA_THRESHOLD) return true;
  }
  return false;
}

/**
 * Fits `file` into a square canvas, centres it, converts an opaque picture to
 * ink-on-transparency, and encodes the result as a webp data-URL.
 * Returns `null` for a non-image, an oversized source, or a decode failure.
 */
export async function toOverlayDataUrl(file: File, max = CANVAS_SIZE): Promise<string | null> {
  if (!file.type.startsWith('image/')) return null;
  if (file.size > MAX_SOURCE_BYTES) return null;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await decode(objectUrl);
    if (!img || !img.naturalWidth) return null;

    const canvas = document.createElement('canvas');
    canvas.width = max;
    canvas.height = max;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const box = max * FIT_FRACTION;
    const ratio = Math.min(box / img.naturalWidth, box / img.naturalHeight);
    const width = Math.max(1, Math.round(img.naturalWidth * ratio));
    const height = Math.max(1, Math.round(img.naturalHeight * ratio));
    ctx.drawImage(
      img,
      Math.round((max - width) / 2),
      Math.round((max - height) / 2),
      width,
      height,
    );

    const imageData = ctx.getImageData(0, 0, max, max);
    const d = imageData.data;
    const keepAlpha = hasTransparency(d);
    for (let i = 0; i < d.length; i += 4) {
      if (!keepAlpha) {
        const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        d[i + 3] = lum <= NOISE_FLOOR ? 255 : 255 - lum;
      }
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
    }
    ctx.putImageData(imageData, 0, 0);

    return canvas.toDataURL('image/webp', 0.92);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
