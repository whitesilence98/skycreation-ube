import {
  CAMERA_CEILING_Y_MAX,
  CAMERA_COLLIDER_HEIGHT,
  CAMERA_FLOOR_Y_MIN,
  CAMERA_SCENE_FLOOR_Y,
} from '@/lib/scenes/camera';
import type { SceneBounds, SceneColliderBox } from '@/lib/scenes/types';

export interface CameraSlab {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Slab-method segment intersection returning earliest hit fraction in (0, 1], or 1 on miss.
 * Origins already inside a slab do not self-occlude unless an exit wall is intersected ahead.
 */
export function raySlabHit(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  slab: CameraSlab,
): number {
  let tmin = 0;
  let tmax = 1;
  const axes: readonly [number, number, number, number][] = [
    [ox, dx, slab.minX, slab.maxX],
    [oy, dy, slab.minY, slab.maxY],
    [oz, dz, slab.minZ, slab.maxZ],
  ];

  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-8) {
      if (o < lo || o > hi) return 1;
      continue;
    }
    const inv = 1 / d;
    let t1 = (lo - o) * inv;
    let t2 = (hi - o) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return 1;
  }

  return tmin > 0 ? tmin : 1;
}

function buildWallSlabs(bounds: SceneBounds, floorY: number, ceilingY: number): CameraSlab[] {
  const pad = 2.0;
  const minY = floorY - pad;
  const maxY = ceilingY + pad;
  return [
    {
      minX: bounds.minX - pad,
      maxX: bounds.minX,
      minY,
      maxY,
      minZ: bounds.minZ - pad,
      maxZ: bounds.maxZ + pad,
    },
    {
      minX: bounds.maxX,
      maxX: bounds.maxX + pad,
      minY,
      maxY,
      minZ: bounds.minZ - pad,
      maxZ: bounds.maxZ + pad,
    },
    {
      minX: bounds.minX - pad,
      maxX: bounds.maxX + pad,
      minY,
      maxY,
      minZ: bounds.minZ - pad,
      maxZ: bounds.minZ,
    },
    {
      minX: bounds.minX - pad,
      maxX: bounds.maxX + pad,
      minY,
      maxY,
      minZ: bounds.maxZ,
      maxZ: bounds.maxZ + pad,
    },
    // Floor & ceiling slabs
    {
      minX: bounds.minX - pad,
      maxX: bounds.maxX + pad,
      minY: floorY - pad,
      maxY: floorY,
      minZ: bounds.minZ - pad,
      maxZ: bounds.maxZ + pad,
    },
    {
      minX: bounds.minX - pad,
      maxX: bounds.maxX + pad,
      minY: ceilingY,
      maxY: ceilingY + pad,
      minZ: bounds.minZ - pad,
      maxZ: bounds.maxZ + pad,
    },
  ];
}

/**
 * Fires a 5-point cross-section bundle (center + ±probeRadius offsets) from pivot
 * toward desired camera position so corners/doorways do not pop or jitter.
 */
export function probeSpringArmOcclusion(
  pivotX: number,
  pivotY: number,
  pivotZ: number,
  wantX: number,
  wantY: number,
  wantZ: number,
  wallBounds: SceneBounds,
  colliders: readonly SceneColliderBox[],
  options?: {
    includeColliders?: boolean;
    probeRadius?: number;
    floorY?: number;
    ceilingY?: number;
  },
): number {
  const dx = wantX - pivotX;
  const dy = wantY - pivotY;
  const dz = wantZ - pivotZ;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return 1;

  const includeColliders = options?.includeColliders ?? true;
  const r = options?.probeRadius ?? 0.12;
  const floorY = options?.floorY ?? CAMERA_FLOOR_Y_MIN;
  const ceilingY = options?.ceilingY ?? CAMERA_CEILING_Y_MAX;

  const slabs = buildWallSlabs(wallBounds, floorY, ceilingY);
  if (includeColliders) {
    for (const c of colliders) {
      slabs.push({
        minX: c.minX,
        maxX: c.maxX,
        minY: CAMERA_SCENE_FLOOR_Y - 0.5,
        maxY: CAMERA_SCENE_FLOOR_Y + CAMERA_COLLIDER_HEIGHT,
        minZ: c.minZ,
        maxZ: c.maxZ,
      });
    }
  }

  // Build orthonormal lateral & vertical offsets perpendicular to arm direction
  const horizLen = Math.hypot(dx, dz);
  const rx = horizLen > 1e-5 ? -dz / horizLen : 1;
  const rz = horizLen > 1e-5 ? dx / horizLen : 0;

  const offsets: readonly [number, number, number][] = [
    [0, 0, 0],
    [rx * r, 0, rz * r],
    [-rx * r, 0, -rz * r],
    [0, r, 0],
    [0, -r, 0],
  ];

  let best = 1;
  for (const [ox, oy, oz] of offsets) {
    for (const slab of slabs) {
      const t = raySlabHit(pivotX + ox, pivotY + oy, pivotZ + oz, dx, dy, dz, slab);
      if (t < best) best = t;
    }
  }

  return best;
}

/**
 * Proactive "whisker" bias (GDC "50 Game Camera Mistakes"): samples ±28 deg rays
 * from the pivot toward the camera hemisphere to softly steer yaw away from side walls.
 */
export function sampleCameraWhiskerNudge(
  pivotX: number,
  pivotZ: number,
  camYaw: number,
  probeDist: number,
  wallBounds: SceneBounds,
): number {
  const slabs = buildWallSlabs(wallBounds, CAMERA_FLOOR_Y_MIN, CAMERA_CEILING_Y_MAX);
  const angleOffset = (28 * Math.PI) / 180;

  const castYaw = (yaw: number): number => {
    const dx = Math.sin(yaw) * probeDist;
    const dz = Math.cos(yaw) * probeDist;
    let best = 1;
    for (const slab of slabs) {
      const t = raySlabHit(pivotX, 0, pivotZ, dx, 0, dz, slab);
      if (t < best) best = t;
    }
    return best;
  };

  const leftClear = castYaw(camYaw - angleOffset);
  const rightClear = castYaw(camYaw + angleOffset);

  // If one side is closer to a wall, return signed bias to rotate away from it
  return rightClear - leftClear;
}
