import * as THREE from 'three';
import {
  NECK_DELTA_INDICES,
  NECK_DELTA_POSITIONS,
  NECK_DELTA_NORMALS,
  NECK_SPINE2_WEIGHTS,
  NECK_SEAM_HEAD_INDICES,
  NECK_SEAM_BODY_INDICES,
} from '@/lib/head/neckDeltas';
import type { SkeletonRegistry } from '@/lib/character/skeleton';

/**
 * Procedural female head, lofted from anatomical cross-sections.
 *
 * Coordinate frame: head-local metres, Y up, Z forward (toward the camera),
 * origin at the head's vertical mid-point. Landmarks follow standard
 * craniofacial proportions measured from the chin:
 *
 *   crown        1.000   y = +0.1288
 *   hairline     0.860   y = +0.0894
 *   brow         0.600   y = +0.0165
 *   eye line     0.470   y = -0.0200
 *   nose tip     0.330   y = -0.0593
 *   subnasale    0.283   y = -0.0725
 *   mouth line   0.220   y = -0.0902
 *   chin         0.000   y = -0.1520
 *
 * Widths follow a bizygomatic breadth of 0.59 × head height.
 */

export const HEAD_TOP = 0.1288;
export const HEAD_CHIN = -0.152;
export const HEAD_HEIGHT = HEAD_TOP - HEAD_CHIN;

/** Landmark heights in head-local metres (single source of truth). */
export const LANDMARK = {
  crown: 0.1288,
  hairline: 0.0894,
  brow: 0.0165,
  eye: -0.02,
  noseRadix: 0.0045,
  noseTip: -0.0593,
  subnasale: -0.0725,
  mouth: -0.0902,
  lowerLip: -0.1015,
  chin: -0.152,
  jawAngle: -0.107,
  ear: -0.0125,
} as const;

/** Horizontal landmark offsets (half-widths) in metres. */
export const WIDTH = {
  eyeX: 0.0318,
  browInner: 0.0135,
  browOuter: 0.0545,
  mouth: 0.0252,
  noseAlar: 0.0189,
  cheek: 0.083,
  jawAngle: 0.0605,
  chin: 0.0285,
  temple: 0.0775,
  crown: 0.0585,
} as const;

export interface HeadCtrl {
  v: number;
  y: number;
  rx: number;
  rz: number;
  cz: number;
  /** Superellipse exponent; > 2 gives a flatter face plane. */
  e: number;
}

/* Rings, crown → chin. `rz` is the half-depth, `cz` shifts the ring
   forward/backward so the back of the skull stays round while the face
   plane stays almost flat. */
export const HEAD_CTRL: HeadCtrl[] = [
  { v: 0.0, y: 0.1288, rx: 0.0, rz: 0.0, cz: -0.004, e: 2.0 },
  { v: 0.04, y: 0.1272, rx: 0.0282, rz: 0.0312, cz: -0.004, e: 2.04 },
  { v: 0.09, y: 0.1215, rx: 0.0478, rz: 0.0538, cz: -0.003, e: 2.1 },
  { v: 0.15, y: 0.1128, rx: 0.0622, rz: 0.0718, cz: -0.002, e: 2.18 },
  { v: 0.22, y: 0.0992, rx: 0.0726, rz: 0.0828, cz: 0.0, e: 2.26 },
  { v: 0.30, y: 0.0822, rx: 0.0778, rz: 0.0882, cz: 0.002, e: 2.30 },
  { v: 0.38, y: 0.0615, rx: 0.0806, rz: 0.0906, cz: 0.004, e: 2.36 },
  /* The mid-face exponent used to peak at 2.6, i.e. r(45°)/r(0) = 0.923 — near
     enough a rounded rectangle, which is what gave the cheeks their slab-sided
     look. A real mid-face is much closer to circular; 2.20 puts r(45°)/r(0) at
     0.85 and lets the light wrap instead of hitting two flat planes. */
  { v: 0.46, y: 0.0392, rx: 0.0822, rz: 0.0918, cz: 0.005, e: 2.36 },
  { v: 0.54, y: 0.0158, rx: 0.0832, rz: 0.0922, cz: 0.005, e: 2.26 },
  { v: 0.62, y: -0.0072, rx: 0.0828, rz: 0.0918, cz: 0.005, e: 2.18 },
  { v: 0.70, y: -0.0308, rx: 0.0792, rz: 0.0902, cz: 0.004, e: 2.16 },
  { v: 0.78, y: -0.0538, rx: 0.0728, rz: 0.0866, cz: 0.002, e: 2.26 },
  { v: 0.85, y: -0.0758, rx: 0.0682, rz: 0.0812, cz: 0.0, e: 2.36 },
  /* The jaw used to taper to rx 0.0288, which rendered as a pointed wedge —
     the single most obvious mismatch against the reference, whose chin is a
     broad soft curve.

     The real defect was not the taper *rate* but where it stopped. The loft
     ended on a 21 mm-radius ring and then dropped onto a 3.5 mm-flat disc, so
     the front silhouette ended in a corner and the cap read as a cut-off base.
     The rings now keep shrinking all the way down (42 → 21 mm over the last
     7 mm) and the pole sits 5 mm below a 21 mm ring, so the closure is a dome.
     `LANDMARK.chin` stays at −0.152 — it anchors the sculpt terms and the
     slider ranges — while the surface itself bottoms out at the pole. */
  { v: 0.89, y: -0.0920, rx: 0.0655, rz: 0.0755, cz: -0.002, e: 2.36 },
  { v: 0.925, y: -0.1060, rx: 0.0605, rz: 0.0690, cz: -0.001, e: 2.32 },
  { v: 0.955, y: -0.1175, rx: 0.0540, rz: 0.0615, cz: 0.001, e: 2.28 },
  { v: 0.978, y: -0.1275, rx: 0.0455, rz: 0.0520, cz: 0.003, e: 2.24 },
  { v: 0.992, y: -0.1355, rx: 0.0345, rz: 0.0395, cz: 0.004, e: 2.18 },
  { v: 1.0, y: -0.1420, rx: 0.0210, rz: 0.0245, cz: 0.005, e: 2.12 },
];

const EPS = 1e-6;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const gauss = (d: number) => Math.exp(-d * d * 2.2);

/** Non-uniform Catmull-Rom sampler over an ascending control-v axis. */
function sampleChannel(ctrl: HeadCtrl[], key: keyof HeadCtrl, v: number): number {
  const n = ctrl.length;
  if (v <= ctrl[0].v) return ctrl[0][key] as number;
  if (v >= ctrl[n - 1].v) return ctrl[n - 1][key] as number;

  let i = 0;
  while (i < n - 2 && v > ctrl[i + 1].v) i++;

  const p0 = ctrl[Math.max(0, i - 1)];
  const p1 = ctrl[i];
  const p2 = ctrl[i + 1];
  const p3 = ctrl[Math.min(n - 1, i + 2)];

  const h = Math.max(EPS, p2.v - p1.v);
  const t = (v - p1.v) / h;

  const m0 = ((p2[key] as number) - (p0[key] as number)) / Math.max(EPS, p2.v - p0.v);
  const m1 = ((p3[key] as number) - (p1[key] as number)) / Math.max(EPS, p3.v - p1.v);

  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  return h00 * (p1[key] as number) + h10 * h * m0 + h01 * (p2[key] as number) + h11 * h * m1;
}

/* ────────────────────────────────────────────────────────────────
   Analytic sculpt on the lofted skull
   ──────────────────────────────────────────────────────────────── */
