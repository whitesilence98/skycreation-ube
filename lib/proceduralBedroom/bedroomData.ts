import { packLightmapAtlas, type AtlasRequest } from './atlas';

export type Vec3 = [number, number, number];
export type Vec2 = [number, number];

export type MaterialId =
  | 'wall'
  | 'ceiling'
  | 'floor'
  | 'trim'
  | 'wood'
  | 'wardrobe'
  | 'mattress'
  | 'duvet'
  | 'linen'
  | 'rug'
  | 'charcoal'
  | 'lampShade'
  | 'deskShade'
  | 'ceilingDiffuser'
  | 'screen'
  | 'blinds'
  | 'glass'
  | 'sky'
  | 'artA'
  | 'artB'
  | 'chairFabric';

export interface BakerMaterial {
  id: number;
  name: MaterialId;
  albedo: Vec3; // linear RGB
  emissive: Vec3; // linear RGB radiance
}

export interface AreaLight {
  /** 0 = rect quad (pos=corner, u=edge1, v=edge2), 1 = sphere (pos=center, u[0]=radius) */
  kind: 0 | 1;
  pos: Vec3;
  u: Vec3;
  v: Vec3;
  normal: Vec3;
  radiance: Vec3; // linear RGB
  /** Fraction of direct NEE baked into lightmap (indirect bounces always use 1.0) */
  directWeight: number;
}

export interface MeshGroupData {
  material: MaterialId;
  materialIndex: number;
  positions: Float32Array;
  normals: Float32Array;
  uv0: Float32Array;
  uv1: Float32Array;
  islandIds: Uint32Array;
  castShadow: boolean;
  receiveShadow: boolean;
}

export interface BedroomData {
  atlasSize: number;
  texelsPerMeter: number;
  atlasCoverage: number;
  islandCount: number;
  materials: BakerMaterial[];
  groups: MeshGroupData[];
  areaLights: AreaLight[];
  totalTriangles: number;
}

export const ROOM = {
  width: 4.5, // X: -2.25 .. 2.25
  depth: 4.0, // Z: -2.00 .. 2.00
  height: 2.8, // Y:  0.00 .. 2.80
} as const;

const srgbToLinear = (c: number): number =>
  c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

const hexLin = (hex: number): Vec3 => [
  srgbToLinear(((hex >> 16) & 255) / 255),
  srgbToLinear(((hex >> 8) & 255) / 255),
  srgbToLinear((hex & 255) / 255),
];

export const MATERIAL_LIST: BakerMaterial[] = [
  { id: 0, name: 'wall', albedo: hexLin(0xd4cdc1), emissive: [0, 0, 0] },
  { id: 1, name: 'ceiling', albedo: hexLin(0xdcd8d0), emissive: [0, 0, 0] },
  { id: 2, name: 'floor', albedo: hexLin(0x9a7551), emissive: [0, 0, 0] },
  { id: 3, name: 'trim', albedo: hexLin(0xd8d3c9), emissive: [0, 0, 0] },
  { id: 4, name: 'wood', albedo: hexLin(0x8c623d), emissive: [0, 0, 0] },
  { id: 5, name: 'wardrobe', albedo: hexLin(0xcac3b7), emissive: [0, 0, 0] },
  { id: 6, name: 'mattress', albedo: hexLin(0xd8d3c9), emissive: [0, 0, 0] },
  { id: 7, name: 'duvet', albedo: hexLin(0x526474), emissive: [0, 0, 0] },
  { id: 8, name: 'linen', albedo: hexLin(0xd4cfc5), emissive: [0, 0, 0] },
  { id: 9, name: 'rug', albedo: hexLin(0xb1a696), emissive: [0, 0, 0] },
  { id: 10, name: 'charcoal', albedo: hexLin(0x2b2b31), emissive: [0, 0, 0] },
  { id: 11, name: 'lampShade', albedo: hexLin(0xe2d2b8), emissive: [3.2, 1.85, 0.78] },
  { id: 12, name: 'deskShade', albedo: hexLin(0x32343b), emissive: [0, 0, 0] },
  { id: 13, name: 'ceilingDiffuser', albedo: hexLin(0xe6dfd2), emissive: [2.4, 2.05, 1.55] },
  { id: 14, name: 'screen', albedo: hexLin(0x1f2833), emissive: [0.35, 0.58, 0.95] },
  { id: 15, name: 'blinds', albedo: hexLin(0xc9c2b5), emissive: [0, 0, 0] },
  { id: 16, name: 'glass', albedo: hexLin(0x263242), emissive: [0, 0, 0] },
  { id: 17, name: 'sky', albedo: [0, 0, 0], emissive: [0.22, 0.36, 0.68] },
  { id: 18, name: 'artA', albedo: hexLin(0xc4b8a6), emissive: [0, 0, 0] },
  { id: 19, name: 'artB', albedo: hexLin(0xb5bec2), emissive: [0, 0, 0] },
  { id: 20, name: 'chairFabric', albedo: hexLin(0x464a52), emissive: [0, 0, 0] },
];

const MAT_INDEX = new Map<MaterialId, number>(MATERIAL_LIST.map((m) => [m.name, m.id]));

interface PendingTri {
  mat: MaterialId;
  p: [Vec3, Vec3, Vec3];
  n: [Vec3, Vec3, Vec3];
  uv0: [Vec2, Vec2, Vec2];
  /** Local normalized UV inside `islandId` in [0, 1] */
  lu: [Vec2, Vec2, Vec2];
  islandId: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

type TransformFn = (p: Vec3) => Vec3;
const identity: TransformFn = (p) => p;

function makeRotateY(cx: number, cz: number, rad: number): { pos: TransformFn; dir: TransformFn } {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    pos: ([x, y, z]) => {
      const dx = x - cx;
      const dz = z - cz;
      return [cx + dx * c + dz * s, y, cz - dx * s + dz * c];
    },
    dir: ([x, y, z]) => [x * c + z * s, y, -x * s + z * c],
  };
}

function makeRotateX(cy: number, cz: number, rad: number): { pos: TransformFn; dir: TransformFn } {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    pos: ([x, y, z]) => {
      const dy = y - cy;
      const dz = z - cz;
      return [x, cy + dy * c - dz * s, cz + dy * s + dz * c];
    },
    dir: ([x, y, z]) => [x, y * c - z * s, y * s + z * c],
  };
}

interface BoxOpts {
  bevel?: number;
  priority?: number;
  skip?: Partial<Record<'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz', boolean>>;
  rotY?: number;
  rotX?: number;
  minTexels?: number;
}

class SceneBuilder {
  tris: PendingTri[] = [];
  islands: AtlasRequest[] = [];
  areaLights: AreaLight[] = [];

  allocIsland(w: number, h: number, priority = 1.0, minTexels = 2): number {
    const id = this.islands.length;
    this.islands.push({
      id,
      widthMeters: Math.max(0.02, w),
      heightMeters: Math.max(0.02, h),
      priority,
      minTexels,
    });
    return id;
  }

