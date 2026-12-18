export interface AtlasRequest {
  id: number;
  widthMeters: number;
  heightMeters: number;
  priority: number;
  minTexels: number;
}

export interface PackedIsland {
  id: number;
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  rotated: boolean;
  pxX: number;
  pxY: number;
  pxW: number;
  pxH: number;
}

interface PlacedRect {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rotated: boolean;
}

/**
 * Deterministic shelf packer with binary search over texels-per-meter.
 * Guarantees non-overlapping islands with at least `gutter` pixels between
 * neighboring islands and atlas borders.
 */
export function packLightmapAtlas(
  requests: AtlasRequest[],
  atlasSize = 512,
  gutter = 4,
): { islands: PackedIsland[]; texelsPerMeter: number; coverage: number } {
  const tryPack = (tpm: number): PlacedRect[] | null => {
    const items = requests.map((r) => {
      const rw = Math.max(r.minTexels, Math.ceil(r.widthMeters * tpm * r.priority));
      const rh = Math.max(r.minTexels, Math.ceil(r.heightMeters * tpm * r.priority));
      // Orient shorter side as height for tighter shelf packing
      if (rw >= rh) {
        return { id: r.id, w: rw, h: rh, rotated: false };
      }
      return { id: r.id, w: rh, h: rw, rotated: true };
    });

    items.sort((a, b) => (b.h !== a.h ? b.h - a.h : b.w - a.w || a.id - b.id));

    const placed: PlacedRect[] = [];
    const shelves: { y: number; h: number; x: number }[] = [];
    let nextY = gutter;

    for (const item of items) {
      if (item.w + gutter * 2 > atlasSize || item.h + gutter * 2 > atlasSize) {
        return null;
      }

      // First-fit shelf with minimal wasted height
      let bestShelf = -1;
      let bestWaste = Infinity;
      for (let i = 0; i < shelves.length; i++) {
        const s = shelves[i];
        if (item.h <= s.h && s.x + item.w + gutter <= atlasSize) {
          const waste = s.h - item.h;
          if (waste < bestWaste) {
            bestWaste = waste;
            bestShelf = i;
          }
        }
      }

      if (bestShelf >= 0) {
        const s = shelves[bestShelf];
        placed.push({
          id: item.id,
          x: s.x,
          y: s.y,
          w: item.w,
          h: item.h,
          rotated: item.rotated,
        });
        s.x += item.w + gutter;
      } else {
        if (nextY + item.h + gutter > atlasSize) {
          return null;
        }
        shelves.push({ y: nextY, h: item.h, x: gutter + item.w + gutter });
        placed.push({
          id: item.id,
          x: gutter,
          y: nextY,
          w: item.w,
          h: item.h,
          rotated: item.rotated,
        });
        nextY += item.h + gutter;
      }
    }

    return placed;
  };

  let lo = 1.0;
  let hi = 96.0;
  let best = tryPack(lo);
  let bestTpm = lo;

  // Binary search for largest texels-per-meter that fits
  for (let iter = 0; iter < 18; iter++) {
    const mid = (lo + hi) * 0.5;
    const res = tryPack(mid);
    if (res) {
      best = res;
      bestTpm = mid;
      lo = mid;
    } else {
      hi = mid;
    }
  }

  if (!best) {
    // Fallback if caller requested too many islands for atlasSize
    throw new Error(`Lightmap atlas (${atlasSize}px) overflow with ${requests.length} islands.`);
  }

  const inv = 1 / atlasSize;
  let usedPx = 0;
  const islands = new Array<PackedIsland>(requests.length);
  for (const r of best) {
    usedPx += r.w * r.h;
    // Inset by 0.5 texel so bilinear sampling stays strictly inside valid island texels
    const inset = r.w > 1 && r.h > 1 ? 0.5 : 0.25;
    islands[r.id] = {
      id: r.id,
      u0: (r.x + inset) * inv,
      v0: (r.y + inset) * inv,
      u1: (r.x + r.w - inset) * inv,
      v1: (r.y + r.h - inset) * inv,
      rotated: r.rotated,
      pxX: r.x,
      pxY: r.y,
      pxW: r.w,
      pxH: r.h,
    };
  }

  return {
    islands,
    texelsPerMeter: bestTpm,
    coverage: usedPx / (atlasSize * atlasSize),
  };
}
