/**
 * lib/eye/cubemap.ts
 *
 * Shared static eye cubemap loader so Classic UBE (`HeadModel.tsx`) and
 * `GlbEyePart.tsx` reuse a single GPU `THREE.CubeTexture` instead of uploading
 * 6× 1024² textures twice.
 */

import * as THREE from 'three';

export const EYE_CUBEMAP_URLS: [string, string, string, string, string, string] = [
  '/assets/eyes/cubemap/px.webp',
  '/assets/eyes/cubemap/nx.webp',
  '/assets/eyes/cubemap/py.webp',
  '/assets/eyes/cubemap/ny.webp',
  '/assets/eyes/cubemap/pz.webp',
  '/assets/eyes/cubemap/nz.webp',
];

let cachedCubemap: THREE.CubeTexture | null = null;
let loadPromise: Promise<THREE.CubeTexture | null> | null = null;

export function loadSharedEyeCubemap(): Promise<THREE.CubeTexture | null> {
  if (cachedCubemap) return Promise.resolve(cachedCubemap);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<THREE.CubeTexture | null>((resolve) => {
    const loader = new THREE.CubeTextureLoader();
    loader.load(
      EYE_CUBEMAP_URLS,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        cachedCubemap = tex;
        resolve(tex);
      },
      undefined,
      (err) => {
        console.warn('[eye/cubemap] Could not load static eye cubemap:', err);
        loadPromise = null;
        resolve(null);
      },
    );
  });

  return loadPromise;
}
