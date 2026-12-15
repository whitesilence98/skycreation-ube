/**
 * Provides a single shared `TextureLoader` plus a bounded GPU `THREE.Texture`
 * LRU cache so swapping hair/skin/outfit/LUT textures reuses already-decoded
 * and GPU-uploaded textures instead of re-fetching, re-decoding, or
 * re-uploading every time.
 */
import * as THREE from 'three';

// Keep THREE.Cache disabled: callers assign `material.map = tex` *after*
// `load()` returns and guard `onLoad` with `if (material.map !== tex) return`.
// Our own `getCachedTexture` LRU defers cache-hit callbacks via `queueMicrotask`
// so `material.map` is always assigned first.
THREE.Cache.enabled = false;

export const sharedTextureLoader = new THREE.TextureLoader();
sharedTextureLoader.setCrossOrigin('anonymous');

const MAX_CACHED_TEXTURES = 96;

interface CacheEntry {
  texture: THREE.Texture;
  loaded: boolean;
  onLoadWaiters: Array<(tex: THREE.Texture) => void>;
  onErrorWaiters: Array<(err: unknown) => void>;
}

const textureLru = new Map<string, CacheEntry>();

export interface CachedTextureOptions {
  colorSpace?: THREE.ColorSpace;
  flipY?: boolean;
  wrap?: boolean;
  anisotropy?: number;
}

/**
 * Loads a texture via `sharedTextureLoader` and caches the resulting
 * `THREE.Texture` in a bounded LRU map (evicting & disposing the oldest entry
 * when exceeding `MAX_CACHED_TEXTURES`). Callers must NOT `.dispose()` a
 * texture returned by this helper.
 */
export function getCachedTexture(
  url: string,
  options?: CachedTextureOptions,
  onLoad?: (tex: THREE.Texture) => void,
  onError?: (err: unknown) => void,
): THREE.Texture {
  const key = `${url}|${options?.colorSpace ?? ''}|${options?.flipY ?? ''}|${options?.wrap ? '1' : '0'}|${options?.anisotropy ?? ''}`;
  const existing = textureLru.get(key);
  if (existing) {
    // Refresh LRU recency
    textureLru.delete(key);
    textureLru.set(key, existing);
    if (existing.loaded) {
      if (onLoad) queueMicrotask(() => onLoad(existing.texture));
    } else {
      if (onLoad) existing.onLoadWaiters.push(onLoad);
      if (onError) existing.onErrorWaiters.push(onError);
    }
    return existing.texture;
  }

  const entry: CacheEntry = {
    texture: null as unknown as THREE.Texture,
    loaded: false,
    onLoadWaiters: onLoad ? [onLoad] : [],
    onErrorWaiters: onError ? [onError] : [],
  };

  const tex = sharedTextureLoader.load(
    url,
    (loaded) => {
      entry.loaded = true;
      const waiters = entry.onLoadWaiters.splice(0);
      entry.onErrorWaiters.length = 0;
      for (const cb of waiters) cb(loaded);
    },
    undefined,
    (err) => {
      textureLru.delete(key);
      const waiters = entry.onErrorWaiters.splice(0);
      entry.onLoadWaiters.length = 0;
      for (const cb of waiters) cb(err);
    },
  );

  if (options?.colorSpace) tex.colorSpace = options.colorSpace;
  if (options?.flipY !== undefined) tex.flipY = options.flipY;
  if (options?.wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  if (options?.anisotropy !== undefined) tex.anisotropy = options.anisotropy;

  entry.texture = tex;
  textureLru.set(key, entry);

  if (textureLru.size > MAX_CACHED_TEXTURES) {
    const oldestKey = textureLru.keys().next().value;
    if (oldestKey !== undefined && oldestKey !== key) {
      const oldest = textureLru.get(oldestKey);
      textureLru.delete(oldestKey);
      oldest?.texture.dispose();
    }
  }

  return tex;
}

export function preloadCachedTextures(
  urls: readonly (string | null | undefined)[],
  options?: CachedTextureOptions,
): void {
  for (const url of urls) {
    if (!url) continue;
    getCachedTexture(url, options);
  }
}

export function clearTextureCache(): void {
  for (const entry of textureLru.values()) entry.texture.dispose();
  textureLru.clear();
  THREE.Cache.clear();
}