  /** Adds a triangle guaranteed to wind toward `refNormal`. */
  addTri(
    mat: MaterialId,
    p0: Vec3,
    p1: Vec3,
    p2: Vec3,
    uv0_0: Vec2,
    uv0_1: Vec2,
    uv0_2: Vec2,
    lu0: Vec2,
    lu1: Vec2,
    lu2: Vec2,
    islandId: number,
    refNormal: Vec3,
    nOverride?: [Vec3, Vec3, Vec3],
  ): void {
    const gn = norm(cross(sub(p1, p0), sub(p2, p0)));
    if (dot(gn, refNormal) >= 0) {
      const n = nOverride ?? [gn, gn, gn];
      this.tris.push({
        mat,
        p: [p0, p1, p2],
        n,
        uv0: [uv0_0, uv0_1, uv0_2],
        lu: [lu0, lu1, lu2],
        islandId,
      });
    } else {
      const fn: Vec3 = [-gn[0], -gn[1], -gn[2]];
      const n: [Vec3, Vec3, Vec3] = nOverride ? [nOverride[0], nOverride[2], nOverride[1]] : [fn, fn, fn];
      this.tris.push({
        mat,
        p: [p0, p2, p1],
        n,
        uv0: [uv0_0, uv0_2, uv0_1],
        lu: [lu0, lu2, lu1],
        islandId,
      });
    }
  }

  /** Adds a quad (p0->p1 = u axis, p0->p3 = v axis) with `uv0` in meters. */
  addQuad(
    mat: MaterialId,
    p0: Vec3,
    p1: Vec3,
    p2: Vec3,
    p3: Vec3,
    refNormal: Vec3,
    wMeters: number,
    hMeters: number,
    priority = 1.0,
    minTexels = 2,
    uv0Scale: Vec2 = [1, 1],
    uv0Fit01 = false,
  ): void {
    const island = this.allocIsland(wMeters, hMeters, priority, minTexels);
    const uMax = uv0Fit01 ? 1 : wMeters * uv0Scale[0];
    const vMax = uv0Fit01 ? 1 : hMeters * uv0Scale[1];
    this.addTri(mat, p0, p1, p2, [0, 0], [uMax, 0], [uMax, vMax], [0, 0], [1, 0], [1, 1], island, refNormal);
    this.addTri(mat, p0, p2, p3, [0, 0], [uMax, vMax], [0, vMax], [0, 0], [1, 1], [0, 1], island, refNormal);
  }

