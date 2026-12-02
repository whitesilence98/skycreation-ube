import type * as THREE from 'three';

/**
 * Tuning for the hair cranium mask, in head-local metres.
 *
 * These are the six edges of the three smoothstep bands that shape the mask,
 * exposed so the shrink can be dialled in on a real hairstyle instead of being
 * guessed. They are deliberately **not** per-hair data: one set describes how
 * this head's skull is covered, which is what makes a new hairstyle drop on
 * without re-sculpting its inner cap.
 */
export interface CraniumMaskBands {
  /** Mask starts rising at this Y (below = brow / eyes). */
  crownStart: number;
  /** Mask reaches 1.0 at this Y (the hairline sits inside the band). */
  crownEnd: number;
  /** Mask starts falling off at this Z (in front of = forehead). */
  backStart: number;
  /** Mask is fully gone at this Z. */
  backEnd: number;
  /** Mask starts fading at this |X| (temple). */
  lateralStart: number;
  /** Mask is fully gone at this |X| (ear). */
  lateralEnd: number;
}

/** Authored defaults, measured against the UBE head build. */
/* `lateralEnd` sits just inside the ear line (the ear starts ~0.09 m out) and
   `lateralStart` past the temple width (`WIDTH.temple = 0.0775`), so the sides
   of the skull shrink where a hairstyle's inner cap sits closest. `crownStart`
   sits well below the hairline (`+0.0894`) and `crownEnd` above the crown, so
   the hairline band is ~95% masked instead of half. */
export const DEFAULT_CRANIUM_BANDS: CraniumMaskBands = {
  crownStart: 0.038,
  crownEnd: 0.1,
  backStart: 0.02,
  backEnd: -0.04,
  lateralStart: 0.072,
  lateralEnd: 0.095,
};

/** Slider ranges. Metres, because every other head-space number is metres. */
export const CRANIUM_BAND_LIMITS: Record<keyof CraniumMaskBands, [number, number]> = {
  crownStart: [-0.05, 0.15],
  crownEnd: [-0.05, 0.15],
  backStart: [-0.12, 0.12],
  backEnd: [-0.12, 0.12],
  lateralStart: [0.02, 0.11],
  lateralEnd: [0.02, 0.11],
};

export const CRANIUM_BAND_ORDER: readonly (keyof CraniumMaskBands)[] = [
  'crownStart', 'crownEnd', 'backStart', 'backEnd', 'lateralStart', 'lateralEnd',
];

/** Panel labels. Kept here so the slider list and the mask stay in step. */
export const CRANIUM_BAND_LABELS: Record<keyof CraniumMaskBands, string> = {
  crownStart: 'CROWN START (Y)',
  crownEnd: 'CROWN END (Y)',
  backStart: 'BACK START (Z)',
  backEnd: 'BACK END (Z)',
  lateralStart: 'TEMPLE START (X)',
  lateralEnd: 'TEMPLE END (X)',
};

/**
 * Hair-covered cranium mask in head-local metres.
 *
 * 1.0 over the back/top of the skull, 0.0 at the forehead hairline, temples,
 * face, ears and neck. Every edge is a smoothstep band, so no crease appears at
 * the boundary and facial morphs near the brow stay untouched.
 *
 * Frame matches `headBuild.basePositions`: Y up, +Z toward the face.
 */
export function craniumMask(
  x: number,
  y: number,
  z: number,
  bands: CraniumMaskBands = DEFAULT_CRANIUM_BANDS,
): number {
  const crown = smoothstep(bands.crownStart, bands.crownEnd, y);
  /* +Z is the face, so this edge is authored high-to-low. */
  const back = smoothstep(bands.backStart, bands.backEnd, z);
  const lateral = 1 - smoothstep(bands.lateralStart, bands.lateralEnd, Math.abs(x));
  return crown * back * lateral;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  /* A collapsed band would divide by zero, so a band that is not strictly
     ordered becomes a hard step at its midpoint. The sliders can reach that
     state; a step is the readable outcome, NaN in the mask is not. */
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Inward offset along the vertex normal, weighted by the mask.
 *
 * Writes into `out` (allocated once per head build by the caller) and returns
 * it. `out` is a *scratch* base: it is handed to `applyNeckDelta` as the source
 * positions but is never written back into the head's `basePositions`, so the
 * sculpt brush, `.tri` morphs and body weight all keep their authored bases and
 * setting `millimetres` back to 0 restores the surface exactly.
 */
export function applyCraniumShrink(
  basePositions: Float32Array,
  normals: Float32Array | undefined,
  millimetres: number,
  out: Float32Array,
  bands: CraniumMaskBands = DEFAULT_CRANIUM_BANDS,
): Float32Array {
  out.set(basePositions);
  if (!normals || millimetres <= 0) return out;
  const d = millimetres / 1000;
  for (let i = 0; i < out.length; i += 3) {
    const w = craniumMask(out[i], out[i + 1], out[i + 2], bands);
    if (w <= 0) continue;
    out[i] -= normals[i] * d * w;
    out[i + 1] -= normals[i + 1] * d * w;
    out[i + 2] -= normals[i + 2] * d * w;
  }
  return out;
}

/** Reused by the self-check so the mask and the pass are asserted together. */
export const CRANIUM_SHRINK_LIMITS = { min: 0, max: 100, step: 1, default: 4 } as const;

export function craniumShrinkMetres(millimetres: number): number {
  const clamped = Math.min(CRANIUM_SHRINK_LIMITS.max, Math.max(0, millimetres));
  return clamped / 1000;
}

/** Clamp a band patch into its slider ranges; keeps stored state valid. */
export function coerceCraniumBands(patch: Partial<CraniumMaskBands> | undefined): CraniumMaskBands {
  const out = { ...DEFAULT_CRANIUM_BANDS };
  if (!patch) return out;
  for (const key of CRANIUM_BAND_ORDER) {
    const v = patch[key];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const [min, max] = CRANIUM_BAND_LIMITS[key];
    out[key] = Math.min(max, Math.max(min, v));
  }
  return out;
}

/** Scratch buffer helper: same array while the vertex count is stable. */
export function ensureScratch(
  previous: Float32Array | null,
  length: number,
): Float32Array {
  return previous && previous.length === length ? previous : new Float32Array(length);
}

export type CraniumShrinkVector = THREE.Vector3;
