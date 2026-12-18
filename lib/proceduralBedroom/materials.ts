import * as THREE from 'three';
import type { MaterialId } from './bedroomData';

export interface MaterialLibrary {
  map: Record<MaterialId, THREE.Material>;
  lightmapped: THREE.MeshStandardMaterial[];
  ceilingDiffuser: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/** Deterministic Mulberry32 PRNG */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return [c, ctx];
}

function toTexture(
  canvas: HTMLCanvasElement,
  srgb: boolean,
  repeat = true,
  anisotropy = 4,
  track: THREE.Texture[],
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  track.push(tex);
  return tex;
}

/** Subtle matte painted drywall roller grain (roughness ~0.85-0.92). */
function createDrywallMaps(
  baseHex: [number, number, number],
  seed: number,
  track: THREE.Texture[],
  aniso: number,
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const rng = mulberry32(seed);
  const [ac, actx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  const aImg = actx.createImageData(size, size);
  const rImg = rctx.createImageData(size, size);
  const bImg = bctx.createImageData(size, size);

  for (let i = 0; i < size * size; i++) {
    const n1 = (rng() - 0.5) * 2;
    const n2 = (rng() - 0.5) * 2;
    const stipple = n1 * 0.65 + n2 * 0.35;

    const delta = Math.round(stipple * 4.5);
    const p = i * 4;
    // Cap below pure white (<= 232)
    aImg.data[p] = Math.min(232, Math.max(20, baseHex[0] + delta));
    aImg.data[p + 1] = Math.min(232, Math.max(20, baseHex[1] + delta));
    aImg.data[p + 2] = Math.min(232, Math.max(20, baseHex[2] + delta));
    aImg.data[p + 3] = 255;

    // Roughness in 0.85..0.92 -> 217..235
    const rv = Math.round(226 + stipple * 9);
    rImg.data[p] = rv;
    rImg.data[p + 1] = rv;
    rImg.data[p + 2] = rv;
    rImg.data[p + 3] = 255;

    const bv = Math.round(128 + stipple * 28);
    bImg.data[p] = bv;
    bImg.data[p + 1] = bv;
    bImg.data[p + 2] = bv;
    bImg.data[p + 3] = 255;
  }

  actx.putImageData(aImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  return {
    map: toTexture(ac, true, true, aniso, track),
    roughnessMap: toTexture(rc, false, true, aniso, track),
    bumpMap: toTexture(bc, false, true, aniso, track),
  };
}

/** Everyday oak wood planks with subtle plank-to-plank sheen variation (roughness 0.32-0.58). */
function createWoodFloorMaps(
  track: THREE.Texture[],
  aniso: number,
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const rng = mulberry32(4211);
  const [ac, actx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  const plankRows = 8;
  const rowH = size / plankRows;

  // Base fill
  actx.fillStyle = '#8b6847';
  actx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(115,115,115)';
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(140,140,140)';
  bctx.fillRect(0, 0, size, size);

  for (let row = 0; row < plankRows; row++) {
    const y0 = row * rowH;
    const stagger = Math.floor(rng() * size);
    const cols = 2;
    const plankW = size / cols;

    for (let c = -1; c <= cols; c++) {
      const x0 = stagger + c * plankW - size;
      const tone = (rng() - 0.5) * 26;
      const warm = (rng() - 0.5) * 10;
      const r = Math.min(200, Math.max(85, Math.round(154 + tone + warm)));
      const g = Math.min(175, Math.max(62, Math.round(118 + tone * 0.85)));
      const b = Math.min(145, Math.max(44, Math.round(82 + tone * 0.65 - warm * 0.4)));

      // Plank-to-plank sheen variation in 0.32..0.58 (82..148)
      const roughBase = Math.round(82 + rng() * 66);

      actx.fillStyle = `rgb(${r},${g},${b})`;
      actx.fillRect(x0, y0, plankW, rowH);
      rctx.fillStyle = `rgb(${roughBase},${roughBase},${roughBase})`;
      rctx.fillRect(x0, y0, plankW, rowH);

      // Subtle longitudinal grain streaks
      const streakCount = 18;
      for (let s = 0; s < streakCount; s++) {
        const sy = y0 + rng() * rowH;
        const sh = 1 + rng() * 2.2;
        const dark = rng() > 0.4;
        actx.fillStyle = dark ? 'rgba(42,26,14,0.08)' : 'rgba(215,180,138,0.06)';
        actx.fillRect(x0, sy, plankW, sh);
        const rShift = dark ? Math.min(200, roughBase + 16) : Math.max(70, roughBase - 12);
        rctx.fillStyle = `rgba(${rShift},${rShift},${rShift},0.35)`;
        rctx.fillRect(x0, sy, plankW, sh);
      }

      // Vertical butt seam
      actx.fillStyle = 'rgba(34,22,12,0.55)';
      actx.fillRect(x0, y0, 2, rowH);
      rctx.fillStyle = 'rgb(225,225,225)';
      rctx.fillRect(x0, y0, 2, rowH);
      bctx.fillStyle = 'rgb(40,40,40)';
      bctx.fillRect(x0, y0, 2, rowH);
    }

    // Horizontal plank seam
    actx.fillStyle = 'rgba(34,22,12,0.58)';
    actx.fillRect(0, y0, size, 2);
    rctx.fillStyle = 'rgb(225,225,225)';
    rctx.fillRect(0, y0, size, 2);
    bctx.fillStyle = 'rgb(36,36,36)';
    bctx.fillRect(0, y0, size, 2);
  }

  return {
    map: toTexture(ac, true, true, aniso, track),
    roughnessMap: toTexture(rc, false, true, aniso, track),
    bumpMap: toTexture(bc, false, true, aniso, track),
  };
}

/** Satin furniture wood (bed frame, nightstand, desk). */
function createSatinWoodMaps(
  base: [number, number, number],
  seed: number,
  track: THREE.Texture[],
  aniso: number,
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const rng = mulberry32(seed);
  const [ac, actx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);

  actx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  actx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(112,112,112)'; // ~0.44
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 120; i++) {
    const y = rng() * size;
    const h = 0.8 + rng() * 2.5;
    const alpha = 0.04 + rng() * 0.07;
    actx.fillStyle = rng() > 0.35 ? `rgba(38,22,10,${alpha})` : `rgba(220,185,140,${alpha * 0.7})`;
    actx.fillRect(0, y, size, h);
    const rv = Math.round(98 + rng() * 34); // 0.38..0.52
    rctx.fillStyle = `rgba(${rv},${rv},${rv},0.45)`;
    rctx.fillRect(0, y, size, h);
  }

  return {
    map: toTexture(ac, true, true, aniso, track),
    roughnessMap: toTexture(rc, false, true, aniso, track),
  };
}

/** Matte woven fabric texture for bedding, pillows, chair, and rug. */
function createWovenMaps(
  base: [number, number, number],
  contrast: number,
  seed: number,
  track: THREE.Texture[],
  aniso: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 128;
  const rng = mulberry32(seed);
  const [ac, actx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const aImg = actx.createImageData(size, size);
  const bImg = bctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = Math.sin(x * Math.PI * 0.5) * 0.5;
      const weft = Math.sin(y * Math.PI * 0.5) * 0.5;
      const checker = ((x >> 1) + (y >> 1)) & 1 ? warp : weft;
      const jitter = (rng() - 0.5) * 0.45;
      const v = (checker + jitter) * contrast;
      const p = (y * size + x) * 4;
      aImg.data[p] = Math.min(232, Math.max(20, Math.round(base[0] + v)));
      aImg.data[p + 1] = Math.min(232, Math.max(20, Math.round(base[1] + v)));
      aImg.data[p + 2] = Math.min(232, Math.max(20, Math.round(base[2] + v)));
      aImg.data[p + 3] = 255;

      const bv = Math.min(255, Math.max(0, Math.round(128 + (checker + jitter) * 55)));
      bImg.data[p] = bv;
      bImg.data[p + 1] = bv;
      bImg.data[p + 2] = bv;
      bImg.data[p + 3] = 255;
    }
  }
  actx.putImageData(aImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  return {
    map: toTexture(ac, true, true, aniso, track),
    bumpMap: toTexture(bc, false, true, aniso, track),
  };
}

/** Subtle procedural monitor wallpaper + soft window card. */
function createMonitorScreenMap(track: THREE.Texture[], aniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 160);
  const grad = ctx.createLinearGradient(0, 0, 256, 160);
  grad.addColorStop(0, '#182436');
  grad.addColorStop(0.55, '#253b54');
  grad.addColorStop(1, '#31536b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 160);

  // Subtle calm horizon curve
  ctx.fillStyle = 'rgba(130, 178, 214, 0.16)';
  ctx.beginPath();
  ctx.arc(178, 128, 72, Math.PI, 0);
  ctx.fill();

  // Soft editor/browser window card
  ctx.fillStyle = 'rgba(20, 27, 38, 0.82)';
  ctx.fillRect(28, 22, 138, 96);
  ctx.fillStyle = 'rgba(160, 198, 228, 0.25)';
  ctx.fillRect(28, 22, 138, 12);
  ctx.fillStyle = 'rgba(198, 222, 240, 0.35)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(38, 44 + i * 11, 45 + ((i * 29) % 68), 4);
  }
  return toTexture(c, true, false, aniso, track);
}

/** Minimalist framed geometric print. */
function createWallArtMap(variant: 'A' | 'B', track: THREE.Texture[], aniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 320);
  ctx.fillStyle = '#ddd7cc';
  ctx.fillRect(0, 0, 256, 320);
  // Inner mat
  ctx.fillStyle = variant === 'A' ? '#c8bca9' : '#bac3c7';
  ctx.fillRect(24, 28, 208, 264);

  if (variant === 'A') {
    ctx.fillStyle = '#8b684f';
    ctx.beginPath();
    ctx.arc(128, 138, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#474f59';
    ctx.fillRect(58, 198, 140, 62);
  } else {
    ctx.fillStyle = '#4f606e';
    ctx.beginPath();
    ctx.moveTo(42, 260);
    ctx.lineTo(122, 118);
    ctx.lineTo(208, 260);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d8b48a';
    ctx.beginPath();
    ctx.arc(166, 98, 24, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(c, true, false, aniso, track);
}

export function createMaterials(
  initialLightmap: THREE.Texture,
  maxAnisotropy: number,
): MaterialLibrary {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  const lightmapped: THREE.MeshStandardMaterial[] = [];

  const reg = <T extends THREE.Material>(m: T, receivesLM = true): T => {
    materials.push(m);
    if (receivesLM && m instanceof THREE.MeshStandardMaterial) {
      m.lightMap = initialLightmap;
      m.lightMapIntensity = 1.0;
      lightmapped.push(m);
    }
    return m;
  };

  const wallMaps = createDrywallMaps([212, 205, 193], 101, textures, aniso);
  const ceilMaps = createDrywallMaps([220, 216, 208], 202, textures, aniso);
  const floorMaps = createWoodFloorMaps(textures, aniso);
  floorMaps.map.repeat.set(0.65, 0.65);
  floorMaps.roughnessMap.repeat.set(0.65, 0.65);
  floorMaps.bumpMap.repeat.set(0.65, 0.65);

  const woodMaps = createSatinWoodMaps([144, 102, 64], 303, textures, aniso);
  const duvetMaps = createWovenMaps([86, 104, 120], 14, 404, textures, aniso);
  duvetMaps.map.repeat.set(4, 4);
  duvetMaps.bumpMap.repeat.set(4, 4);

  const linenMaps = createWovenMaps([214, 209, 199], 10, 505, textures, aniso);
  linenMaps.map.repeat.set(5, 5);
  linenMaps.bumpMap.repeat.set(5, 5);

  const rugMaps = createWovenMaps([178, 167, 151], 24, 606, textures, aniso);
  rugMaps.map.repeat.set(3.5, 3.5);
  rugMaps.bumpMap.repeat.set(3.5, 3.5);

  const chairMaps = createWovenMaps([72, 76, 84], 12, 707, textures, aniso);
  chairMaps.map.repeat.set(4, 4);
  chairMaps.bumpMap.repeat.set(4, 4);

  const screenMap = createMonitorScreenMap(textures, aniso);
  const artAMap = createWallArtMap('A', textures, aniso);
  const artBMap = createWallArtMap('B', textures, aniso);

  const ceilingDiffuser = reg(
    new THREE.MeshStandardMaterial({
      color: 0xe6dfd2,
      roughness: 0.45,
      metalness: 0.0,
      emissive: new THREE.Color(0xffdfa8),
      emissiveIntensity: 1.85,
    }),
    false,
  );

  const map: Record<MaterialId, THREE.Material> = {
    wall: reg(
      new THREE.MeshStandardMaterial({
        map: wallMaps.map,
        roughnessMap: wallMaps.roughnessMap,
        bumpMap: wallMaps.bumpMap,
        bumpScale: 0.0025,
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0.12,
      }),
    ),
    ceiling: reg(
      new THREE.MeshStandardMaterial({
        map: ceilMaps.map,
        roughnessMap: ceilMaps.roughnessMap,
        bumpMap: ceilMaps.bumpMap,
        bumpScale: 0.0018,
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0.08,
      }),
    ),
    floor: reg(
      new THREE.MeshStandardMaterial({
        map: floorMaps.map,
        roughnessMap: floorMaps.roughnessMap,
        bumpMap: floorMaps.bumpMap,
        bumpScale: 0.004,
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0.48,
      }),
    ),
    trim: reg(
      new THREE.MeshStandardMaterial({
        color: 0xd8d3c9,
        roughness: 0.5,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
    ),
    wood: reg(
      new THREE.MeshStandardMaterial({
        map: woodMaps.map,
        roughnessMap: woodMaps.roughnessMap,
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0.35,
      }),
    ),
    wardrobe: reg(
      new THREE.MeshStandardMaterial({
        color: 0xcac3b7,
        roughness: 0.52,
        metalness: 0.0,
        envMapIntensity: 0.22,
      }),
    ),
    mattress: reg(
      new THREE.MeshStandardMaterial({
        map: linenMaps.map,
        bumpMap: linenMaps.bumpMap,
        bumpScale: 0.003,
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.08,
      }),
    ),
    duvet: reg(
      new THREE.MeshStandardMaterial({
        map: duvetMaps.map,
        bumpMap: duvetMaps.bumpMap,
        bumpScale: 0.0045,
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.08,
      }),
    ),
    linen: reg(
      new THREE.MeshStandardMaterial({
        map: linenMaps.map,
        bumpMap: linenMaps.bumpMap,
        bumpScale: 0.0035,
        roughness: 0.9,
        metalness: 0.0,
        envMapIntensity: 0.08,
      }),
    ),
    rug: reg(
      new THREE.MeshStandardMaterial({
        map: rugMaps.map,
        bumpMap: rugMaps.bumpMap,
        bumpScale: 0.007,
        roughness: 0.95,
        metalness: 0.0,
        envMapIntensity: 0.06,
      }),
    ),
    // Lifted dark charcoal (>= #242429) so accents never crush to pure #000000
    charcoal: reg(
      new THREE.MeshStandardMaterial({
        color: 0x2b2b31,
        roughness: 0.38,
        metalness: 0.35,
        envMapIntensity: 0.45,
      }),
    ),
    lampShade: reg(
      new THREE.MeshStandardMaterial({
        color: 0xe6d4b7,
        roughness: 0.85,
        metalness: 0.0,
        emissive: new THREE.Color(0xffb562),
        emissiveIntensity: 2.35,
        side: THREE.DoubleSide,
      }),
      false,
    ),
    deskShade: reg(
      new THREE.MeshStandardMaterial({
        color: 0x32343b,
        roughness: 0.36,
        metalness: 0.4,
        side: THREE.DoubleSide,
        envMapIntensity: 0.45,
      }),
    ),
    ceilingDiffuser,
    screen: reg(
      new THREE.MeshStandardMaterial({
        map: screenMap,
        emissiveMap: screenMap,
        emissive: new THREE.Color(0xc8e0ff),
        emissiveIntensity: 1.15,
        roughness: 0.18,
        metalness: 0.05,
      }),
      false,
    ),
    blinds: reg(
      new THREE.MeshStandardMaterial({
        color: 0xc9c2b5,
        roughness: 0.65,
        metalness: 0.0,
        side: THREE.DoubleSide,
        envMapIntensity: 0.12,
      }),
    ),
    glass: reg(
      new THREE.MeshStandardMaterial({
        color: 0x2d3c52,
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      }),
      false,
    ),
    sky: reg(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.08, 0.14, 0.28),
      }),
      false,
    ),
    artA: reg(
      new THREE.MeshStandardMaterial({
        map: artAMap,
        roughness: 0.72,
        metalness: 0.0,
        envMapIntensity: 0.12,
      }),
    ),
    artB: reg(
      new THREE.MeshStandardMaterial({
        map: artBMap,
        roughness: 0.72,
        metalness: 0.0,
        envMapIntensity: 0.12,
      }),
    ),
    chairFabric: reg(
      new THREE.MeshStandardMaterial({
        map: chairMaps.map,
        bumpMap: chairMaps.bumpMap,
        bumpScale: 0.004,
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.08,
      }),
    ),
  };

  return {
    map,
    lightmapped,
    ceilingDiffuser,
    dispose: () => {
      for (const t of textures) t.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