  addBox(mat: MaterialId, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, opts: BoxOpts = {}): void {
    const b = Math.min(opts.bevel ?? 0, sx * 0.35, sy * 0.35, sz * 0.35);
    const prio = opts.priority ?? 1.0;
    const minT = opts.minTexels ?? 2;
    const skip = opts.skip ?? {};
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;

    let tp: TransformFn = identity;
    let td: TransformFn = identity;
    if (opts.rotX) {
      const rx = makeRotateX(0, 0, opts.rotX);
      const prevP = tp;
      const prevD = td;
      tp = (p) => rx.pos(prevP(p));
      td = (d) => rx.dir(prevD(d));
    }
    if (opts.rotY) {
      const ry = makeRotateY(0, 0, opts.rotY);
      const prevP = tp;
      const prevD = td;
      tp = (p) => ry.pos(prevP(p));
      td = (d) => ry.dir(prevD(d));
    }
    const W = (x: number, y: number, z: number): Vec3 => {
      const r = tp([x, y, z]);
      return [cx + r[0], cy + r[1], cz + r[2]];
    };
    const N = (x: number, y: number, z: number): Vec3 => norm(td([x, y, z]));

    const emitQ = (
      a: Vec3,
      b_: Vec3,
      c: Vec3,
      d: Vec3,
      rn: Vec3,
      ua: Vec2,
      ub: Vec2,
      uc: Vec2,
      ud: Vec2,
      la: Vec2,
      lb: Vec2,
      lc: Vec2,
      ld: Vec2,
      island: number,
    ) => {
      this.addTri(mat, a, b_, c, ua, ub, uc, la, lb, lc, island, rn);
      this.addTri(mat, a, c, d, ua, uc, ud, la, lc, ld, island, rn);
    };

    if (b <= 1e-4) {
      if (!skip.py) {
        const isl = this.allocIsland(sx, sz, prio, minT);
        emitQ(W(-hx, hy, -hz), W(hx, hy, -hz), W(hx, hy, hz), W(-hx, hy, hz), N(0, 1, 0),
          [0, 0], [sx, 0], [sx, sz], [0, sz], [0, 0], [1, 0], [1, 1], [0, 1], isl);
      }
      if (!skip.ny) {
        const isl = this.allocIsland(sx, sz, prio * 0.6, minT);
        emitQ(W(-hx, -hy, hz), W(hx, -hy, hz), W(hx, -hy, -hz), W(-hx, -hy, -hz), N(0, -1, 0),
          [0, 0], [sx, 0], [sx, sz], [0, sz], [0, 0], [1, 0], [1, 1], [0, 1], isl);
      }
      if (!skip.pz) {
        const isl = this.allocIsland(sx, sy, prio, minT);
        emitQ(W(-hx, -hy, hz), W(hx, -hy, hz), W(hx, hy, hz), W(-hx, hy, hz), N(0, 0, 1),
          [0, 0], [sx, 0], [sx, sy], [0, sy], [0, 0], [1, 0], [1, 1], [0, 1], isl);
      }
      if (!skip.nz) {
        const isl = this.allocIsland(sx, sy, prio, minT);
        emitQ(W(hx, -hy, -hz), W(-hx, -hy, -hz), W(-hx, hy, -hz), W(hx, hy, -hz), N(0, 0, -1),
          [0, 0], [sx, 0], [sx, sy], [0, sy], [0, 0], [1, 0], [1, 1], [0, 1], isl);
      }
      if (!skip.px) {
        const isl = this.allocIsland(sz, sy, prio, minT);
        emitQ(W(hx, -hy, hz), W(hx, -hy, -hz), W(hx, hy, -hz), W(hx, hy, hz), N(1, 0, 0),
          [0, 0], [sz, 0], [sz, sy], [0, sy], [0, 0], [1, 0], [1, 1], [0, 1], isl);
      }
      if (!skip.nx) {
        const isl = this.allocIsland(sz, sy, prio, minT);
        emitQ(W(-hx, -hy, -hz), W(-hx, -hy, hz), W(-hx, hy, hz), W(-hx, hy, -hz), N(-1, 0, 0),
          [0, 0], [sz, 0], [sz, sy], [0, sy], [0, 0], [1, 0], [1, 1], [0, 1], isl);
      }
      return;
    }

    // Beveled box: 6 inset main faces + 12 edge bevel quads + 8 corner bevel tris.
    // All packed with zero overlap inside 6 rectangular islands.
    const ix = hx - b;
    const iy = hy - b;
    const iz = hz - b;
    const bx = b / sx;
    const bz = b / sz;
    const syInner = Math.max(1e-4, sy - 2 * b);
    const szInner = Math.max(1e-4, sz - 2 * b);

    // +Y island (owns +Y main, 4 top bevels, 4 top corners)
    {
      const isl = this.allocIsland(sx, sz, prio, Math.max(minT, 3));
      const lu = (u: number, v: number): Vec2 => [u, v];
      const u0 = (u: number, v: number): Vec2 => [u * sx, v * sz];
      if (!skip.py) {
        emitQ(
          W(-ix, hy, -iz), W(ix, hy, -iz), W(ix, hy, iz), W(-ix, hy, iz), N(0, 1, 0),
          u0(bx, bz), u0(1 - bx, bz), u0(1 - bx, 1 - bz), u0(bx, 1 - bz),
          lu(bx, bz), lu(1 - bx, bz), lu(1 - bx, 1 - bz), lu(bx, 1 - bz), isl,
        );
      }
      // Top bevels
      emitQ(W(-ix, hy, iz), W(ix, hy, iz), W(ix, iy, hz), W(-ix, iy, hz), N(0, 1, 1),
        u0(bx, 1 - bz), u0(1 - bx, 1 - bz), u0(1 - bx, 1), u0(bx, 1),
        lu(bx, 1 - bz), lu(1 - bx, 1 - bz), lu(1 - bx, 1), lu(bx, 1), isl);
      emitQ(W(ix, hy, -iz), W(-ix, hy, -iz), W(-ix, iy, -hz), W(ix, iy, -hz), N(0, 1, -1),
        u0(1 - bx, bz), u0(bx, bz), u0(bx, 0), u0(1 - bx, 0),
        lu(1 - bx, bz), lu(bx, bz), lu(bx, 0), lu(1 - bx, 0), isl);
      emitQ(W(ix, hy, -iz), W(hx, iy, -iz), W(hx, iy, iz), W(ix, hy, iz), N(1, 1, 0),
        u0(1 - bx, bz), u0(1, bz), u0(1, 1 - bz), u0(1 - bx, 1 - bz),
        lu(1 - bx, bz), lu(1, bz), lu(1, 1 - bz), lu(1 - bx, 1 - bz), isl);
      emitQ(W(-hx, iy, -iz), W(-ix, hy, -iz), W(-ix, hy, iz), W(-hx, iy, iz), N(-1, 1, 0),
        u0(0, bz), u0(bx, bz), u0(bx, 1 - bz), u0(0, 1 - bz),
        lu(0, bz), lu(bx, bz), lu(bx, 1 - bz), lu(0, 1 - bz), isl);
      // 4 top corners
      this.addTri(mat, W(-ix, hy, -iz), W(-hx, iy, -iz), W(-ix, iy, -hz),
        u0(bx, bz), u0(0, bz), u0(bx, 0), lu(bx, bz), lu(0, bz), lu(bx, 0), isl, N(-1, 1, -1));
      this.addTri(mat, W(ix, hy, -iz), W(ix, iy, -hz), W(hx, iy, -iz),
        u0(1 - bx, bz), u0(1 - bx, 0), u0(1, bz), lu(1 - bx, bz), lu(1 - bx, 0), lu(1, bz), isl, N(1, 1, -1));
      this.addTri(mat, W(ix, hy, iz), W(hx, iy, iz), W(ix, iy, hz),
        u0(1 - bx, 1 - bz), u0(1, 1 - bz), u0(1 - bx, 1), lu(1 - bx, 1 - bz), lu(1, 1 - bz), lu(1 - bx, 1), isl, N(1, 1, 1));
      this.addTri(mat, W(-ix, hy, iz), W(-ix, iy, hz), W(-hx, iy, iz),
        u0(bx, 1 - bz), u0(bx, 1), u0(0, 1 - bz), lu(bx, 1 - bz), lu(bx, 1), lu(0, 1 - bz), isl, N(-1, 1, 1));
    }

    // -Y island (owns -Y main, 4 bottom bevels, 4 bottom corners)
    {
      const isl = this.allocIsland(sx, sz, prio * 0.65, Math.max(minT, 3));
      const lu = (u: number, v: number): Vec2 => [u, v];
      const u0 = (u: number, v: number): Vec2 => [u * sx, v * sz];
      if (!skip.ny) {
        emitQ(
          W(-ix, -hy, iz), W(ix, -hy, iz), W(ix, -hy, -iz), W(-ix, -hy, -iz), N(0, -1, 0),
          u0(bx, 1 - bz), u0(1 - bx, 1 - bz), u0(1 - bx, bz), u0(bx, bz),
          lu(bx, 1 - bz), lu(1 - bx, 1 - bz), lu(1 - bx, bz), lu(bx, bz), isl,
        );
      }
      emitQ(W(-ix, -iy, hz), W(ix, -iy, hz), W(ix, -hy, iz), W(-ix, -hy, iz), N(0, -1, 1),
        u0(bx, 1), u0(1 - bx, 1), u0(1 - bx, 1 - bz), u0(bx, 1 - bz),
        lu(bx, 1), lu(1 - bx, 1), lu(1 - bx, 1 - bz), lu(bx, 1 - bz), isl);
      emitQ(W(ix, -iy, -hz), W(-ix, -iy, -hz), W(-ix, -hy, -iz), W(ix, -hy, -iz), N(0, -1, -1),
        u0(1 - bx, 0), u0(bx, 0), u0(bx, bz), u0(1 - bx, bz),
        lu(1 - bx, 0), lu(bx, 0), lu(bx, bz), lu(1 - bx, bz), isl);
      emitQ(W(ix, -hy, iz), W(hx, -iy, iz), W(hx, -iy, -iz), W(ix, -hy, -iz), N(1, -1, 0),
        u0(1 - bx, 1 - bz), u0(1, 1 - bz), u0(1, bz), u0(1 - bx, bz),
        lu(1 - bx, 1 - bz), lu(1, 1 - bz), lu(1, bz), lu(1 - bx, bz), isl);
      emitQ(W(-hx, -iy, iz), W(-ix, -hy, iz), W(-ix, -hy, -iz), W(-hx, -iy, -iz), N(-1, -1, 0),
        u0(0, 1 - bz), u0(bx, 1 - bz), u0(bx, bz), u0(0, bz),
        lu(0, 1 - bz), lu(bx, 1 - bz), lu(bx, bz), lu(0, bz), isl);
      this.addTri(mat, W(-ix, -hy, -iz), W(-ix, -iy, -hz), W(-hx, -iy, -iz),
        u0(bx, bz), u0(bx, 0), u0(0, bz), lu(bx, bz), lu(bx, 0), lu(0, bz), isl, N(-1, -1, -1));
      this.addTri(mat, W(ix, -hy, -iz), W(hx, -iy, -iz), W(ix, -iy, -hz),
        u0(1 - bx, bz), u0(1, bz), u0(1 - bx, 0), lu(1 - bx, bz), lu(1, bz), lu(1 - bx, 0), isl, N(1, -1, -1));
      this.addTri(mat, W(ix, -hy, iz), W(ix, -iy, hz), W(hx, -iy, iz),
        u0(1 - bx, 1 - bz), u0(1 - bx, 1), u0(1, 1 - bz), lu(1 - bx, 1 - bz), lu(1 - bx, 1), lu(1, 1 - bz), isl, N(1, -1, 1));
      this.addTri(mat, W(-ix, -hy, iz), W(-hx, -iy, iz), W(-ix, -iy, hz),
        u0(bx, 1 - bz), u0(0, 1 - bz), u0(bx, 1), lu(bx, 1 - bz), lu(0, 1 - bz), lu(bx, 1), isl, N(-1, -1, 1));
    }

    // +Z island (owns +Z main + 2 front vertical bevels)
    {
      const isl = this.allocIsland(sx, syInner, prio, minT);
      if (!skip.pz) {
        emitQ(W(-ix, -iy, hz), W(ix, -iy, hz), W(ix, iy, hz), W(-ix, iy, hz), N(0, 0, 1),
          [b, b], [sx - b, b], [sx - b, sy - b], [b, sy - b],
          [bx, 0], [1 - bx, 0], [1 - bx, 1], [bx, 1], isl);
      }
      emitQ(W(-hx, -iy, iz), W(-ix, -iy, hz), W(-ix, iy, hz), W(-hx, iy, iz), N(-1, 0, 1),
        [0, b], [b, b], [b, sy - b], [0, sy - b], [0, 0], [bx, 0], [bx, 1], [0, 1], isl);
      emitQ(W(ix, -iy, hz), W(hx, -iy, iz), W(hx, iy, iz), W(ix, iy, hz), N(1, 0, 1),
        [sx - b, b], [sx, b], [sx, sy - b], [sx - b, sy - b], [1 - bx, 0], [1, 0], [1, 1], [1 - bx, 1], isl);
    }

    // -Z island (owns -Z main + 2 back vertical bevels)
    {
      const isl = this.allocIsland(sx, syInner, prio, minT);
      if (!skip.nz) {
        emitQ(W(ix, -iy, -hz), W(-ix, -iy, -hz), W(-ix, iy, -hz), W(ix, iy, -hz), N(0, 0, -1),
          [b, b], [sx - b, b], [sx - b, sy - b], [b, sy - b],
          [bx, 0], [1 - bx, 0], [1 - bx, 1], [bx, 1], isl);
      }
      emitQ(W(hx, -iy, -iz), W(ix, -iy, -hz), W(ix, iy, -hz), W(hx, iy, -iz), N(1, 0, -1),
        [0, b], [b, b], [b, sy - b], [0, sy - b], [0, 0], [bx, 0], [bx, 1], [0, 1], isl);
      emitQ(W(-ix, -iy, -hz), W(-hx, -iy, -iz), W(-hx, iy, -iz), W(-ix, iy, -hz), N(-1, 0, -1),
        [sx - b, b], [sx, b], [sx, sy - b], [sx - b, sy - b], [1 - bx, 0], [1, 0], [1, 1], [1 - bx, 1], isl);
    }

    if (!skip.px) {
      const isl = this.allocIsland(szInner, syInner, prio, minT);
      emitQ(W(hx, -iy, iz), W(hx, -iy, -iz), W(hx, iy, -iz), W(hx, iy, iz), N(1, 0, 0),
        [b, b], [sz - b, b], [sz - b, sy - b], [b, sy - b], [0, 0], [1, 0], [1, 1], [0, 1], isl);
    }
    if (!skip.nx) {
      const isl = this.allocIsland(szInner, syInner, prio, minT);
      emitQ(W(-hx, -iy, -iz), W(-hx, -iy, iz), W(-hx, iy, iz), W(-hx, iy, -iz), N(-1, 0, 0),
        [b, b], [sz - b, b], [sz - b, sy - b], [b, sy - b], [0, 0], [1, 0], [1, 1], [0, 1], isl);
    }
  }