export function featureOffset(x: number, y: number): [number, number, number] {
  let dx = 0;
  let dz = 0;

  // ── brow ridge, with a glabella dip between the brows ───────────
  {
    const fy = (y - LANDMARK.brow - 0.0055) / 0.0165;
    const lateral = Math.exp(-Math.pow(x / 0.062, 2) * 1.9);
    const dip = 1 - 0.46 * Math.exp(-Math.pow(x / 0.0205, 2));
    dz += 0.0084 * Math.exp(-fy * fy) * lateral * dip;
  }

  // ── eye sockets: orbital rim above, globe recess behind ────────
  for (const s of [-1, 1]) {
    const ex = x - s * WIDTH.eyeX;
    const ey = y - LANDMARK.eye;
    // deep socket
    dz -= 0.0122 * gauss(Math.hypot(ex / 0.0248, ey / 0.0192));
    // upper lid shelf / brow shadow transition
    dz += 0.0031 * Math.exp(-Math.pow((ey + 0.0118) / 0.0052, 2)) * Math.exp(-Math.pow(ex / 0.0182, 2));
    // lower lid pouch
    dz += 0.0019 * Math.exp(-Math.pow((ey - 0.0126) / 0.0056, 2)) * Math.exp(-Math.pow(ex / 0.0168, 2));
    // lateral orbital rim
    dz += 0.0026 * Math.exp(-Math.pow((ex / 0.0125), 2)) * Math.exp(-Math.pow((ey + 0.001) / 0.016, 2));
  }

  // ── nose ───────────────────────────────────────────────────────
  {
    /* s runs DOWN the dorsum: 0 at the radix, 1 at the tip. The projection has
       to grow with s — the earlier version peaked mid-bridge and left the tip
       flat, which read as a blade sunk into the face.

       `s` was clamped at 1, so below the nose tip it stayed pinned at 1 and the
       0.0234 m bridge kept full amplitude all the way down the philtrum, the
       lips and the chin. That is the central ridge in the viewport crop: a
       23 mm beak running from the brow to the chin on a face whose whole
       half-width is 83 mm. The ridge now fades out over the last 8 mm above the
       subnasale, so the philtrum and mouth sit on a flat plane. */
    const s = clamp(
      (LANDMARK.noseRadix - y) / (LANDMARK.noseRadix - LANDMARK.noseTip),
      0,
      1,
    );
    /* Y *descends* along the face, so `smoothstep(low, high, y)` is 1 above
       `high` and 0 below `low` — the orientation that ends the dorsum just
       under the tip. The inverted form, `1 - smoothstep(tip + 4 mm, tip + 14
       mm, y)`, stays at 1 for every y below the band, i.e. over the whole jaw,
       chin and neck. That inversion was live in the build and is what put a
       23 mm beak down the middle of the face. */
    const bridgeFade = smoothstep(LANDMARK.noseTip - 0.008, LANDMARK.noseTip, y);
    const bridge = 0.0234 * smoothstep(0.0, 0.5, s) * bridgeFade;
    const halfW = 0.009 + 0.0078 * smoothstep(0.2, 0.92, s);
    const lateral = Math.exp(-Math.pow(x / halfW, 2) * 1.15);
    dz += bridge * lateral;

    // tip bulb, so the nose ends in a lobe rather than a wedge
    dz += 0.0062 * gauss(Math.hypot(x / 0.0112, (y - LANDMARK.noseTip + 0.0012) / 0.0092));

    // alar wings, sitting just above the subnasale
    for (const side of [-1, 1]) {
      const ax = x - side * WIDTH.noseAlar;
      const ay = y - LANDMARK.subnasale - 0.0026;
      dz += 0.0092 * gauss(Math.hypot(ax / 0.0104, ay / 0.008));
      // nostril hollow under the wing
      dz -= 0.0044 * gauss(Math.hypot(ax / 0.0054, (ay + 0.0019) / 0.0042));
    }
    // septal columella
    dz += 0.0038 * Math.exp(-Math.pow(x / 0.0054, 2)) *
      Math.exp(-Math.pow((y - LANDMARK.subnasale + 0.0024) / 0.0084, 2));
  }

  // ── cheekbones + submalar hollow ───────────────────────────────
  for (const s of [-1, 1]) {
    const cx = x - s * 0.0508;
    const cy = y - (LANDMARK.eye - 0.0245);
    dz += 0.0068 * gauss(Math.hypot(cx / 0.0285, cy / 0.0235));
    // hollow beneath the cheekbone
    dz -= 0.0032 * gauss(Math.hypot((x - s * 0.0458) / 0.0172, (y - LANDMARK.mouth + 0.0075) / 0.0148));
  }

  // ── philtrum ───────────────────────────────────────────────────
  /* Both support terms were inverted, so their product was empty and the
     groove never existed. Y descends, so "between the subnasale and the upper
     lip" needs an upper cutoff that is 1 *below* −0.076 and a lower cutoff that
     is 1 *above* the mouth — i.e. one negated smoothstep and one straight one,
     not two of either. */
  dz -= 0.0022 * Math.exp(-Math.pow(x / 0.0068, 2)) *
    (1 - smoothstep(LANDMARK.subnasale - 0.0035, LANDMARK.subnasale + 0.001, y)) *
    smoothstep(LANDMARK.mouth - 0.0085, LANDMARK.mouth - 0.0022, y);

  /* ── lips ───────────────────────────────────────────────────────
     The atlas already paints the lip line, cupid's bow and vermilion. Only
     a soft volume is needed here; modelling full lips on top of that paint
     doubles the feature and reads as a shadowed maw. */
  {
    const inLip = 1 - smoothstep(WIDTH.mouth * 0.9, WIDTH.mouth * 1.18, Math.abs(x));
    const upper = Math.exp(-Math.pow((y - LANDMARK.mouth - 0.0062) / 0.0062, 2));
    const lower = Math.exp(-Math.pow((y - LANDMARK.mouth + 0.0068) / 0.0082, 2));
    const bow = 1 + 0.3 * Math.exp(-Math.pow(x / 0.0072, 2)) -
      0.15 * Math.exp(-Math.pow((Math.abs(x) - 0.0118) / 0.0055, 2));
    dz += (0.0036 * upper + 0.0044 * lower) * inLip;
    dz += 0.0007 * upper * bow * inLip;
    // shallow mouth line, not a slit
    dz -= 0.0018 * Math.exp(-Math.pow((y - LANDMARK.mouth) / 0.0022, 2)) *
      (1 - smoothstep(0.017, WIDTH.mouth * 0.95, Math.abs(x)));
    // corners tuck back
    dz -= 0.0014 * Math.exp(-Math.pow((Math.abs(x) - WIDTH.mouth) / 0.0046, 2)) *
      Math.exp(-Math.pow((y - LANDMARK.mouth) / 0.0062, 2));
  }

  // ── nasolabial folds ───────────────────────────────────────────
  for (const s of [-1, 1]) {
    const fx = x - s * (0.0252 + (y - LANDMARK.mouth) * 0.16);
    dz -= 0.0019 * Math.exp(-Math.pow(fx / 0.0058, 2)) *
      smoothstep(LANDMARK.mouth - 0.019, LANDMARK.mouth - 0.004, y) *
      (1 - smoothstep(LANDMARK.mouth + 0.008, LANDMARK.mouth + 0.016, y));
  }

  /* ── chin: mental protuberance + labiomental groove ───────────────
     The protuberance used to be centred at `chin − 0.0338`, i.e. y = −0.1858,
     which is 25 mm *below* the lowest surface at −0.1602 — where it contributed
     0.056 mm of a nominal 9.2. That is why the chin had no forward mass at all
     and the jaw read as a wedge: the only term that gives it volume was dead.
     Centring it at `chin + 0.010` (−0.142) puts it on the surface. */
  dz += 0.0034 * gauss(Math.hypot(x / 0.0192, (y - LANDMARK.chin - 0.010) / 0.0168));
  /* The companion shadow was dead for the same reason: centred at
     `chin − 0.0552` (−0.2072), 47 mm below the surface. Moved to the
     labiomental crease between the lower lip and the chin — a real groove this
     mesh did not model — rather than the submental hollow, which a front
     projection cannot show and which would fight the protuberance above it. */
  dz -= 0.0018 * Math.exp(-Math.pow(x / 0.0300, 2)) *
    Math.exp(-Math.pow((y - LANDMARK.chin - 0.034) / 0.0072, 2));

  // ── jawline: soften the edge into the ramus ────────────────────
  {
    const edge = Math.exp(-Math.pow((y - LANDMARK.jawAngle) / 0.0088, 2));
    dx += Math.sign(x) * 0.0021 * edge * smoothstep(0.028, 0.056, Math.abs(x));
  }

  return [dx, 0, dz];
}

