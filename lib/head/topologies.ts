/**
 * lib/head/topologies.ts
 *
 * Vertex-count metadata for the two head topologies the pack ships.
 *
 * `neckDeltas.ts` is generated against the 11761-vertex UBE base only. A head
 * absent from this table renders without a topology badge rather than a guess.
 */

export interface HeadTopology {
  verts: number;
  family: 'UBE base' | 'RaceMenu export';
  /** True when `NECK_DELTA_INDICES` / `NECK_SEAM_HEAD_INDICES` index this mesh. */
  seamDeltas: boolean;
}

export const HEAD_TOPOLOGIES: Readonly<Record<string, HeadTopology>> = {
  'headMesh-96612a53f30f4e56': { verts: 11761, family: 'UBE base', seamDeltas: true },
  'preset-279bbfa8f35ce962-face': { verts: 11498, family: 'RaceMenu export', seamDeltas: false },
};

export function headTopology(id: string | null | undefined): HeadTopology | undefined {
  return id ? HEAD_TOPOLOGIES[id] : undefined;
}
