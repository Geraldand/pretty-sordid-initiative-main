/**
 * Module-level image cache for Theater 2D Canvas rendering.
 * Preserves sharp native battlemap resolution (up to 4096px) and decodes
 * off the main thread via img.decode() so first-frame drawImage never hitches.
 */

interface CachedBitmapEntry {
  status: "loading" | "ready" | "error";
  source: CanvasImageSource | null;
  listeners: Set<() => void>;
}

const BITMAP_CACHE = new Map<string, CachedBitmapEntry>();

const MAX_MAP_DIMENSION = 2048;
const MAX_TOKEN_DIMENSION = 512;

function downscaleOnce(
  img: HTMLImageElement,
  maxDim: number
): CanvasImageSource {
  const nw = img.naturalWidth || img.width || 0;
  const nh = img.naturalHeight || img.height || 0;
  const largest = Math.max(nw, nh);
  if (largest <= maxDim || nw <= 0 || nh <= 0) {
    return img;
  }
  try {
    const scale = maxDim / largest;
    const tw = Math.max(1, Math.round(nw * scale));
    const th = Math.max(1, Math.round(nh * scale));
    const off = document.createElement("canvas");
    off.width = tw;
    off.height = th;
    const ctx = off.getContext("2d");
    if (!ctx) return img;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, tw, th);
    return off;
  } catch {
    return img;
  }
}

export function getCachedStageBitmap(
  url: string,
  isMapLike: boolean,
  onReady?: () => void
): CanvasImageSource | null {
  if (!url) return null;
  const maxDim = isMapLike ? MAX_MAP_DIMENSION : MAX_TOKEN_DIMENSION;
  const cacheKey = `${isMapLike ? "M" : "T"}:${url}`;

  const existing = BITMAP_CACHE.get(cacheKey);
  if (existing) {
    if (existing.status === "ready") return existing.source;
    if (existing.status === "loading" && onReady) {
      existing.listeners.add(onReady);
    }
    return null;
  }

  const entry: CachedBitmapEntry = {
    status: "loading",
    source: null,
    listeners: new Set(onReady ? [onReady] : []),
  };
  BITMAP_CACHE.set(cacheKey, entry);

  // Evict oldest entries if cache grows very large across many scenes
  if (BITMAP_CACHE.size > 160) {
    const firstKey = BITMAP_CACHE.keys().next().value;
    if (firstKey && firstKey !== cacheKey) {
      BITMAP_CACHE.delete(firstKey);
    }
  }

  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    const finishReady = () => {
      entry.source = downscaleOnce(img, maxDim);
      entry.status = "ready";
      entry.listeners.forEach((cb) => cb());
      entry.listeners.clear();
    };
    if (typeof img.decode === "function") {
      img.decode().then(finishReady, finishReady);
    } else {
      finishReady();
    }
  };
  img.onerror = () => {
    entry.status = "error";
    entry.listeners.clear();
  };
  img.src = url;
  return null;
}

export function preloadStageBitmaps(
  items: Array<{ url: string; isMapLike: boolean }>,
  onAnyReady: () => void
): void {
  for (const it of items) {
    getCachedStageBitmap(it.url, it.isMapLike, onAnyReady);
  }
}