  addCylinder(
    mat: MaterialId,
    cx: number,
    yBottom: number,
    cz: number,
    rBottom: number,
    rTop: number,
    height: number,
    segments = 16,
    openEnds = false,
    priority = 0.6,
    invert = false,
  ): void {
    const circ = Math.PI * (rBottom + rTop);
    const sideIsland = this.allocIsland(circ, height, priority, 2);
    const yTop = yBottom + height;
    const slope = (rBottom - rTop) / (height || 1);

    for (let i = 0; i < segments; i++) {
      const t0 = i / segments;
      const t1 = (i + 1) / segments;
      const a0 = t0 * Math.PI * 2;
      const a1 = t1 * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);

      const pb0: Vec3 = [cx + c0 * rBottom, yBottom, cz + s0 * rBottom];
      const pb1: Vec3 = [cx + c1 * rBottom, yBottom, cz + s1 * rBottom];
      const pt1: Vec3 = [cx + c1 * rTop, yTop, cz + s1 * rTop];
      const pt0: Vec3 = [cx + c0 * rTop, yTop, cz + s0 * rTop];

      const sign = invert ? -1 : 1;
      const n0 = norm([c0 * sign, slope * sign, s0 * sign]);
      const n1 = norm([c1 * sign, slope * sign, s1 * sign]);
      const rn = norm([(c0 + c1) * sign, slope * 2 * sign, (s0 + s1) * sign]);

      this.addTri(mat, pb0, pt0, pt1, [t0 * circ, 0], [t0 * circ, height], [t1 * circ, height],
        [t0, 0], [t0, 1], [t1, 1], sideIsland, rn, [n0, n0, n1]);
      this.addTri(mat, pb0, pt1, pb1, [t0 * circ, 0], [t1 * circ, height], [t1 * circ, 0],
        [t0, 0], [t1, 1], [t1, 0], sideIsland, rn, [n0, n1, n1]);
    }

    if (!openEnds) {
      if (rTop > 1e-4) {
        const cap = this.allocIsland(rTop * 2, rTop * 2, priority * 0.6, 2);
        const center: Vec3 = [cx, yTop, cz];
        for (let i = 0; i < segments; i++) {
          const a0 = (i / segments) * Math.PI * 2;
          const a1 = ((i + 1) / segments) * Math.PI * 2;
          const p0: Vec3 = [cx + Math.cos(a0) * rTop, yTop, cz + Math.sin(a0) * rTop];
          const p1: Vec3 = [cx + Math.cos(a1) * rTop, yTop, cz + Math.sin(a1) * rTop];
          this.addTri(mat, center, p1, p0,
            [rTop, rTop], [rTop + Math.cos(a1) * rTop, rTop + Math.sin(a1) * rTop],
            [rTop + Math.cos(a0) * rTop, rTop + Math.sin(a0) * rTop],
            [0.5, 0.5], [0.5 + 0.5 * Math.cos(a1), 0.5 + 0.5 * Math.sin(a1)],
            [0.5 + 0.5 * Math.cos(a0), 0.5 + 0.5 * Math.sin(a0)],
            cap, [0, 1, 0]);
        }
      }
      if (rBottom > 1e-4) {
        const cap = this.allocIsland(rBottom * 2, rBottom * 2, priority * 0.6, 2);
        const center: Vec3 = [cx, yBottom, cz];
        for (let i = 0; i < segments; i++) {
          const a0 = (i / segments) * Math.PI * 2;
          const a1 = ((i + 1) / segments) * Math.PI * 2;
          const p0: Vec3 = [cx + Math.cos(a0) * rBottom, yBottom, cz + Math.sin(a0) * rBottom];
          const p1: Vec3 = [cx + Math.cos(a1) * rBottom, yBottom, cz + Math.sin(a1) * rBottom];
          this.addTri(mat, center, p0, p1,
            [rBottom, rBottom], [rBottom + Math.cos(a0) * rBottom, rBottom + Math.sin(a0) * rBottom],
            [rBottom + Math.cos(a1) * rBottom, rBottom + Math.sin(a1) * rBottom],
            [0.5, 0.5], [0.5 + 0.5 * Math.cos(a0), 0.5 + 0.5 * Math.sin(a0)],
            [0.5 + 0.5 * Math.cos(a1), 0.5 + 0.5 * Math.sin(a1)],
            cap, [0, -1, 0]);
        }
      }
    }
  }
}

