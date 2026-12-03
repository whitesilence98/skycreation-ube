import * as THREE from 'three';
import type { SkeletonRegistry } from './skeleton';

/**
 * Decide which bones simulate, from the meshes rather than from a name list.
 *
 * AAA rigs tag physics bones in the asset. This pipeline has no tags - the body
 * arrives as NIF-converted meshes, and skin weights are the only ground truth
 * about which bone actually moves skin. So weighted vertex mass is the primary
 * signal; the name only picks which preset family to use.
 *
 * ponytail: one pass over skinIndex/skinWeight per registry build. Weights never
 * change for a given mesh, so cache by mesh uuid if this ever profiles hot.
 */

/** Never simulated, whatever the weight. */
const STRUCTURAL =
  /^(?:NPC Root|NPC COM|NPC Pelvis|NPC Spine|NPC Neck|NPC Head|NPCEyeBone|CME |Scene Root|Camera|x_NPC)/;

export type SoftGroup = 'chest' | 'glutes' | 'belly';

const FAMILY: readonly { re: RegExp; group: SoftGroup }[] = [
  { re: /^[LR] Breast0[1-3]$|^NPC [LR] Breast$/, group: 'chest' },
  { re: /^(?:NPC [LR] Butt|Butt)$/, group: 'glutes' },
  { re: /^(?:NPC Belly\d*|HDT Belly|Belly)$/, group: 'belly' },
];

export interface SoftBone {
  name: string;
  bone: THREE.Bone;
  group: SoftGroup;
  /** Summed skin weight mass - heavier means looser and slower. */
  mass: number;
  /** Rest offset from the parent, in parent space. The proxy's goal vector. */
  restLocal: THREE.Vector3;
}

/** Rest offset, with a floor so a zero-length bone cannot produce a NaN direction. */
function restOffset(registry: SkeletonRegistry, bone: THREE.Bone): THREE.Vector3 {
  const local = registry.restPose(bone.name)?.position.clone() ?? bone.position.clone();
  if (local.lengthSq() < 1e-8) local.set(0, 0.05, 0);
  return local;
}

export function discoverSoftBones(registry: SkeletonRegistry): SoftBone[] {
  /* 1. Weighted vertex mass per bone, across every registered skinned mesh. */
  const mass = new Map<string, number>();
  /* A swapped outfit re-registers under a new mesh but the same geometry, so
     key on geometry to avoid counting one body twice. */
  const seen = new Set<string>();
  for (const mesh of registry.skinnedMeshes) {
    if (!mesh.parent) continue;
    if (seen.has(mesh.geometry.uuid)) continue;
    seen.add(mesh.geometry.uuid);
    const skinIndex = mesh.geometry.getAttribute('skinIndex');
    const skinWeight = mesh.geometry.getAttribute('skinWeight');
    if (!skinIndex || !skinWeight) continue;
    const bones = mesh.skeleton.bones;
    for (let i = 0; i < skinIndex.count; i++) {
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k);
        if (w < 0.01) continue;
        const bone = bones[skinIndex.getComponent(i, k)];
        if (bone) mass.set(bone.name, (mass.get(bone.name) ?? 0) + w);
      }
    }
  }
  /* Fallback (b): nothing registered yet, so trust the XP32 name pattern. */
  const hasSkin = mass.size > 0;

  /* 2. Keep soft-family bones that actually carry skin. */
  const out: SoftBone[] = [];
  for (const [name, bone] of registry.byName) {
    if (STRUCTURAL.test(name)) continue;
    const family = FAMILY.find((f) => f.re.test(name));
    if (!family) continue;
    const m = mass.get(name) ?? 0;
    /* A soft bone with no weight deforms nothing. This is what rules out
       Breast00 - measured at 0 weighted meshes across 1,761 cached meshes. */
    if (hasSkin && m < 1) continue;
    out.push({
      name,
      bone,
      group: family.group,
      mass: Math.max(1, m),
      restLocal: restOffset(registry, bone),
    });
  }
  return out;
}
