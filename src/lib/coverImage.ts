/**
 * Compresses a remote cover image into a data URL stored with the book.
 * The source is the Open Library covers endpoint (CORS-open, ACAO:*), so
 * the fetch/image/canvas path never trips CORS and no backend is required.
 *
 * Hard-capped (keeps Firestore docs and localStorage under control): the
 * compressed JPEG is dropped if it still exceeds `maxBytes`.
 */

export interface CoverCompressOptions {
  maxWidth?: number; // default 240
  maxHeight?: number; // default 340
  quality?: number; // default 0.82
  maxBytes?: number; // default 150_000
}

/** Fetch + compress the cover image. Returns null on any failure. */
export async function compressCoverImage(url: string, opts: CoverCompressOptions = {}): Promise<string | null> {
  const maxWidth = opts.maxWidth ?? 240;
  const maxHeight = opts.maxHeight ?? 340;
  const quality = opts.quality ?? 0.82;
  const maxBytes = opts.maxBytes ?? 150_000;

  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (blob.size > 8_000_000) return null; // refuse absurd sources
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await loadImage(objectUrl);
      const scale = Math.min(maxWidth / img.naturalWidth, maxHeight / img.naturalHeight, 1);
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, w, h);

      for (const q of [quality, 0.65, 0.45]) {
        const dataUrl = canvas.toDataURL('image/jpeg', q);
        const bytes = Math.round((dataUrl.length - (dataUrl.indexOf(',') + 1)) * 3 / 4);
        if (bytes <= maxBytes) return dataUrl;
      }
      return null;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('cover image failed to load'));
    img.src = src;
  });
}
