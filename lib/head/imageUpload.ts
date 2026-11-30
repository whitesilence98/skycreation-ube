/**
 * lib/head/imageUpload.ts
 *
 * Turns a user-picked image file into a data-URL mask the overlay compositor
 * can draw. Data-URL rather than a blob URL because the mask is cached by
 * source string and must survive a canvas `crossOrigin` draw without a fetch.
 *
 * `ponytail:` ceiling — the result lives in memory only; `lib/session.ts`
 * strips upload layers before persisting, so an uploaded ink is gone on reload
 * and is not carried by an exported preset. Upgrade path: IndexedDB blob store
 * keyed by an id, when users ask to keep their uploads.
 */

const MAX_SOURCE_BYTES = 8 * 1024 * 1024;

/** Scales `file` to `max` on its long edge and encodes it as a webp data-URL. */
export async function toOverlayDataUrl(file: File, max = 1024): Promise<string | null> {
  if (!file.type.startsWith('image/')) return null;
  if (file.size > MAX_SOURCE_BYTES) return null;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = objectUrl;
    });
    if (!img || !img.naturalWidth) return null;

    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/webp', 0.92);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