export interface HeadBuildOptions {
  rings?: number;
  segments?: number;
}

export interface HeadBuild {
  geometry: THREE.BufferGeometry;
  /** Undeformed positions, copied by the deformer. */
  basePositions: Float32Array;
  /** Undeformed vertex normals, copied by the deformer. */
  baseNormals?: Float32Array;
  /** Baseline body weight at which the head mesh was authored (0.0 for RaceMenu w0 exports, 1.0 for FemaleHead.tri w1 bases). */
  baseWeight?: number;
  ringCount: number;
  segmentCount: number;
}

/**
 * Lofts the head and writes UVs that project onto the real Skyrim head atlas
 * (see `faceUv`). The atlas is a frontal unwrap, so the face is projected
 * planarly into one rect; the back of the skull mirrors u so it never
 * duplicates the painted face.
 */
export function buildHeadGeometry({ rings = 128, segments = 160 }: HeadBuildOptions = {}): HeadBuild {
  /* ringVerts + 2: one apex for the crown, one for the chin cap. Both are
     real vertices so the shader has somewhere to put a normal. */
  const ringVerts = rings * segments;
  const positions = new Float32Array((ringVerts + 2) * 3);
  const uvs = new Float32Array((ringVerts + 2) * 2);

  for (let ri = 0; ri < rings; ri++) {
    const v = (ri + 1) / rings;
    const y = sampleChannel(HEAD_CTRL, 'y', v);
    const rx = sampleChannel(HEAD_CTRL, 'rx', v);
    const rz = sampleChannel(HEAD_CTRL, 'rz', v);
    const cz = sampleChannel(HEAD_CTRL, 'cz', v);
    const e = sampleChannel(HEAD_CTRL, 'e', v);

    for (let si = 0; si < segments; si++) {
      const theta = (si / segments) * Math.PI * 2;
      const s = Math.sin(theta);
      const c = Math.cos(theta);

      /* Superellipse as a polar function: the L-norm denominator stays ≥ 1,
         so the section is smooth everywhere. The naive |sin θ|^(2/e) form
         has infinite slope at sin θ = 0 and creases the face at x = 0. */
      const den = Math.pow(
        Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e),
        1 / e,
      );

      let x = (rx * s) / den;
      let z = (rz * c) / den + cz;

      const [ox, oy, oz] = featureOffset(x, y);
      x += ox;
      z += oz;

      const idx = (ri * segments + si) * 3;
      positions[idx] = x;
      positions[idx + 1] = y + oy;
      positions[idx + 2] = z;

      const [u, vv] = faceUv(x, y + oy, z);
      const ui = (ri * segments + si) * 2;
      uvs[ui] = u;
      uvs[ui + 1] = vv;
    }
  }

  // Apex vertex.
  const apex = ringVerts;
  positions[apex * 3] = 0;
  positions[apex * 3 + 1] = 0.1298;
  positions[apex * 3 + 2] = -0.004;
  {
    const [au, av] = faceUv(0, 0.1298, -0.004);
    uvs[apex * 2] = au;
    uvs[apex * 2 + 1] = av;
  }

  /* Winding: θ runs counter-clockwise in XZ with the face at +Z, and rings
     descend from crown to chin. (a, c, b) is the order whose cross product
     points away from the skull — (a, b, c) leaves every normal facing
     inward, which reads as an inverted, shadow-cored head. */
  /* The loft is open at the chin. Without this cap you see straight into the
     skull from below — the black well under the jaw in earlier passes.

     The pole sits 5 mm under the last ring, which is 21 mm in radius, so the
     fan closes the surface as a shallow dome. Two earlier attempts failed for
     different reasons and both matter:
       · at −0.1602 under a 36 mm ring it was a 25 mm cone (the wedge in the
         user's crop);
       · at −0.1465 under a 42 mm ring it was a flat disc whose normals pointed
         *up into the head* — the fan's winding is `(pole, a, b)` with θ running
         counter-clockwise, which gives a downward-facing cap here, and it faced
         the wrong way whenever the pole was below the ring.
     With the radius tapering to 21 mm the fan is steep enough (23°) to light
     correctly, and the winding is fixed below by reversing the triple. */
  const chinCap = ringVerts + 1;
  const CHIN_POLE_Y = -0.1470;
  const CHIN_POLE_Z = -0.002;
  positions[chinCap * 3] = 0;
  positions[chinCap * 3 + 1] = CHIN_POLE_Y;
  positions[chinCap * 3 + 2] = CHIN_POLE_Z;
  {
    const [cu, cv] = faceUv(0, CHIN_POLE_Y, CHIN_POLE_Z);
    uvs[chinCap * 2] = cu;
    uvs[chinCap * 2 + 1] = cv;
  }

  const idxArr: number[] = [];
  const lastRing = (rings - 1) * segments;
  for (let si = 0; si < segments; si++) {
    const a = lastRing + si;
    const b = lastRing + ((si + 1) % segments);
    /* Reversed against the crown fan below. The pole is *below* the ring, so
       the same winding that faces outward at the crown faces into the skull
       here — the chin cap was lit from inside and read as a black notch. */
    idxArr.push(chinCap, b, a);
  }
  for (let si = 0; si < segments; si++) {
    const a = si;
    const b = (si + 1) % segments;
    idxArr.push(apex, a, b);
  }
  for (let ri = 0; ri < rings - 1; ri++) {
    for (let si = 0; si < segments; si++) {
      const a = ri * segments + si;
      const b = ri * segments + ((si + 1) % segments);
      const c = (ri + 1) * segments + si;
      const d = (ri + 1) * segments + ((si + 1) % segments);
      idxArr.push(a, c, b);
      idxArr.push(b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions.slice(), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(idxArr);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return {
    geometry,
    basePositions: positions.slice(),
    ringCount: rings,
    segmentCount: segments,
  };
}

/* ────────────────────────────────────────────────────────────────
   UV projection onto the Skyrim head atlas
   ──────────────────────────────────────────────────────────────── */

/**
 * The atlas rect the face projects into, in head-local metres, fitted to
 * the painted landmarks of femaleHead_d.dds at 1024²:
 *
 *   eye line   y = -0.0200  →  py 454   (measured 454)
 *   mouth line y = -0.0902  →  py 590   (measured 590)
 *   chin       y = -0.1520  →  py 710   (measured ≈ 705)
 *   crown      y = +0.1288  →  py 165   (measured ≈ 150)
 *   eye X      x = ±0.0318  →  px 411 / 611  (measured 409 / 611)
 *
 * The two eye and mouth rows alone solve the vertical affine; the chin and
 * crown then fall out of it, which is why this fit is trustworthy rather
 * than eyeballed. `buildFaceTexture` resamples the diffuse through this
 * very rect, so geometry and albedo cannot drift apart.
 */
export const FACE_RECT = {
  x0: -0.16118,
  x1: 0.16118,
  y0: -0.31423,
  y1: 0.21435,
} as const;

/** Atlas u per metre of head width (1024² atlas). */
export const FACE_U_PER_M = 1 / (FACE_RECT.x1 - FACE_RECT.x0);

/**
 * Planar frontal projection for the face, compressed to a narrow band behind
 * the ears. Front-facing vertices sample the atlas 1:1 through `FACE_RECT`
 * (so the painted eyes land on the modelled eyes); the nape blends to a
 * near-uniform skin strip instead of the atlas's grey corner margins, which
 * is what produced the black wedges on earlier passes.
 */
export function faceUv(x: number, y: number, z: number): [number, number] {
  const ry = FACE_RECT.y1 - FACE_RECT.y0;
  const planar = (x - FACE_RECT.x0) / (FACE_RECT.x1 - FACE_RECT.x0);
  const nape = 0.5 + clamp(x / 0.093, -1, 1) * 0.3;
  const front = smoothstep(-0.02, 0.03, z);
  const u = nape + (planar - nape) * front;
  return [clamp(u, 0, 1), clamp((y - FACE_RECT.y0) / ry, 0, 1)];
}

/** Neck + trapezius, lofted down and out of frame. */
export function buildNeckGeometry(): THREE.BufferGeometry {
  const segs = 72;
  const rows = 44;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  const rowData = (t: number) => {
    const y0 = -0.138;
    const y1 = -0.5;
    const y = y0 + (y1 - y0) * t;
    const w = 0.0318 + 0.0235 * Math.pow(t, 1.55);
    const d = 0.0345 + 0.0242 * Math.pow(t, 1.55);
    const cz = -0.026 - 0.008 * t;
    return { y, w, d, cz };
  };

  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const { y, w, d, cz } = rowData(t);
    for (let s = 0; s < segs; s++) {
      const th = (s / segs) * Math.PI * 2;
      const sn = Math.sin(th);
      const cs = Math.cos(th);
      const den = Math.pow(Math.pow(Math.abs(sn), 2.1) + Math.pow(Math.abs(cs), 2.1), 1 / 2.1);
      const x = (w * sn) / den;
      const z = (d * cs) / den + cz;
      pos.push(x, y, z);
      /* Neck samples clean cheek skin, not the atlas's neck strip: the strip
         carries the painted sternocleidomastoid shading and the under-chin
         shadow wedges, which show up as hard dark edges once the neck is a
         separate smooth cylinder. u 0.44–0.56 / v 0.30–0.40 is unbroken
         forehead-to-cheek tone at every angle. */
      uv.push(clamp(0.5 + (x / Math.max(0.02, w)) * 0.06, 0.44, 0.56), 0.30 + t * 0.10);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * segs + s;
      const b = r * segs + ((s + 1) % segs);
      const c = (r + 1) * segs + s;
      const dd = (r + 1) * segs + ((s + 1) % segs);
      idx.push(a, c, b, b, c, dd);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Shoulders / garment mass, deliberately below the visible frame. */
export function buildTorsoGeometry(): THREE.BufferGeometry {
  const segs = 96;
  const rows = 26;
  const pos: number[] = [];
  const idx: number[] = [];
  const uv: number[] = [];

  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    /* The collar starts high enough to enter the frame. Starting at −0.36
       left the neck hanging as a bare pole below the chin, which reads as a
       mannequin; a garment line just under the jaw is what the reference
       has. */
    const y = -0.205 - t * 0.62;
    const w = 0.072 + Math.pow(t, 1.35) * 0.32;
    const d = 0.070 + Math.pow(t, 1.35) * 0.18;
    const cz = -0.028;
    for (let s = 0; s < segs; s++) {
      const th = (s / segs) * Math.PI * 2;
      const sn = Math.sin(th);
      const cs = Math.cos(th);
      const den = Math.pow(Math.pow(Math.abs(sn), 1.22) + Math.pow(Math.abs(cs), 1.22), 1 / 1.22);
      const x = (w * sn) / den;
      const z = (d * cs) / den + cz;
      const shoulder =
        1 +
        0.5 *
          Math.exp(-Math.pow((y + 0.42) / 0.06, 2)) *
          Math.pow(Math.abs(x) / Math.max(1e-4, w), 1.2);
      pos.push(x * shoulder, y, z);
      uv.push(s / segs, t);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * segs + s;
      const b = r * segs + ((s + 1) % segs);
      const c = (r + 1) * segs + s;
      const dd = (r + 1) * segs + ((s + 1) % segs);
      idx.push(a, c, b, b, c, dd);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Ring cross-section at a given head-local height. */
export interface HeadRing {
  rx: number;
  rz: number;
  cz: number;
  e: number;
}

/**
 * The lofted ring at height `y`. `HEAD_CTRL.y` is monotonically descending in
 * v, so a plain bisection recovers the ring parameter.
 */
export function headRingAt(y: number, inflate = 0): HeadRing {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) * 0.5;
    if (sampleChannel(HEAD_CTRL, 'y', mid) > y) lo = mid;
    else hi = mid;
  }
  const v = Math.max(0.02, Math.min(1, (lo + hi) * 0.5));
  return {
    rx: sampleChannel(HEAD_CTRL, 'rx', v) + inflate,
    rz: sampleChannel(HEAD_CTRL, 'rz', v) + inflate,
    cz: sampleChannel(HEAD_CTRL, 'cz', v),
    e: sampleChannel(HEAD_CTRL, 'e', v),
  };
}

/**
 * Point on the head surface at around-the-head angle `theta` (0 = straight
 * ahead, +π/2 = the character's left ear) and height `y`.
 *
 * Uses the identical superellipse parametrisation as `buildHeadGeometry`, so
 * anything anchored with it sits exactly on the lofted skull. Hair must not
 * use an independent ellipsoid approximation: even a few millimetres of drift
 * lifts a side card off the temple and drapes it across the forehead.
 */
export function headPointAt(
  theta: number,
  y: number,
  inflate = 0,
): [number, number, number] {
  const { rx, rz, cz, e } = headRingAt(y, inflate);
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const den = Math.pow(
    Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e),
    1 / e,
  );
  return [(rx * s) / den, y, (rz * c) / den + cz];
}

/**
 * Z of the head surface at a given (x, y), i.e. the half-depth of the lofted
 * ring at that height narrowed to the superellipse half-width at that x.
 */
export function headSurfaceZ(x: number, y: number, inflate = 0): number {
  const { rx, rz, cz, e } = headRingAt(y, inflate);
  // solve the superellipse  |x/rx|^e + |z'/rz|^e = 1  for z'
  const t = Math.min(0.999, Math.abs(x) / Math.max(1e-6, rx));
  return cz + rz * Math.pow(Math.max(0, 1 - Math.pow(t, e)), 1 / e);
}

export { smoothstep, clamp };

export interface NeckBodyContext {
  bodyGeometry: THREE.BufferGeometry;
  bones: { name: string }[];
  skeletonRegistry: SkeletonRegistry;
  followHead: THREE.Matrix4;
}

const scratchV = new THREE.Vector3();
const scratchVSpine = new THREE.Vector3();
const scratchBLocal = new THREE.Vector3();
const scratchBWorld = new THREE.Vector3();
const scratchTempV = new THREE.Vector3();
const scratchBNormLocal = new THREE.Vector3();
const scratchBNormWorld = new THREE.Vector3();
const scratchTempN = new THREE.Vector3();
const scratchInvFollowHead = new THREE.Matrix4();
const scratchInvFollowRot = new THREE.Matrix3();

const scratchBoneMats: THREE.Matrix4[] = [];
const scratchRotMats: THREE.Matrix3[] = [];

/**
 * Find coincident vertex pairs (UV-split seams) from rest/base positions once
 * and cache them on `geometry.userData.__uvSeamPairs` for fast welding.
 */
function getUvSeamPairs(geometry: THREE.BufferGeometry, basePositions?: ArrayLike<number>): number[] {
  const cached = geometry.userData.__uvSeamPairs as number[] | undefined;
  if (cached) return cached;
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  const p = basePositions ?? (posAttr?.array as ArrayLike<number> | undefined);
  const count = basePositions ? Math.floor(basePositions.length / 3) : (posAttr?.count ?? 0);
  if (!p || count === 0) return [];
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(p[i * 3] * 10000)},${Math.round(p[i * 3 + 1] * 10000)},${Math.round(p[i * 3 + 2] * 10000)}`;
    let list = buckets.get(key);
    if (!list) {
      list = [i];
      buckets.set(key, list);
    } else {
      list.push(i);
    }
  }
  const pairs: number[] = [];
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const root = list[0];
    for (let k = 1; k < list.length; k++) {
      pairs.push(root, list[k]);
    }
  }
  geometry.userData.__uvSeamPairs = pairs;
  return pairs;
}

/**
 * Average vertex normals across coincident UV-seam vertices after
 * `geometry.computeVertexNormals()` so split UV edges (like the spine/nape
 * centerline) shade smoothly without a hard vertical lighting line.
 */
export function weldSeamNormals(geometry: THREE.BufferGeometry): void {
  const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!normAttr) return;
  const pairs = getUvSeamPairs(geometry);
  if (pairs.length === 0) return;
  const n = normAttr.array as Float32Array;
  for (let k = 0; k < pairs.length; k += 2) {
    const a = pairs[k] * 3;
    const b = pairs[k + 1] * 3;
    const nx = n[a] + n[b];
    const ny = n[a + 1] + n[b + 1];
    const nz = n[a + 2] + n[b + 2];
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-6) {
      const inv = 1 / len;
      n[a] = n[b] = nx * inv;
      n[a + 1] = n[b + 1] = ny * inv;
      n[a + 2] = n[b + 2] = nz * inv;
    }
  }
  normAttr.needsUpdate = true;
}

interface DynamicNeckMap {
  collarHeadIndices: Uint32Array;
  collarBodyIndices: Uint32Array;
  collarBodyIndicesB: Uint32Array;
  collarBodyT: Float32Array;
  blendIndices: Uint32Array;
  blendWeights: Float32Array;
  /** For rings 1..6: raw vertex index, nearest collar slot index, and smooth falloff weight. */
  propIndices: Uint32Array;
  propCollarSlot: Uint32Array;
  propWeights: Float32Array;
  /** Reusable scratch buffer (collarHeadIndices.length * 3) for residual collar deltas. */
  collarDeltaScratch: Float32Array;
}

const dynamicNeckMapCache = new WeakMap<THREE.BufferGeometry, DynamicNeckMap>();

/**
 * Drop the cached collar-to-body mapping for `geometry` so the next
 * `applyNeckDelta` call rebuilds it against the current morphed head/body
 * vertex positions (prevents stale seam mappings after async BodySlide/.tri loads).
 */
export function invalidateDynamicNeckMap(geometry: THREE.BufferGeometry | null | undefined): void {
  if (geometry) dynamicNeckMapCache.delete(geometry);
}

/**
 * Topology-independent neck collar & 6-ring posing blend map for non-11761 head
 * meshes (e.g. 11,498-vertex RaceMenu preset exports). Matches open boundary
 * vertices near the body collar to `NECK_SEAM_BODY_INDICES` and propagates a
 * smooth cosine falloff 6 rings up the neck via welded mesh adjacency.
 */
function getDynamicNeckMap(
  geometry: THREE.BufferGeometry,
  basePositions: Float32Array,
  pBody: ArrayLike<number>,
): DynamicNeckMap {
  const cached = dynamicNeckMapCache.get(geometry);
  if (cached) return cached;

  const vertCount = basePositions.length / 3;
  // 1. Spatial weld so UV-seam splits are treated as interior edges
  const weldMap = new Map<string, number>();
  const weldId = new Int32Array(vertCount);
  let nextWeld = 0;
  for (let v = 0; v < vertCount; v++) {
    const o = v * 3;
    const key = `${Math.round(basePositions[o] * 1e4)},${Math.round(basePositions[o + 1] * 1e4)},${Math.round(basePositions[o + 2] * 1e4)}`;
    let wid = weldMap.get(key);
    if (wid === undefined) {
      wid = nextWeld++;
      weldMap.set(key, wid);
    }
    weldId[v] = wid;
  }

  // 2. Count undirected welded edges & build welded adjacency
  const edgeCounts = new Map<number, number>();
  const adj: number[][] = Array.from({ length: nextWeld }, () => []);
  const idxAttr = geometry.getIndex();
  const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(vertCount / 3);

  const addEdge = (wa: number, wb: number) => {
    if (wa === wb) return;
    const lo = wa < wb ? wa : wb;
    const hi = wa < wb ? wb : wa;
    const key = lo * nextWeld + hi;
    const c = edgeCounts.get(key);
    if (c === undefined) {
      edgeCounts.set(key, 1);
      adj[lo].push(hi);
      adj[hi].push(lo);
    } else {
      edgeCounts.set(key, c + 1);
    }
  };

  for (let t = 0; t < triCount; t++) {
    const a = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const b = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const c = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
    const wa = weldId[a];
    const wb = weldId[b];
    const wc = weldId[c];
    addEdge(wa, wb);
    addEdge(wb, wc);
    addEdge(wc, wa);
  }

  const isBoundaryWeld = new Uint8Array(nextWeld);
  for (const [key, count] of edgeCounts) {
    if (count === 1) {
      const lo = Math.floor(key / nextWeld);
      const hi = key - lo * nextWeld;
      isBoundaryWeld[lo] = 1;
      isBoundaryWeld[hi] = 1;
    }
  }

  // 3. Collect valid body collar rest positions, bounding box, and angular loop order
  const bodyCollarVerts: number[] = [];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let sumX = 0, sumZ = 0;
  for (let i = 0; i < NECK_SEAM_BODY_INDICES.length; i++) {
    const bv = NECK_SEAM_BODY_INDICES[i];
    if (bv * 3 + 2 >= pBody.length) continue;
    bodyCollarVerts.push(bv);
    const bx = pBody[bv * 3];
    const by = pBody[bv * 3 + 1];
    const bz = pBody[bv * 3 + 2];
    sumX += bx; sumZ += bz;
    if (bx < minX) minX = bx; if (bx > maxX) maxX = bx;
    if (by < minY) minY = by; if (by > maxY) maxY = by;
    if (bz < minZ) minZ = bz; if (bz > maxZ) maxZ = bz;
  }
  const cx = bodyCollarVerts.length ? sumX / bodyCollarVerts.length : 0;
  const cz = bodyCollarVerts.length ? sumZ / bodyCollarVerts.length : 0;
  bodyCollarVerts.sort((a, b) =>
    Math.atan2(pBody[a * 3 + 2] - cz, pBody[a * 3] - cx) -
    Math.atan2(pBody[b * 3 + 2] - cz, pBody[b * 3] - cx)
  );

  const MAX_DIST = 0.045;
  const MAX_DIST_SQ = MAX_DIST * MAX_DIST;
  const collarHead: number[] = [];
  const collarBody: number[] = [];
  const collarBodyB: number[] = [];
  const collarT: number[] = [];
  const ring = new Int8Array(nextWeld).fill(-1);
  const nearestSlot = new Int32Array(nextWeld).fill(-1);
  const queue: number[] = [];

  for (let v = 0; v < vertCount; v++) {
    const wid = weldId[v];
    if (!isBoundaryWeld[wid]) continue;
    const o = v * 3;
    const vx = basePositions[o];
    const vy = basePositions[o + 1];
    const vz = basePositions[o + 2];
    if (
      vx < minX - MAX_DIST || vx > maxX + MAX_DIST ||
      vy < minY - MAX_DIST || vy > maxY + MAX_DIST ||
      vz < minZ - MAX_DIST || vz > maxZ + MAX_DIST
    ) {
      continue;
    }
    let bestA = -1;
    let bestB = -1;
    let bestT = 0;
    let bestD2 = MAX_DIST_SQ;
    const nCollar = bodyCollarVerts.length;
    for (let i = 0; i < nCollar; i++) {
      const ba = bodyCollarVerts[i];
      const bb = bodyCollarVerts[(i + 1) % nCollar];
      const ax = pBody[ba * 3], ay = pBody[ba * 3 + 1], az = pBody[ba * 3 + 2];
      const abx = pBody[bb * 3] - ax, aby = pBody[bb * 3 + 1] - ay, abz = pBody[bb * 3 + 2] - az;
      const abLen2 = abx * abx + aby * aby + abz * abz;
      const t = abLen2 > 1e-10
        ? Math.max(0, Math.min(1, ((vx - ax) * abx + (vy - ay) * aby + (vz - az) * abz) / abLen2))
        : 0;
      const dx = vx - (ax + abx * t);
      const dy = vy - (ay + aby * t);
      const dz = vz - (az + abz * t);
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestA = ba;
        bestB = bb;
        bestT = t;
      }
    }
    if (bestA >= 0) {
      const slot = collarHead.length;
      collarHead.push(v);
      collarBody.push(bestA);
      collarBodyB.push(bestB);
      collarT.push(bestT);
      if (ring[wid] !== 0) {
        ring[wid] = 0;
        nearestSlot[wid] = slot;
        queue.push(wid);
      }
    }
  }

  // 4. BFS 8 rings up the neck from the collar boundary
  const MAX_RING = 8;
  for (let qi = 0; qi < queue.length; qi++) {
    const w = queue[qi];
    const r = ring[w];
    if (r >= MAX_RING) continue;
    const neighbors = adj[w];
    for (let j = 0; j < neighbors.length; j++) {
      const nb = neighbors[j];
      if (ring[nb] === -1) {
        ring[nb] = r + 1;
        nearestSlot[nb] = nearestSlot[w];
        queue.push(nb);
      }
    }
  }

  const blendIdx: number[] = [];
  const blendWgt: number[] = [];
  const propIdx: number[] = [];
  const propSlot: number[] = [];
  const propWgt: number[] = [];
  for (let v = 0; v < vertCount; v++) {
    const wid = weldId[v];
    const r = ring[wid];
    if (r >= 0 && r <= MAX_RING) {
      const falloff = 0.5 * (1 + Math.cos((Math.PI * r) / (MAX_RING + 1)));
      blendIdx.push(v);
      blendWgt.push(0.85 * falloff);
      if (r >= 1 && nearestSlot[wid] >= 0) {
        propIdx.push(v);
        propSlot.push(nearestSlot[wid]);
        propWgt.push(falloff);
      }
    }
  }

  const result: DynamicNeckMap = {
    collarHeadIndices: new Uint32Array(collarHead),
    collarBodyIndices: new Uint32Array(collarBody),
    collarBodyIndicesB: new Uint32Array(collarBodyB),
    collarBodyT: new Float32Array(collarT),
    blendIndices: new Uint32Array(blendIdx),
    blendWeights: new Float32Array(blendWgt),
    propIndices: new Uint32Array(propIdx),
    propCollarSlot: new Uint32Array(propSlot),
    propWeights: new Float32Array(propWgt),
    collarDeltaScratch: new Float32Array(collarHead.length * 3),
  };
  dynamicNeckMapCache.set(geometry, result);
  return result;
}

/**
 * Creation Engine BSFaceGenNiNodeSkinned runtime neck delta applier.
 *
 * 1. FaceGen Weight Blending (0.0 .. 1.0):
 *    Interpolates the harmonic Laplacian deformation field on the 420 neck vertices.
 *
 * 2. Torso Dual-Bone Posing Blend:
 *    Blends the lower neck vertices with `relativeTransform` (inv(followHead) * followSpine2)
 *    using the body's exact Spine2 skin weights so the neck column flexes smoothly.
 *
 * 3. Exact 1:1 Boundary Collar Closure:
 *    Snaps the 83 boundary seam vertices and their vertex normals to the body's exact GPU skinning
 *    coordinates (M_bone * v_rest mapped into head space via inv(followHead)), guaranteeing
 *    airtight 0.000 mm gap and seamless lighting across all built-in and external HKX poses.
 */
/* Body-collar normals (head space) per seam slot, reused to taper normals up the neck rings. */
let collarNormScratch = new Float32Array(0);
/* Per-collar-slot XP32 skinning matrices mapped into head-local space: inv(followHead) * M_collarSkin. */
const collarSkinMatScratch: THREE.Matrix4[] = [];
const scratchSlotMat = new THREE.Matrix4();

export function applyNeckDelta(
  geometry: THREE.BufferGeometry,
  basePositions: Float32Array,
  weight: number,
  relativeTransform?: THREE.Matrix4 | null,
  baseNormals?: Float32Array,
  enabled: boolean = true,
  baseWeight: number = 1.0,
  bodyContext?: NeckBodyContext | null,
  recomputeNormals: boolean = false,
): void {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count * 3 !== basePositions.length) return;

  let current = posAttr.array as Float32Array;
  if (current === basePositions) {
    current = new Float32Array(basePositions);
    posAttr.array = current;
  } else {
    current.set(basePositions);
  }

  const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
  let currentNorm: Float32Array | null = null;
  if (normAttr && baseNormals && normAttr.array.length === baseNormals.length) {
    if (normAttr.array === baseNormals) {
      currentNorm = new Float32Array(baseNormals);
      normAttr.array = currentNorm;
    } else {
      currentNorm = normAttr.array as Float32Array;
      currentNorm.set(baseNormals);
    }
  }

  const isCanonical11761 = posAttr.count === 11761;
  const bPosForDyn =
    enabled && bodyContext && bodyContext.bones.length > 0
      ? (bodyContext.bodyGeometry.getAttribute('position') as THREE.BufferAttribute | undefined)
      : undefined;
  const dynNeck = bPosForDyn
    ? getDynamicNeckMap(geometry, basePositions, bPosForDyn.array)
    : null;

  if (!isCanonical11761 && !dynNeck) {
    posAttr.needsUpdate = true;
    if (normAttr && currentNorm) {
      normAttr.needsUpdate = true;
    }
    geometry.computeBoundingSphere();
    return;
  }

  if (enabled) {
    const targetWeight = Math.max(0, Math.min(1, weight));
    const factor = baseWeight - targetWeight;
    const hasWeightDelta = isCanonical11761 && Math.abs(factor) > 0.0001;

    // 1. Weight delta (FaceGen — 11761 canonical UBE head only)
    if (hasWeightDelta) {
      for (let i = 0; i < NECK_DELTA_INDICES.length; i++) {
        const idx = NECK_DELTA_INDICES[i];
        current[idx * 3] += factor * NECK_DELTA_POSITIONS[i * 3];
        current[idx * 3 + 1] += factor * NECK_DELTA_POSITIONS[i * 3 + 1];
        current[idx * 3 + 2] += factor * NECK_DELTA_POSITIONS[i * 3 + 2];

        if (currentNorm) {
          currentNorm[idx * 3] += factor * NECK_DELTA_NORMALS[i * 3];
          currentNorm[idx * 3 + 1] += factor * NECK_DELTA_NORMALS[i * 3 + 1];
          currentNorm[idx * 3 + 2] += factor * NECK_DELTA_NORMALS[i * 3 + 2];
        }
      }
    }

    // 2. Multi-Bone XP32 Neck Skinning (replaces 2-bone Spine2-only approximation).
    // Precompute rig-local bone matrices once if bodyContext is available, then deform
    // neck rings 0..MAX_RING using the body collar's exact 4-bone XP32 skinning weights
    // smoothly blended toward 100% NPC Head [Head] up the neck column.
    let hasBodySkinContext = false;
    let pBody: ArrayLike<number> | null = null;
    let sIdx: ArrayLike<number> | null = null;
    let sWgt: ArrayLike<number> | null = null;
    let nBody: ArrayLike<number> | null = null;
    let bodyBones: { name: string }[] = [];

    if (bodyContext && bodyContext.bones.length > 0) {
      const { bodyGeometry, bones, skeletonRegistry, followHead } = bodyContext;
      const bPosAttr = bodyGeometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      const bSkinIdxAttr = bodyGeometry.getAttribute('skinIndex') as THREE.BufferAttribute | undefined;
      const bSkinWgtAttr = bodyGeometry.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;
      const bNormAttr = bodyGeometry.getAttribute('normal') as THREE.BufferAttribute | undefined;

      if (bPosAttr && bSkinIdxAttr && bSkinWgtAttr) {
        hasBodySkinContext = true;
        pBody = bPosAttr.array;
        sIdx = bSkinIdxAttr.array;
        sWgt = bSkinWgtAttr.array;
        nBody = bNormAttr ? bNormAttr.array : null;
        bodyBones = bones;

        while (scratchBoneMats.length < bones.length) {
          scratchBoneMats.push(new THREE.Matrix4());
          scratchRotMats.push(new THREE.Matrix3());
        }

        // M_b = inv(group.matrixWorld) * bone.matrixWorld * inv(restWorld)
        scratchInvFollowHead.copy(skeletonRegistry.group.matrixWorld).invert();
        for (let b = 0; b < bones.length; b++) {
          const boneName = bones[b].name;
          const bone = skeletonRegistry.byName.get(boneName);
          const restWorld = skeletonRegistry.restWorld(boneName);
          if (bone && restWorld) {
            scratchBoneMats[b]
              .copy(scratchInvFollowHead)
              .multiply(bone.matrixWorld)
              .multiply(restWorld.invert());
            if (nBody) {
              scratchRotMats[b].setFromMatrix4(scratchBoneMats[b]);
            }
          } else {
            scratchBoneMats[b].identity();
            scratchRotMats[b].identity();
          }
        }

        scratchInvFollowHead.copy(followHead).invert();
        scratchInvFollowRot.setFromMatrix4(scratchInvFollowHead);

        // Build per-collar-slot blended XP32 skin matrix in head-local space:
        // slotMat[s] = inv(followHead) * sum_k (w_k * M_bone_k)
        if (dynNeck) {
          const nSlots = dynNeck.collarHeadIndices.length;
          while (collarSkinMatScratch.length < nSlots) {
            collarSkinMatScratch.push(new THREE.Matrix4());
          }
          const addVertSkinMat = (bv: number, scale: number, out: Float32Array | number[]) => {
            for (let k = 0; k < 4; k++) {
              const boneIndex = sIdx![bv * 4 + k];
              const skinWeight = sWgt![bv * 4 + k] * scale;
              if (skinWeight > 0 && boneIndex < bones.length) {
                const me = scratchBoneMats[boneIndex].elements;
                for (let m = 0; m < 16; m++) out[m] += me[m] * skinWeight;
              }
            }
          };
          for (let s = 0; s < nSlots; s++) {
            const bvA = dynNeck.collarBodyIndices[s];
            const bvB = dynNeck.collarBodyIndicesB[s];
            const tEdge = dynNeck.collarBodyT[s];
            const useEdge = tEdge > 1e-4 && bvB !== bvA;
            const outE = scratchSlotMat.elements;
            for (let m = 0; m < 16; m++) outE[m] = 0;
            if (useEdge) {
              addVertSkinMat(bvA, 1 - tEdge, outE);
              addVertSkinMat(bvB, tEdge, outE);
            } else {
              addVertSkinMat(bvA, 1, outE);
            }
            collarSkinMatScratch[s].copy(scratchInvFollowHead).multiply(scratchSlotMat);
          }

          // Apply exact XP32 multi-bone skinning to ring 0 (w = 1) and smoothly blend
          // toward 100% NPC Head [Head] (identity in head space) up rings 1..MAX_RING.
          for (let s = 0; s < nSlots; s++) {
            const hv = dynNeck.collarHeadIndices[s];
            scratchV.set(current[hv * 3], current[hv * 3 + 1], current[hv * 3 + 2]);
            scratchV.applyMatrix4(collarSkinMatScratch[s]);
            current[hv * 3] = scratchV.x;
            current[hv * 3 + 1] = scratchV.y;
            current[hv * 3 + 2] = scratchV.z;
          }
          const { propIndices, propCollarSlot, propWeights } = dynNeck;
          for (let i = 0; i < propIndices.length; i++) {
            const v = propIndices[i];
            const s = propCollarSlot[i];
            const w = propWeights[i];
            scratchV.set(current[v * 3], current[v * 3 + 1], current[v * 3 + 2]);
            scratchVSpine.copy(scratchV).applyMatrix4(collarSkinMatScratch[s]);
            current[v * 3] = (1 - w) * scratchV.x + w * scratchVSpine.x;
            current[v * 3 + 1] = (1 - w) * scratchV.y + w * scratchVSpine.y;
            current[v * 3 + 2] = (1 - w) * scratchV.z + w * scratchVSpine.z;
          }
        }
      }
    } else if (relativeTransform) {
      // Fallback when no body skeleton context is present: 2-bone Head <-> Spine2 blend
      const deltaIndices = isCanonical11761 ? NECK_DELTA_INDICES : dynNeck!.blendIndices;
      const spine2Weights = isCanonical11761 ? NECK_SPINE2_WEIGHTS : dynNeck!.blendWeights;
      for (let i = 0; i < deltaIndices.length; i++) {
        const idx = deltaIndices[i];
        const alpha = spine2Weights[i];
        if (alpha > 0.001) {
          scratchV.set(current[idx * 3], current[idx * 3 + 1], current[idx * 3 + 2]);
          scratchVSpine.copy(scratchV).applyMatrix4(relativeTransform);
          current[idx * 3] = (1 - alpha) * scratchV.x + alpha * scratchVSpine.x;
          current[idx * 3 + 1] = (1 - alpha) * scratchV.y + alpha * scratchVSpine.y;
          current[idx * 3 + 2] = (1 - alpha) * scratchV.z + alpha * scratchVSpine.z;
        }
      }
    }

    if (hasWeightDelta || hasBodySkinContext || relativeTransform) {
      // Keep all coincident UV-seam pairs welded (back centerline + left/right lateral neck)
      // so asymmetric Laplacian deltas never open vertical/lateral slits.
      const seamPairs = getUvSeamPairs(geometry, basePositions);
      for (let k = 0; k < seamPairs.length; k += 2) {
        const a = seamPairs[k];
        const b = seamPairs[k + 1];
        if (a >= posAttr.count || b >= posAttr.count) continue;
        if (basePositions[a * 3 + 1] > -0.05) continue;
        const ia = a * 3;
        const ib = b * 3;
        const mx = (current[ia] + current[ib]) * 0.5;
        const my = (current[ia + 1] + current[ib + 1]) * 0.5;
        const mz = (current[ia + 2] + current[ib + 2]) * 0.5;
        current[ia] = current[ib] = mx;
        current[ia + 1] = current[ib + 1] = my;
        current[ia + 2] = current[ib + 2] = mz;
      }
    }

    if (recomputeNormals || hasWeightDelta || hasBodySkinContext) {
      geometry.computeVertexNormals();
      weldSeamNormals(geometry);
      const recomputed = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
      if (recomputed) {
        currentNorm = recomputed.array as Float32Array;
      }
    }

    // 3. Exact 1:1 Boundary Collar Closure (Airtight 0.000 mm gap under any pose)
    if (hasBodySkinContext && bodyContext && pBody && sIdx && sWgt) {
      const { bodyGeometry } = bodyContext;
      const hCavityAttr = geometry.getAttribute('skinCavity') as THREE.BufferAttribute | undefined;
      const bCavityAttr = bodyGeometry.getAttribute('skinCavity') as THREE.BufferAttribute | undefined;
      const bones = bodyBones;

      {

        const seamHeadIndices = dynNeck ? dynNeck.collarHeadIndices : NECK_SEAM_HEAD_INDICES;
        const seamBodyIndices = dynNeck ? dynNeck.collarBodyIndices : NECK_SEAM_BODY_INDICES;
        if (collarNormScratch.length < seamHeadIndices.length * 3) {
          collarNormScratch = new Float32Array(seamHeadIndices.length * 3);
        }

        const evalBodyVert = (bv: number, outPos: THREE.Vector3, outNorm: THREE.Vector3 | null) => {
          scratchBLocal.set(pBody[bv * 3], pBody[bv * 3 + 1], pBody[bv * 3 + 2]);
          outPos.set(0, 0, 0);
          if (outNorm && nBody) {
            scratchBNormLocal.set(nBody[bv * 3], nBody[bv * 3 + 1], nBody[bv * 3 + 2]);
            outNorm.set(0, 0, 0);
          }
          for (let k = 0; k < 4; k++) {
            const boneIndex = sIdx[bv * 4 + k];
            const skinWeight = sWgt[bv * 4 + k];
            if (skinWeight > 0 && boneIndex < bones.length) {
              scratchTempV.copy(scratchBLocal).applyMatrix4(scratchBoneMats[boneIndex]).multiplyScalar(skinWeight);
              outPos.add(scratchTempV);
              if (outNorm && nBody) {
                scratchTempN.copy(scratchBNormLocal).applyMatrix3(scratchRotMats[boneIndex]).multiplyScalar(skinWeight);
                outNorm.add(scratchTempN);
              }
            }
          }
        };
        const scratchBWorldB = new THREE.Vector3();
        const scratchBNormWorldB = new THREE.Vector3();

        for (let i = 0; i < seamHeadIndices.length; i++) {
          const hv = seamHeadIndices[i];
          const bv = seamBodyIndices[i];
          const useEdge = Boolean(dynNeck && dynNeck.collarBodyT[i] > 1e-4 && dynNeck.collarBodyIndicesB[i] !== bv);
          const tEdge = useEdge ? dynNeck!.collarBodyT[i] : 0;

          evalBodyVert(bv, scratchBWorld, nBody && currentNorm ? scratchBNormWorld : null);
          if (useEdge) {
            evalBodyVert(dynNeck!.collarBodyIndicesB[i], scratchBWorldB, nBody && currentNorm ? scratchBNormWorldB : null);
            scratchBWorld.lerp(scratchBWorldB, tEdge);
            if (nBody && currentNorm) {
              scratchBNormWorld.lerp(scratchBNormWorldB, tEdge);
            }
          }

          // Transform exact world collar position back into head mesh local space
          scratchBWorld.applyMatrix4(scratchInvFollowHead);
          if (dynNeck) {
            dynNeck.collarDeltaScratch[i * 3] = scratchBWorld.x - current[hv * 3];
            dynNeck.collarDeltaScratch[i * 3 + 1] = scratchBWorld.y - current[hv * 3 + 1];
            dynNeck.collarDeltaScratch[i * 3 + 2] = scratchBWorld.z - current[hv * 3 + 2];
          }

          // Seamless normal & cavity continuity across the boundary seam
          if (currentNorm && nBody) {
            scratchBNormWorld.applyMatrix3(scratchInvFollowRot).normalize();
            currentNorm[hv * 3] = scratchBNormWorld.x;
            currentNorm[hv * 3 + 1] = scratchBNormWorld.y;
            currentNorm[hv * 3 + 2] = scratchBNormWorld.z;
            collarNormScratch[i * 3] = scratchBNormWorld.x;
            collarNormScratch[i * 3 + 1] = scratchBNormWorld.y;
            collarNormScratch[i * 3 + 2] = scratchBNormWorld.z;
          }
          current[hv * 3] = scratchBWorld.x;
          current[hv * 3 + 1] = scratchBWorld.y;
          current[hv * 3 + 2] = scratchBWorld.z;
          if (hCavityAttr && bCavityAttr) {
            hCavityAttr.setX(hv, bCavityAttr.getX(bv));
          }
        }
        // Smoothly propagate ring-0 collar displacement across rings 1..6 on non-11761 heads
        // so width/weight differences taper smoothly instead of pinching at the collar rim.
        if (dynNeck) {
          const { propIndices, propCollarSlot, propWeights, collarDeltaScratch } = dynNeck;
          for (let i = 0; i < propIndices.length; i++) {
            const v = propIndices[i];
            const s = propCollarSlot[i] * 3;
            const w = propWeights[i];
            current[v * 3] += collarDeltaScratch[s] * w;
            current[v * 3 + 1] += collarDeltaScratch[s + 1] * w;
            current[v * 3 + 2] += collarDeltaScratch[s + 2] * w;
            /* Taper the normal too: only the collar ring took the body's normal, so ring 1
               jumped back to the head's own and a wet (clearcoat) highlight showed a step. */
            if (currentNorm && nBody) {
              const nx = currentNorm[v * 3] + (collarNormScratch[s] - currentNorm[v * 3]) * w;
              const ny = currentNorm[v * 3 + 1] + (collarNormScratch[s + 1] - currentNorm[v * 3 + 1]) * w;
              const nz = currentNorm[v * 3 + 2] + (collarNormScratch[s + 2] - currentNorm[v * 3 + 2]) * w;
              const len = Math.hypot(nx, ny, nz) || 1;
              currentNorm[v * 3] = nx / len;
              currentNorm[v * 3 + 1] = ny / len;
              currentNorm[v * 3 + 2] = nz / len;
            }
          }
        }
        // Mirror every snapped collar vertex onto its coincident UV-seam twin(s)
        // (e.g. 9756->11491, 10706->11496, 11389->11495).
        const seamPairs = getUvSeamPairs(geometry, basePositions);
        const snappedSet = new Set<number>(seamHeadIndices);
        for (let k = 0; k < seamPairs.length; k += 2) {
          const a = seamPairs[k];
          const b = seamPairs[k + 1];
          const srcIdx = snappedSet.has(a) ? a : snappedSet.has(b) ? b : -1;
          const dstIdx = srcIdx === a ? b : srcIdx === b ? a : -1;
          if (srcIdx < 0 || dstIdx < 0 || dstIdx >= posAttr.count) continue;
          const s = srcIdx * 3;
          const d = dstIdx * 3;
          current[d] = current[s];
          current[d + 1] = current[s + 1];
          current[d + 2] = current[s + 2];
          if (currentNorm) {
            currentNorm[d] = currentNorm[s];
            currentNorm[d + 1] = currentNorm[s + 1];
            currentNorm[d + 2] = currentNorm[s + 2];
          }
          if (hCavityAttr) {
            hCavityAttr.setX(dstIdx, hCavityAttr.getX(srcIdx));
          }
        }
        if (hCavityAttr && bCavityAttr) {
          hCavityAttr.needsUpdate = true;
        }
      }
    }
  }

  posAttr.needsUpdate = true;
  if (normAttr && currentNorm) {
    normAttr.needsUpdate = true;
  }
  geometry.computeBoundingSphere();
}