export function buildBedroomData(atlasSize = 512): BedroomData {
  const b = new SceneBuilder();
  const hw = ROOM.width * 0.5; // 2.25
  const hd = ROOM.depth * 0.5; // 2.00
  const H = ROOM.height; // 2.80

  // ---------------------------------------------------------------------------
  // 1. Watertight Room Shell (inward-facing normals)
  // ---------------------------------------------------------------------------
  // Floor (y = 0)
  b.addQuad('floor', [-hw, 0, hd], [hw, 0, hd], [hw, 0, -hd], [-hw, 0, -hd], [0, 1, 0], ROOM.width, ROOM.depth, 1.15);
  // Ceiling (y = H)
  b.addQuad('ceiling', [-hw, H, -hd], [hw, H, -hd], [hw, H, hd], [-hw, H, hd], [0, -1, 0], ROOM.width, ROOM.depth, 1.05);
  // Back wall (z = -hd, normal +Z)
  b.addQuad('wall', [-hw, 0, -hd], [hw, 0, -hd], [hw, H, -hd], [-hw, H, -hd], [0, 0, 1], ROOM.width, H, 1.1);
  // Right wall (x = hw, normal -X)
  b.addQuad('wall', [hw, 0, -hd], [hw, 0, hd], [hw, H, hd], [hw, H, -hd], [-1, 0, 0], ROOM.depth, H, 1.05);
  // Front wall (z = hd, normal -Z) — behind camera usually
  b.addQuad('wall', [hw, 0, hd], [-hw, 0, hd], [-hw, H, hd], [hw, H, hd], [0, 0, -1], ROOM.width, H, 0.9);

  // Left wall (x = -hw, normal +X) split around recessed window
  const winZ0 = -0.85;
  const winZ1 = 0.65;
  const winY0 = 0.95;
  const winY1 = 2.25;
  const winW = winZ1 - winZ0; // 1.50
  const winH = winY1 - winY0; // 1.30
  const winDepth = 0.14;

  // Below window
  b.addQuad('wall', [-hw, 0, -hd], [-hw, 0, hd], [-hw, winY0, hd], [-hw, winY0, -hd], [1, 0, 0], ROOM.depth, winY0, 1.0);
  // Above window
  b.addQuad('wall', [-hw, winY1, -hd], [-hw, winY1, hd], [-hw, H, hd], [-hw, H, -hd], [1, 0, 0], ROOM.depth, H - winY1, 1.0);
  // Left of window (toward back wall)
  b.addQuad('wall', [-hw, winY0, -hd], [-hw, winY0, winZ0], [-hw, winY1, winZ0], [-hw, winY1, -hd], [1, 0, 0], winZ0 + hd, winH, 1.0);
  // Right of window (toward front wall)
  b.addQuad('wall', [-hw, winY0, winZ1], [-hw, winY0, hd], [-hw, winY1, hd], [-hw, winY1, winZ1], [1, 0, 0], hd - winZ1, winH, 1.0);

  // Window recess jambs (watertight box going to -hw - winDepth)
  const wx = -hw - winDepth;
  b.addQuad('trim', [wx, winY0, winZ0], [-hw, winY0, winZ0], [-hw, winY0, winZ1], [wx, winY0, winZ1], [0, 1, 0], winDepth, winW, 0.7);
  b.addQuad('trim', [-hw, winY1, winZ0], [wx, winY1, winZ0], [wx, winY1, winZ1], [-hw, winY1, winZ1], [0, -1, 0], winDepth, winW, 0.7);
  b.addQuad('trim', [wx, winY0, winZ0], [wx, winY1, winZ0], [-hw, winY1, winZ0], [-hw, winY0, winZ0], [0, 0, 1], winDepth, winH, 0.7);
  b.addQuad('trim', [-hw, winY0, winZ1], [-hw, winY1, winZ1], [wx, winY1, winZ1], [wx, winY0, winZ1], [0, 0, -1], winDepth, winH, 0.7);

  // Dim evening sky backing (watertight closure behind window)
  b.addQuad('sky', [wx, winY0, winZ0], [wx, winY0, winZ1], [wx, winY1, winZ1], [wx, winY1, winZ0], [1, 0, 0], winW, winH, 0.3);
  // Window mullions (wooden sash)
  const winCZ = (winZ0 + winZ1) * 0.5;
  const winCY = (winY0 + winY1) * 0.5;
  b.addBox('trim', wx + 0.03, winCY, winCZ, 0.035, winH, 0.035, { priority: 0.3 });
  b.addBox('trim', wx + 0.03, winCY, winCZ, 0.035, 0.035, winW, { priority: 0.3 });
  // Subtle interior glass pane (does not block light aggressively in viewer)
  b.addQuad('glass', [wx + 0.025, winY0, winZ0], [wx + 0.025, winY0, winZ1], [wx + 0.025, winY1, winZ1], [wx + 0.025, winY1, winZ0], [1, 0, 0], winW, winH, 0.15, 1);

  // Wooden window casing & sill
  const casW = 0.075;
  const casT = 0.02;
  b.addBox('trim', -hw + casT * 0.5, winY1 + casW * 0.5, winCZ, casT, casW, winW + casW * 2, { bevel: 0.004, priority: 0.45, skip: { nx: true } });
  b.addBox('trim', -hw + casT * 0.5, winCY, winZ0 - casW * 0.5, casT, winH, casW, { bevel: 0.004, priority: 0.45, skip: { nx: true } });
  b.addBox('trim', -hw + casT * 0.5, winCY, winZ1 + casW * 0.5, casT, winH, casW, { bevel: 0.004, priority: 0.45, skip: { nx: true } });
  b.addBox('trim', -hw - winDepth * 0.5 + 0.035, winY0 - 0.014, winCZ, winDepth + 0.07, 0.028, winW + casW * 2 + 0.06, { bevel: 0.005, priority: 0.65 });

  // Half-open horizontal Venetian blinds (headrail + 15 tilted slats)
  b.addBox('blinds', -hw - 0.04, winY1 - 0.022, winCZ, 0.04, 0.038, winW - 0.02, { priority: 0.3 });
  const slatCount = 15;
  for (let i = 0; i < slatCount; i++) {
    const sy = winY1 - 0.075 - i * ((winH - 0.1) / slatCount);
    // Single tilted quad per slat to keep island count compact while blocking/bouncing light nicely
    const tilt = 0.55; // half-open
    const halfD = 0.018;
    const dx = Math.cos(tilt) * halfD;
    const dy = Math.sin(tilt) * halfD;
    const x0 = -hw - 0.045 - dx;
    const x1 = -hw - 0.045 + dx;
    b.addQuad('blinds', [x0, sy - dy, winZ0 + 0.01], [x0, sy - dy, winZ1 - 0.01], [x1, sy + dy, winZ1 - 0.01], [x1, sy + dy, winZ0 + 0.01],
      norm([-dy, dx, 0]), winW - 0.02, halfD * 2, 0.2, 2);
  }

  // Baseboards (skipping door opening on front wall)
  const bbH = 0.095;
  const bbT = 0.016;
  b.addBox('trim', 0, bbH * 0.5, -hd + bbT * 0.5, ROOM.width, bbH, bbT, { bevel: 0.003, priority: 0.35, skip: { ny: true, nz: true } });
  b.addBox('trim', -hw + bbT * 0.5, bbH * 0.5, 0, bbT, bbH, ROOM.depth, { bevel: 0.003, priority: 0.35, skip: { ny: true, nx: true } });
  b.addBox('trim', hw - bbT * 0.5, bbH * 0.5, 0, bbT, bbH, ROOM.depth, { bevel: 0.003, priority: 0.35, skip: { ny: true, px: true } });
  // Front wall baseboards (door at x: 0.95 .. 1.85)
  const doorX0 = 0.95;
  const doorX1 = 1.85;
  const doorH = 2.08;
  b.addBox('trim', (-hw + doorX0) * 0.5, bbH * 0.5, hd - bbT * 0.5, doorX0 + hw, bbH, bbT, { bevel: 0.003, priority: 0.3, skip: { ny: true, pz: true } });
  b.addBox('trim', (doorX1 + hw) * 0.5, bbH * 0.5, hd - bbT * 0.5, hw - doorX1, bbH, bbT, { bevel: 0.003, priority: 0.3, skip: { ny: true, pz: true } });

  // ---------------------------------------------------------------------------
  // 2. Standard Framed Bedroom Door (front wall, right side)
  // ---------------------------------------------------------------------------
  const doorCX = (doorX0 + doorX1) * 0.5;
  const doorW = doorX1 - doorX0;
  // Door casing
  b.addBox('trim', doorCX, doorH + 0.04, hd - 0.014, doorW + 0.16, 0.08, 0.028, { bevel: 0.004, priority: 0.4, skip: { pz: true } });
  b.addBox('trim', doorX0 - 0.04, doorH * 0.5, hd - 0.014, 0.08, doorH, 0.028, { bevel: 0.004, priority: 0.4, skip: { pz: true, ny: true } });
  b.addBox('trim', doorX1 + 0.04, doorH * 0.5, hd - 0.014, 0.08, doorH, 0.028, { bevel: 0.004, priority: 0.4, skip: { pz: true, ny: true } });
  // Door leaf & two raised-frame recessed panel accents
  b.addBox('trim', doorCX, doorH * 0.5, hd - 0.012, doorW - 0.01, doorH - 0.005, 0.022, { priority: 0.7, skip: { pz: true, ny: true } });
  b.addBox('wardrobe', doorCX, 1.46, hd - 0.025, 0.58, 0.78, 0.008, { bevel: 0.003, priority: 0.45, skip: { pz: true } });
  b.addBox('wardrobe', doorCX, 0.54, hd - 0.025, 0.58, 0.68, 0.008, { bevel: 0.003, priority: 0.45, skip: { pz: true } });
  // Lever handle (lifted dark charcoal)
  b.addBox('charcoal', doorX0 + 0.09, 1.0, hd - 0.036, 0.045, 0.045, 0.024, { bevel: 0.004, priority: 0.2 });
  b.addBox('charcoal', doorX0 + 0.14, 1.0, hd - 0.056, 0.12, 0.018, 0.016, { bevel: 0.004, priority: 0.2 });

  // ---------------------------------------------------------------------------
  // 3. Woven Rug & Bed (against back wall, left-of-center)
  // ---------------------------------------------------------------------------
  const bedCX = -0.62;
  const bedW = 1.56; // queen-ish compact
  const bedL = 2.02;
  const bedCZ = -hd + bedL * 0.5 + 0.02;

  // Woven rug underneath bed
  b.addBox('rug', bedCX, 0.007, bedCZ + 0.28, 2.35, 0.014, 1.85, { bevel: 0.004, priority: 0.95, skip: { ny: true } });

  // Bed wooden frame (4 legs, side rails, footboard, headboard)
  const legH = 0.18;
  const railH = 0.16;
  const railY = legH + railH * 0.5;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.addBox('wood', bedCX + sx * (bedW * 0.5 - 0.045), legH * 0.5, bedCZ + sz * (bedL * 0.5 - 0.045), 0.065, legH, 0.065, { bevel: 0.006, priority: 0.35, skip: { ny: true } });
    }
  }
  b.addBox('wood', bedCX - bedW * 0.5 + 0.02, railY, bedCZ, 0.04, railH, bedL, { bevel: 0.006, priority: 0.65 });
  b.addBox('wood', bedCX + bedW * 0.5 - 0.02, railY, bedCZ, 0.04, railH, bedL, { bevel: 0.006, priority: 0.65 });
  b.addBox('wood', bedCX, railY + 0.03, bedCZ + bedL * 0.5 - 0.022, bedW, railH + 0.06, 0.044, { bevel: 0.008, priority: 0.7 });
  // Headboard
  b.addBox('wood', bedCX, 0.62, -hd + 0.04, bedW + 0.04, 1.06, 0.055, { bevel: 0.01, priority: 0.85, skip: { nz: true } });

  // Mattress
  const matH = 0.24;
  const matY = legH + 0.08 + matH * 0.5; // 0.38
  b.addBox('mattress', bedCX, matY, bedCZ + 0.01, bedW - 0.08, matH, bedL - 0.08, { bevel: 0.035, priority: 0.85, skip: { ny: true } });

  // Blanket / duvet (draped over lower ~70% of mattress)
  const duvL = 1.42;
  const duvCZ = bedCZ + 0.31;
  b.addBox('duvet', bedCX, matY + 0.045, duvCZ, bedW - 0.02, matH + 0.05, duvL, { bevel: 0.055, priority: 1.05, skip: { ny: true } });
  // Folded light linen top cuff
  b.addBox('linen', bedCX, matY + 0.145, duvCZ - duvL * 0.5 + 0.14, bedW - 0.01, 0.065, 0.28, { bevel: 0.024, priority: 0.75, skip: { ny: true } });

  // Two pillows (slightly propped against headboard)
  b.addBox('linen', bedCX - 0.36, matY + 0.20, -hd + 0.30, 0.62, 0.16, 0.38, { bevel: 0.055, priority: 0.75, rotX: 0.22, rotY: 0.04 });
  b.addBox('linen', bedCX + 0.36, matY + 0.20, -hd + 0.30, 0.62, 0.16, 0.38, { bevel: 0.055, priority: 0.75, rotX: 0.22, rotY: -0.05 });

  // 2 Framed minimalist wall prints above the bed
  for (const [idx, ox] of ([-0.38, 0.38] as const).entries()) {
    const fx = bedCX + ox;
    const fy = 1.72;
    b.addBox('charcoal', fx, fy, -hd + 0.012, 0.48, 0.62, 0.024, { bevel: 0.003, priority: 0.3, skip: { nz: true } });
    b.addQuad(idx === 0 ? 'artA' : 'artB',
      [fx - 0.21, fy - 0.28, -hd + 0.025], [fx + 0.21, fy - 0.28, -hd + 0.025],
      [fx + 0.21, fy + 0.28, -hd + 0.025], [fx - 0.21, fy + 0.28, -hd + 0.025],
      [0, 0, 1], 0.42, 0.56, 0.65, 4, [1, 1], true);
  }

  // ---------------------------------------------------------------------------
  // 4. Nightstand & Bedside Table Lamp (left of bed)
  // ---------------------------------------------------------------------------
  const nsX = -1.78;
  const nsZ = -1.72;
  const nsW = 0.48;
  const nsD = 0.42;
  const nsH = 0.54;
  b.addBox('wood', nsX, nsH * 0.5 + 0.04, nsZ, nsW, nsH - 0.08, nsD, { bevel: 0.008, priority: 0.75 });
  // Nightstand top overhang
  b.addBox('wood', nsX, nsH, nsZ, nsW + 0.02, 0.024, nsD + 0.02, { bevel: 0.006, priority: 0.8 });
  // 4 short legs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.addBox('wood', nsX + sx * 0.19, 0.04, nsZ + sz * 0.16, 0.036, 0.08, 0.036, { bevel: 0.004, priority: 0.25, skip: { ny: true } });
    }
  }
  // 2 beveled drawers + knobs
  b.addBox('wood', nsX, 0.40, nsZ + nsD * 0.5 + 0.008, nsW - 0.05, 0.18, 0.018, { bevel: 0.004, priority: 0.5, skip: { nz: true } });
  b.addBox('wood', nsX, 0.20, nsZ + nsD * 0.5 + 0.008, nsW - 0.05, 0.18, 0.018, { bevel: 0.004, priority: 0.5, skip: { nz: true } });
  b.addBox('charcoal', nsX, 0.40, nsZ + nsD * 0.5 + 0.024, 0.026, 0.026, 0.018, { bevel: 0.004, priority: 0.15 });
  b.addBox('charcoal', nsX, 0.20, nsZ + nsD * 0.5 + 0.024, 0.026, 0.026, 0.018, { bevel: 0.004, priority: 0.15 });

  // Bedside table lamp (warm ~2700K)
  const lampX = nsX - 0.02;
  const lampZ = nsZ - 0.02;
  const lampY = nsH + 0.012;
  b.addCylinder('charcoal', lampX, lampY, lampZ, 0.075, 0.058, 0.035, 14, false, 0.3);
  b.addCylinder('charcoal', lampX, lampY + 0.035, lampZ, 0.012, 0.012, 0.20, 10, false, 0.2);
  // Tapered fabric shade (outer + inner so both catch glow)
  b.addCylinder('lampShade', lampX, lampY + 0.19, lampZ, 0.145, 0.095, 0.21, 18, true, 0.65, false);
  b.addCylinder('lampShade', lampX, lampY + 0.19, lampZ, 0.142, 0.092, 0.21, 18, true, 0.4, true);

  // ---------------------------------------------------------------------------
  // 5. Wardrobe / Closet (back wall, right corner)
  // ---------------------------------------------------------------------------
  const wrX = 1.38;
  const wrZ = -1.68;
  const wrW = 1.32;
  const wrD = 0.58;
  const wrH = 2.16;
  b.addBox('wardrobe', wrX, wrH * 0.5, wrZ, wrW, wrH, wrD, { bevel: 0.008, priority: 0.85, skip: { ny: true, nz: true } });
  // Crown molding & plinth
  b.addBox('wardrobe', wrX, wrH + 0.02, wrZ + 0.01, wrW + 0.04, 0.04, wrD + 0.03, { bevel: 0.006, priority: 0.5 });
  b.addBox('wardrobe', wrX, 0.035, wrZ + wrD * 0.5 - 0.01, wrW - 0.02, 0.07, 0.03, { priority: 0.3, skip: { ny: true } });
  // Two recessed panel doors
  for (const side of [-1, 1]) {
    const dx = wrX + side * (wrW * 0.25);
    const dw = wrW * 0.5 - 0.014;
    const dh = wrH - 0.10;
    const dz = wrZ + wrD * 0.5 + 0.01;
    // Outer door border rails (creates crisp recessed panel)
    const rail = 0.065;
    b.addBox('wardrobe', dx, 0.07 + rail * 0.5, dz, dw, rail, 0.018, { bevel: 0.003, priority: 0.4, skip: { nz: true } });
    b.addBox('wardrobe', dx, 0.07 + dh - rail * 0.5, dz, dw, rail, 0.018, { bevel: 0.003, priority: 0.4, skip: { nz: true } });
    b.addBox('wardrobe', dx - dw * 0.5 + rail * 0.5, 0.07 + dh * 0.5, dz, rail, dh - rail * 2, 0.018, { bevel: 0.003, priority: 0.4, skip: { nz: true } });
    b.addBox('wardrobe', dx + dw * 0.5 - rail * 0.5, 0.07 + dh * 0.5, dz, rail, dh - rail * 2, 0.018, { bevel: 0.003, priority: 0.4, skip: { nz: true } });
    // Middle cross rail
    b.addBox('wardrobe', dx, 0.92, dz, dw - rail * 2, 0.055, 0.016, { bevel: 0.003, priority: 0.35, skip: { nz: true } });
    // Vertical charcoal handle near center seam
    const hx = wrX + side * 0.045;
    b.addBox('charcoal', hx, 1.12, dz + 0.022, 0.016, 0.22, 0.016, { bevel: 0.003, priority: 0.2 });
    b.addBox('charcoal', hx, 1.20, dz + 0.012, 0.014, 0.014, 0.016, { priority: 0.15 });
    b.addBox('charcoal', hx, 1.04, dz + 0.012, 0.014, 0.014, 0.016, { priority: 0.15 });
  }

  // ---------------------------------------------------------------------------
  // 6. Study Desk, Chair, Monitor & Desk Lamp (right wall)
  // ---------------------------------------------------------------------------
  const dkW = 0.62; // depth into room (X)
  const dkL = 1.28; // length along wall (Z)
  const dkH = 0.74;
  const dkX = hw - dkW * 0.5 - 0.02; // 1.92
  const dkZ = -0.32;
  // Tabletop
  b.addBox('wood', dkX, dkH, dkZ, dkW, 0.032, dkL, { bevel: 0.008, priority: 0.95 });
  // Left legs (charcoal metal frame)
  for (const sx of [-1, 1]) {
    b.addBox('charcoal', dkX + sx * (dkW * 0.5 - 0.045), dkH * 0.5 - 0.01, dkZ - dkL * 0.5 + 0.045, 0.038, dkH - 0.02, 0.038, { bevel: 0.004, priority: 0.3, skip: { ny: true } });
  }
  b.addBox('charcoal', dkX, 0.18, dkZ - dkL * 0.5 + 0.045, dkW - 0.09, 0.03, 0.03, { priority: 0.2 });
  // Right-side drawer unit under desk
  const drW = 0.54;
  const drL = 0.40;
  const drH = dkH - 0.03;
  const drZ = dkZ + dkL * 0.5 - drL * 0.5 - 0.02;
  b.addBox('wardrobe', dkX + 0.02, drH * 0.5, drZ, drW, drH, drL, { bevel: 0.006, priority: 0.65, skip: { ny: true } });
  for (let i = 0; i < 3; i++) {
    const dy = 0.14 + i * 0.21;
    b.addBox('wardrobe', dkX + 0.02 - drW * 0.5 - 0.008, dy, drZ, 0.016, 0.19, drL - 0.03, { bevel: 0.003, priority: 0.4, skip: { px: true } });
    b.addBox('charcoal', dkX + 0.02 - drW * 0.5 - 0.02, dy, drZ, 0.012, 0.014, 0.10, { bevel: 0.002, priority: 0.15 });
  }

  // Monitor (facing -X toward chair/room)
  const monX = dkX + 0.14;
  const monZ = dkZ - 0.14;
  const topY = dkH + 0.016;
  b.addBox('charcoal', monX, topY + 0.008, monZ, 0.18, 0.016, 0.24, { bevel: 0.003, priority: 0.3, skip: { ny: true } });
  b.addBox('charcoal', monX + 0.04, topY + 0.14, monZ, 0.028, 0.26, 0.055, { bevel: 0.003, priority: 0.25 });
  // Bezel body
  b.addBox('charcoal', monX - 0.01, topY + 0.29, monZ, 0.024, 0.34, 0.56, { bevel: 0.004, priority: 0.5 });
  // Glowing screen quad
  b.addQuad('screen',
    [monX - 0.023, topY + 0.135, monZ + 0.265], [monX - 0.023, topY + 0.135, monZ - 0.265],
    [monX - 0.023, topY + 0.445, monZ - 0.265], [monX - 0.023, topY + 0.445, monZ + 0.265],
    [-1, 0, 0], 0.53, 0.31, 0.4, 2, [1, 1], true);

  // Keyboard & desk mat
  b.addBox('charcoal', dkX - 0.09, topY + 0.002, monZ, 0.24, 0.004, 0.54, { priority: 0.25, skip: { ny: true } });
  b.addBox('charcoal', dkX - 0.08, topY + 0.010, monZ, 0.12, 0.014, 0.32, { bevel: 0.003, priority: 0.25, skip: { ny: true } });

  // Desk lamp (back-left corner of desk)
  const dlX = dkX + 0.16;
  const dlZ = dkZ + 0.42;
  b.addCylinder('charcoal', dlX, topY, dlZ, 0.07, 0.065, 0.018, 12, false, 0.25);
  b.addCylinder('charcoal', dlX, topY + 0.018, dlZ, 0.009, 0.009, 0.36, 8, false, 0.15);
  // Arm leaning slightly inward toward desk center
  b.addBox('charcoal', dlX - 0.07, topY + 0.40, dlZ - 0.03, 0.16, 0.014, 0.014, { rotY: -0.35, priority: 0.15 });
  // Lamp head & warm emissive disc
  const headX = dlX - 0.14;
  const headY = topY + 0.35;
  const headZ = dlZ - 0.06;
  b.addCylinder('deskShade', headX, headY, headZ, 0.068, 0.028, 0.09, 12, true, 0.3);
  b.addCylinder('lampShade', headX, headY + 0.005, headZ, 0.062, 0.062, 0.008, 12, false, 0.25);

  // Study chair (tucked slightly angled facing +X)
  const chX = dkX - 0.56;
  const chZ = dkZ - 0.12;
  const chRot = -0.24;
  const seatY = 0.45;
  b.addBox('chairFabric', chX, seatY, chZ, 0.44, 0.065, 0.44, { bevel: 0.02, priority: 0.65, rotY: chRot });
  // Backrest (shifted -X in chair local space)
  const chR = makeRotateY(chX, chZ, chRot);
  const backP = chR.pos([chX - 0.20, seatY + 0.26, chZ]);
  b.addBox('chairFabric', backP[0], backP[1], backP[2], 0.055, 0.34, 0.42, { bevel: 0.02, priority: 0.6, rotY: chRot });
  // Chair legs
  for (const sx of [-0.17, 0.17]) {
    for (const sz of [-0.17, 0.17]) {
      const lp = chR.pos([chX + sx, 0, chZ + sz]);
      b.addCylinder('charcoal', lp[0], 0, lp[2], 0.015, 0.018, seatY - 0.02, 8, false, 0.18);
    }
  }
  // Backrest support posts
  for (const sz of [-0.12, 0.12]) {
    const sp = chR.pos([chX - 0.20, seatY + 0.08, chZ + sz]);
    b.addBox('charcoal', sp[0], sp[1], sp[2], 0.018, 0.16, 0.024, { rotY: chRot, priority: 0.15 });
  }

  // ---------------------------------------------------------------------------
  // 7. Flush-Mount Ceiling Lamp Fixture (center)
  // ---------------------------------------------------------------------------
  b.addCylinder('charcoal', 0, H - 0.026, 0, 0.22, 0.23, 0.026, 20, false, 0.35);
  b.addCylinder('ceilingDiffuser', 0, H - 0.068, 0, 0.17, 0.205, 0.044, 20, false, 0.55);

  // ---------------------------------------------------------------------------
  // 8. Area Lights for Rust GI Baker (Next-Event Estimation)
  // ---------------------------------------------------------------------------
  // Soft overhead ceiling light (directWeight 0.0 so real-time shadow-casting light stays crisp
  // and toggling G cleanly isolates the multi-bounce GI fill)
  b.areaLights.push({
    kind: 0,
    pos: [-0.16, H - 0.075, -0.16],
    u: [0.32, 0, 0],
    v: [0, 0, 0.32],
    normal: [0, -1, 0],
    radiance: [14.0, 11.4, 8.2],
    directWeight: 0.0,
  });

  // Warm bedside lamp (~2700K): sphere inside/around shade for rich warm omnidirectional bounce
  b.areaLights.push({
    kind: 1,
    pos: [lampX, lampY + 0.295, lampZ],
    u: [0.09, 0, 0],
    v: [0, 0, 0],
    normal: [0, 1, 0],
    radiance: [26.0, 14.5, 5.6],
    directWeight: 0.35,
  });

  // Desk lamp (subtle warm-neutral downward pool)
  b.areaLights.push({
    kind: 0,
    pos: [headX - 0.05, headY - 0.008, headZ - 0.05],
    u: [0.10, 0, 0],
    v: [0, 0, 0.10],
    normal: [0, -1, 0],
    radiance: [28.0, 21.0, 13.5],
    directWeight: 0.35,
  });

  // Monitor soft cool glow
  b.areaLights.push({
    kind: 0,
    pos: [monX - 0.032, topY + 0.14, monZ - 0.26],
    u: [0, 0, 0.52],
    v: [0, 0.30, 0],
    normal: [-1, 0, 0],
    radiance: [1.4, 2.3, 3.8],
    directWeight: 0.65,
  });

  // Faint cool evening sky ambient at window blinds
  b.areaLights.push({
    kind: 0,
    pos: [-hw + 0.015, winY0 + 0.02, winZ0 + 0.02],
    u: [0, 0, winW - 0.04],
    v: [0, winH - 0.04, 0],
    normal: [1, 0, 0],
    radiance: [0.52, 0.86, 1.75],
    directWeight: 0.75,
  });

  // ---------------------------------------------------------------------------
  // 9. Pack Non-Overlapping UV1 Lightmap Atlas & Finalize Groups
  // ---------------------------------------------------------------------------
  const packed = packLightmapAtlas(b.islands, atlasSize, 4);

  const buckets = new Map<MaterialId, PendingTri[]>();
  for (const t of b.tris) {
    let arr = buckets.get(t.mat);
    if (!arr) {
      arr = [];
      buckets.set(t.mat, arr);
    }
    arr.push(t);
  }

  const groups: MeshGroupData[] = [];
  let totalTriangles = 0;

  for (const [mat, tris] of buckets) {
    const triCount = tris.length;
    totalTriangles += triCount;
    const positions = new Float32Array(triCount * 9);
    const normals = new Float32Array(triCount * 9);
    const uv0 = new Float32Array(triCount * 6);
    const uv1 = new Float32Array(triCount * 6);
    const islandIds = new Uint32Array(triCount);

    for (let i = 0; i < triCount; i++) {
      const t = tris[i];
      const isl = packed.islands[t.islandId];
      islandIds[i] = t.islandId;
      for (let k = 0; k < 3; k++) {
        const vi = i * 9 + k * 3;
        positions[vi] = t.p[k][0];
        positions[vi + 1] = t.p[k][1];
        positions[vi + 2] = t.p[k][2];
        normals[vi] = t.n[k][0];
        normals[vi + 1] = t.n[k][1];
        normals[vi + 2] = t.n[k][2];

        const ui = i * 6 + k * 2;
        uv0[ui] = t.uv0[k][0];
        uv0[ui + 1] = t.uv0[k][1];

        const lu = t.lu[k][0];
        const lv = t.lu[k][1];
        if (isl.rotated) {
          uv1[ui] = isl.u0 + lv * (isl.u1 - isl.u0);
          uv1[ui + 1] = isl.v0 + lu * (isl.v1 - isl.v0);
        } else {
          uv1[ui] = isl.u0 + lu * (isl.u1 - isl.u0);
          uv1[ui + 1] = isl.v0 + lv * (isl.v1 - isl.v0);
        }
      }
    }

    const isShell = mat === 'floor' || mat === 'ceiling' || mat === 'wall' || mat === 'sky' || mat === 'glass';
    const isEmitter = mat === 'ceilingDiffuser' || mat === 'lampShade' || mat === 'sky' || mat === 'glass';
    groups.push({
      material: mat,
      materialIndex: MAT_INDEX.get(mat) ?? 0,
      positions,
      normals,
      uv0,
      uv1,
      islandIds,
      castShadow: !isShell && !isEmitter,
      receiveShadow: mat !== 'sky' && mat !== 'glass' && mat !== 'ceilingDiffuser',
    });
  }

  return {
    atlasSize,
    texelsPerMeter: packed.texelsPerMeter,
    atlasCoverage: packed.coverage,
    islandCount: b.islands.length,
    materials: MATERIAL_LIST,
    groups,
    areaLights: b.areaLights,
    totalTriangles,
  };
}
