import * as THREE from 'three';

/** Creates a 1x1 linear black DataTexture bound on UV channel 1. */
export function createEmptyLightmap(): THREE.DataTexture {
  const data = new Uint16Array([0, 0, 0, THREE.DataUtils.toHalfFloat(1)]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.channel = 1;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads `lightmap.bin` written by the Rust GI baker:
 * Header: 4-byte ASCII "RGBE", u32 width (LE), u32 height (LE)
 * Body:   width * height * 4 RGBE8 bytes (linear HDR irradiance).
 */
export async function loadBakedLightmap(url = '/lightmap.bin'): Promise<THREE.DataTexture | null> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) return null;

  const buf = await res.arrayBuffer();
  if (buf.byteLength < 12) return null;

  const view = new DataView(buf);
  const magic =
    String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (magic !== 'RGBE') return null;

  const width = view.getUint32(4, true);
  const height = view.getUint32(8, true);
  const expected = 12 + width * height * 4;
  if (buf.byteLength < expected) return null;

  const src = new Uint8Array(buf, 12, width * height * 4);
  const dst = new Uint16Array(width * height * 4);
  const oneHalf = THREE.DataUtils.toHalfFloat(1);

  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    const e = src[o + 3];
    if (e === 0) {
      dst[o] = 0;
      dst[o + 1] = 0;
      dst[o + 2] = 0;
    } else {
      const scale = Math.pow(2, e - 136);
      dst[o] = THREE.DataUtils.toHalfFloat((src[o] + 0.5) * scale);
      dst[o + 1] = THREE.DataUtils.toHalfFloat((src[o + 1] + 0.5) * scale);
      dst[o + 2] = THREE.DataUtils.toHalfFloat((src[o + 2] + 0.5) * scale);
    }
    dst[o + 3] = oneHalf;
  }

  const tex = new THREE.DataTexture(dst, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.channel = 1;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
