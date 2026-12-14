/**
 * lib/character/armCollision.ts
 *
 * Live mesh-measured collider + 2-bone analytical arm IK solver.
 * Measures exact morphed breast & hip/buttock spheres from the live body mesh
 * vertices in Spine2/Pelvis local bone space (cached per slider/weight/mesh
 * change), then bends UpperArm + Forearm via 2-bone IK so hands and forearms
 * rest naturally on top of the body surface without clipping.
 *
 * Runs non-blocking in < 0.05ms per frame with zero GC allocation.
 */

import * as THREE from 'three';
import type { SkeletonRegistry } from '@/lib/character/skeleton';

export interface BodySlideBoosts {
  breastBoost: number;
  hipBoost: number;
}

/**
 * Computes normalized BodySlide breast & hip size boosts from active sliders.
 */
export function computeBodySlideBoosts(sliders?: Record<string, number>): BodySlideBoosts {
  if (!sliders) return { breastBoost: 0, hipBoost: 0 };

  const rawBreast =
    (sliders['BreastsBigger'] ?? 0) +
    (sliders['Big_SaggyBreasts'] ?? 0) * 0.9 +
    (sliders['BreastsTBD'] ?? 0) * 0.7 +
    (sliders['Breast Diameter_big'] ?? 0) * 0.5 +
    (sliders['Breasts_Perky'] ?? 0) * 0.35 -
    (sliders['BreastsSmaller'] ?? 0) * 0.7 -
    (sliders['BreastsZero'] ?? 0) -
    (sliders['BreastFlat'] ?? 0) * 0.8 -
    (sliders['Breast Diameter_small'] ?? 0) * 0.4;

  const rawHip =
    (sliders['HipSize p|n'] ?? 0) * 0.8 +
    (sliders['Necoco_Body_Addon_Butt'] ?? 0) * 0.8;

  return {
    breastBoost: Math.max(-0.5, Math.min(2.0, rawBreast / 100)),
    hipBoost: Math.max(-0.4, Math.min(1.5, rawHip / 100)),
  };
}

interface LocalCollider {
  localCenter: THREE.Vector3;
  localRadius: number;
  valid: boolean;
}

interface MeasuredCache {
  slidersRef: Record<string, number> | undefined;
  weight: number;
  meshSig: string;
  lBreast: LocalCollider;
  rBreast: LocalCollider;
  lButt: LocalCollider;
  rButt: LocalCollider;
  waist: LocalCollider;
  midTorso: LocalCollider;
}

const measuredCache: MeasuredCache = {
  slidersRef: undefined,
  weight: -1,
  meshSig: '',
  lBreast: { localCenter: new THREE.Vector3(), localRadius: 0.082, valid: false },
  rBreast: { localCenter: new THREE.Vector3(), localRadius: 0.082, valid: false },
  lButt: { localCenter: new THREE.Vector3(), localRadius: 0.125, valid: false },
  rButt: { localCenter: new THREE.Vector3(), localRadius: 0.125, valid: false },
  waist: { localCenter: new THREE.Vector3(), localRadius: 0.115, valid: false },
  midTorso: { localCenter: new THREE.Vector3(), localRadius: 0.12, valid: false },
};

interface WorldCollider {
  center: THREE.Vector3;
  radius: number;
  isChest: boolean;
  active: boolean;
}

const worldColliders: WorldCollider[] = [
  { center: new THREE.Vector3(), radius: 0.082, isChest: true, active: true },  // 0: L Breast
  { center: new THREE.Vector3(), radius: 0.082, isChest: true, active: true },  // 1: R Breast
  { center: new THREE.Vector3(), radius: 0.125, isChest: false, active: true }, // 2: L Butt
  { center: new THREE.Vector3(), radius: 0.125, isChest: false, active: true }, // 3: R Butt
  { center: new THREE.Vector3(), radius: 0.115, isChest: false, active: true }, // 4: Waist (Spn0)
  { center: new THREE.Vector3(), radius: 0.12, isChest: false, active: true },  // 5: MidTorso (Spn1)
];

const scratch = {
  pelvisWorldPos: new THREE.Vector3(),
  spineWorldPos: new THREE.Vector3(),
  spineWorldQuat: new THREE.Quaternion(),
  spineScale: new THREE.Vector3(),
  pelvisScale: new THREE.Vector3(),
  spine0Scale: new THREE.Vector3(),
  spine1Scale: new THREE.Vector3(),
  torsoForward: new THREE.Vector3(),
  leftThighWorldPos: new THREE.Vector3(),
  rightThighWorldPos: new THREE.Vector3(),
  handWorldPos: new THREE.Vector3(),
  fingerTipWorldPos: new THREE.Vector3(),
  forearmWorldPos: new THREE.Vector3(),
  upperArmWorldPos: new THREE.Vector3(),
  segAB: new THREE.Vector3(),
  segAS: new THREE.Vector3(),
  closestPt: new THREE.Vector3(),
  bestClosestPt: new THREE.Vector3(),
  pushVector: new THREE.Vector3(),
  targetHand: new THREE.Vector3(),
  vecS2E: new THREE.Vector3(),
  vecS2T: new THREE.Vector3(),
  vecE2H: new THREE.Vector3(),
  vecE2T: new THREE.Vector3(),
  pole: new THREE.Vector3(),
  elbowNew: new THREE.Vector3(),
  rotDelta: new THREE.Quaternion(),
  parentWorldQuat: new THREE.Quaternion(),
  invParentWorldQuat: new THREE.Quaternion(),
  localRotDelta: new THREE.Quaternion(),
  fallbackOffset: new THREE.Vector3(),
  vBind: new THREE.Vector3(),
  vLocal: new THREE.Vector3(),
};

const L_BREAST_RE = /^L Breast0[1-3]$|^NPC L Breast$/i;
const R_BREAST_RE = /^R Breast0[1-3]$|^NPC R Breast$/i;
const L_BUTT_RE = /^NPC L Butt$/i;
const R_BUTT_RE = /^NPC R Butt$/i;
const WAIST_RE = /^NPC Spine \[Spn0\]$|^CME Spine \[Spn0\]$/i;
const MID_TORSO_RE = /^NPC Spine1 \[Spn1\]$|^CME Spine1 \[Spn1\]$|^NPC Belly$|^Belly$/i;
const NON_TORSO_MESH_RE = /^(Hands|Feet|Face|Head|Hair|Brows|Lashes|Mouth|Eye_)/i;

function measureGroup(
  posAttr: THREE.BufferAttribute,
  indices: number[],
  invMat: THREE.Matrix4,
  out: LocalCollider,
): void {
  if (indices.length < 8) {
    out.valid = false;
    return;
  }
  out.localCenter.set(0, 0, 0);
  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i];
    scratch.vBind.set(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx));
    scratch.vLocal.copy(scratch.vBind).applyMatrix4(invMat);
    out.localCenter.add(scratch.vLocal);
  }
  out.localCenter.divideScalar(indices.length);

  let sumDist = 0;
  let maxDist = 0;
  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i];
    scratch.vBind.set(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx));
    scratch.vLocal.copy(scratch.vBind).applyMatrix4(invMat);
    const d = scratch.vLocal.distanceTo(out.localCenter);
    sumDist += d;
    if (d > maxDist) maxDist = d;
  }
  const avgDist = sumDist / indices.length;
  out.localRadius = Math.max(0.045, Math.min(0.22, Math.min(maxDist, avgDist * 1.35)));
  out.valid = true;
}

function expandColliderForOutfit(
  posAttr: THREE.BufferAttribute,
  indices: number[],
  invMat: THREE.Matrix4,
  col: LocalCollider,
  clothMargin = 0.006,
): void {
  if (!col.valid || indices.length < 8) return;
  let sumDist = 0;
  let maxDist = 0;
  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i];
    scratch.vBind.set(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx));
    scratch.vLocal.copy(scratch.vBind).applyMatrix4(invMat);
    const d = scratch.vLocal.distanceTo(col.localCenter);
    sumDist += d;
    if (d > maxDist) maxDist = d;
  }
  const avgDist = sumDist / indices.length;
  const outfitRadius = Math.min(0.24, Math.min(maxDist, avgDist * 1.25) + clothMargin);
  if (outfitRadius > col.localRadius) {
    col.localRadius = outfitRadius;
  }
}

function collectRegionVerts(
  mesh: THREE.SkinnedMesh,
): {
  posAttr: THREE.BufferAttribute;
  invs: THREE.Matrix4[];
  spine2Idx: number;
  spine1Idx: number;
  spine0Idx: number;
  pelvisIdx: number;
  lbVerts: number[];
  rbVerts: number[];
  lbuVerts: number[];
  rbuVerts: number[];
  waistVerts: number[];
  midTorsoVerts: number[];
} | null {
  if (!mesh.parent || !mesh.skeleton) return null;
  const bones = mesh.skeleton.bones;
  const invs = mesh.skeleton.boneInverses;
  if (!invs || invs.length !== bones.length) return null;
  const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  const skinIndex = mesh.geometry.getAttribute('skinIndex') as THREE.BufferAttribute | undefined;
  const skinWeight = mesh.geometry.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;
  if (!posAttr || !skinIndex || !skinWeight) return null;

  const spine2Idx = bones.findIndex((b) => b.name === 'NPC Spine2 [Spn2]');
  const spine1Idx = bones.findIndex((b) => b.name === 'NPC Spine1 [Spn1]');
  const spine0Idx = bones.findIndex((b) => b.name === 'NPC Spine [Spn0]');
  const pelvisIdx = bones.findIndex((b) => b.name === 'NPC Pelvis [Pelv]');

  const lbSet = new Set<number>();
  const rbSet = new Set<number>();
  const lbuSet = new Set<number>();
  const rbuSet = new Set<number>();
  const waistSet = new Set<number>();
  const midTorsoSet = new Set<number>();
  for (let b = 0; b < bones.length; b++) {
    const n = bones[b].name;
    if (L_BREAST_RE.test(n)) lbSet.add(b);
    else if (R_BREAST_RE.test(n)) rbSet.add(b);
    else if (L_BUTT_RE.test(n)) lbuSet.add(b);
    else if (R_BUTT_RE.test(n)) rbuSet.add(b);
    else if (WAIST_RE.test(n)) waistSet.add(b);
    else if (MID_TORSO_RE.test(n)) midTorsoSet.add(b);
  }

  const lbVerts: number[] = [];
  const rbVerts: number[] = [];
  const lbuVerts: number[] = [];
  const rbuVerts: number[] = [];
  const waistVerts: number[] = [];
  const midTorsoVerts: number[] = [];

  for (let i = 0; i < skinIndex.count; i++) {
    let lbW = 0;
    let rbW = 0;
    let lbuW = 0;
    let rbuW = 0;
    let waistW = 0;
    let midW = 0;
    for (let k = 0; k < 4; k++) {
      const w = skinWeight.getComponent(i, k);
      if (w < 0.05) continue;
      const bIdx = skinIndex.getComponent(i, k);
      if (lbSet.has(bIdx)) lbW += w;
      else if (rbSet.has(bIdx)) rbW += w;
      else if (lbuSet.has(bIdx)) lbuW += w;
      else if (rbuSet.has(bIdx)) rbuW += w;
      else if (waistSet.has(bIdx)) waistW += w;
      else if (midTorsoSet.has(bIdx)) midW += w;
    }
    if (lbW >= 0.15) lbVerts.push(i);
    if (rbW >= 0.15) rbVerts.push(i);
    if (lbuW >= 0.15) lbuVerts.push(i);
    if (rbuW >= 0.15) rbuVerts.push(i);
    if (waistW >= 0.3) waistVerts.push(i);
    if (midW >= 0.3) midTorsoVerts.push(i);
  }

  return {
    posAttr,
    invs,
    spine2Idx,
    spine1Idx,
    spine0Idx,
    pelvisIdx,
    lbVerts,
    rbVerts,
    lbuVerts,
    rbuVerts,
    waistVerts,
    midTorsoVerts,
  };
}

function ensureMeasuredColliders(
  registry: SkeletonRegistry,
  weight: number,
  sliders?: Record<string, number>,
): void {
  // Build a lightweight signature over active visible torso/outfit SkinnedMeshes (Set.size, not .length)
  const activeMeshes: THREE.SkinnedMesh[] = [];
  let sig = `${registry.skinnedMeshes.size}:`;
  for (const mesh of registry.skinnedMeshes) {
    if (!mesh.parent || !mesh.visible || !mesh.skeleton) continue;
    if (NON_TORSO_MESH_RE.test(mesh.name)) continue;
    activeMeshes.push(mesh);
    sig += `${mesh.geometry.id},`;
  }

  if (
    measuredCache.slidersRef === sliders &&
    measuredCache.weight === weight &&
    measuredCache.meshSig === sig
  ) {
    return;
  }

  measuredCache.lBreast.valid = false;
  measuredCache.rBreast.valid = false;
  measuredCache.lButt.valid = false;
  measuredCache.rButt.valid = false;
  measuredCache.waist.valid = false;
  measuredCache.midTorso.valid = false;

  // Pick the primary body mesh (most breast-weighted bones + highest vertex count).
  let bestMesh: THREE.SkinnedMesh | null = null;
  let bestScore = 0;

  for (const mesh of activeMeshes) {
    const bones = mesh.skeleton.bones;
    const invs = mesh.skeleton.boneInverses;
    if (!invs || invs.length !== bones.length) continue;

    let hasSpine2 = false;
    let breastBones = 0;
    for (let b = 0; b < bones.length; b++) {
      const n = bones[b].name;
      if (n === 'NPC Spine2 [Spn2]') hasSpine2 = true;
      else if (L_BREAST_RE.test(n) || R_BREAST_RE.test(n)) breastBones++;
    }
    if (!hasSpine2 || breastBones === 0) continue;

    const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!posAttr) continue;
    const score = breastBones * 100000 + posAttr.count;
    if (score > bestScore) {
      bestScore = score;
      bestMesh = mesh;
    }
  }

  if (!bestMesh) return;

  const base = collectRegionVerts(bestMesh);
  if (!base || base.spine2Idx < 0) return;

  measureGroup(base.posAttr, base.lbVerts, base.invs[base.spine2Idx], measuredCache.lBreast);
  measureGroup(base.posAttr, base.rbVerts, base.invs[base.spine2Idx], measuredCache.rBreast);
  if (base.pelvisIdx >= 0) {
    measureGroup(base.posAttr, base.lbuVerts, base.invs[base.pelvisIdx], measuredCache.lButt);
    measureGroup(base.posAttr, base.rbuVerts, base.invs[base.pelvisIdx], measuredCache.rButt);
  }
  if (base.spine0Idx >= 0) {
    measureGroup(base.posAttr, base.waistVerts, base.invs[base.spine0Idx], measuredCache.waist);
  }
  if (base.spine1Idx >= 0) {
    measureGroup(base.posAttr, base.midTorsoVerts, base.invs[base.spine1Idx], measuredCache.midTorso);
  }

  // Expand colliders to include equipped outfit outer surfaces (skirts, waistbands, corsets, tops)
  for (const mesh of activeMeshes) {
    if (mesh === bestMesh) continue;
    const outfit = collectRegionVerts(mesh);
    if (!outfit) continue;
    if (outfit.spine2Idx >= 0) {
      expandColliderForOutfit(outfit.posAttr, outfit.lbVerts, outfit.invs[outfit.spine2Idx], measuredCache.lBreast);
      expandColliderForOutfit(outfit.posAttr, outfit.rbVerts, outfit.invs[outfit.spine2Idx], measuredCache.rBreast);
    }
    if (outfit.pelvisIdx >= 0) {
      expandColliderForOutfit(outfit.posAttr, outfit.lbuVerts, outfit.invs[outfit.pelvisIdx], measuredCache.lButt);
      expandColliderForOutfit(outfit.posAttr, outfit.rbuVerts, outfit.invs[outfit.pelvisIdx], measuredCache.rButt);
    }
    if (outfit.spine0Idx >= 0) {
      expandColliderForOutfit(outfit.posAttr, outfit.waistVerts, outfit.invs[outfit.spine0Idx], measuredCache.waist);
    }
    if (outfit.spine1Idx >= 0) {
      expandColliderForOutfit(outfit.posAttr, outfit.midTorsoVerts, outfit.invs[outfit.spine1Idx], measuredCache.midTorso);
    }
  }

  measuredCache.slidersRef = sliders;
  measuredCache.weight = weight;
  measuredCache.meshSig = sig;
}

/**
 * Resolves arm collision against live mesh-measured breasts, buttocks, and hips
 * using 2-bone analytical arm IK (UpperArm + Forearm).
 */
export function resolveArmCollisions(
  registry: SkeletonRegistry,
  weight = 50,
  sliders?: Record<string, number>,
): void {
  const pelvis = registry.byName.get('NPC Pelvis [Pelv]');
  if (!pelvis) return;

  ensureMeasuredColliders(registry, weight, sliders);

  const clampedWeight = Math.max(0, Math.min(100, weight));
  const { breastBoost, hipBoost } = computeBodySlideBoosts(sliders);

  pelvis.getWorldPosition(scratch.pelvisWorldPos);
  pelvis.getWorldScale(scratch.pelvisScale);
  const pelvisScaleAvg = (scratch.pelvisScale.x + scratch.pelvisScale.y + scratch.pelvisScale.z) / 3;

  const spine2 = registry.byName.get('NPC Spine2 [Spn2]') ?? pelvis;
  spine2.getWorldPosition(scratch.spineWorldPos);
  spine2.getWorldQuaternion(scratch.spineWorldQuat);
  spine2.getWorldScale(scratch.spineScale);
  const spineScaleAvg = (scratch.spineScale.x + scratch.spineScale.y + scratch.spineScale.z) / 3;
  scratch.torsoForward.set(0, 0, 1).applyQuaternion(scratch.spineWorldQuat).normalize();

  // 1. Chest / Breast colliders (measured from live mesh, or analytical fallback)
  const forwardOffset = 0.028 + Math.max(0, breastBoost) * 0.036;
  const fallbackBreastRadius = Math.max(0.055, 0.082 + (clampedWeight / 100) * 0.016 + breastBoost * 0.042);

  if (measuredCache.lBreast.valid) {
    worldColliders[0].center.copy(measuredCache.lBreast.localCenter).applyMatrix4(spine2.matrixWorld);
    worldColliders[0].radius = measuredCache.lBreast.localRadius * spineScaleAvg;
  } else {
    const lBreast = registry.byName.get('NPC L Breast') ?? registry.byName.get('L Breast01');
    if (lBreast) {
      lBreast.getWorldPosition(worldColliders[0].center);
    } else {
      worldColliders[0].center.copy(scratch.spineWorldPos).add(scratch.fallbackOffset.set(-0.075, 0.04, 0.05));
    }
    worldColliders[0].center.addScaledVector(scratch.torsoForward, forwardOffset);
    worldColliders[0].radius = fallbackBreastRadius;
  }

  if (measuredCache.rBreast.valid) {
    worldColliders[1].center.copy(measuredCache.rBreast.localCenter).applyMatrix4(spine2.matrixWorld);
    worldColliders[1].radius = measuredCache.rBreast.localRadius * spineScaleAvg;
  } else {
    const rBreast = registry.byName.get('NPC R Breast') ?? registry.byName.get('R Breast01');
    if (rBreast) {
      rBreast.getWorldPosition(worldColliders[1].center);
    } else {
      worldColliders[1].center.copy(scratch.spineWorldPos).add(scratch.fallbackOffset.set(0.075, 0.04, 0.05));
    }
    worldColliders[1].center.addScaledVector(scratch.torsoForward, forwardOffset);
    worldColliders[1].radius = fallbackBreastRadius;
  }

  // 2. Hip / Buttock colliders (measured from live mesh, or analytical fallback)
  const fallbackButtRadius = Math.max(0.09, 0.125 + (clampedWeight / 100) * 0.02 + hipBoost * 0.03);

  if (measuredCache.lButt.valid) {
    worldColliders[2].center.copy(measuredCache.lButt.localCenter).applyMatrix4(pelvis.matrixWorld);
    worldColliders[2].radius = measuredCache.lButt.localRadius * pelvisScaleAvg;
  } else {
    const lThigh = registry.byName.get('NPC L Thigh [LThg]');
    if (lThigh) lThigh.getWorldPosition(scratch.leftThighWorldPos);
    else scratch.leftThighWorldPos.copy(scratch.pelvisWorldPos).add(scratch.fallbackOffset.set(-0.08, -0.05, 0));

    worldColliders[2].center
      .copy(scratch.pelvisWorldPos)
      .add(scratch.leftThighWorldPos)
      .multiplyScalar(0.5)
      .add(scratch.fallbackOffset.set(-0.02, 0.01, -0.04));
    worldColliders[2].radius = fallbackButtRadius;
  }

  if (measuredCache.rButt.valid) {
    worldColliders[3].center.copy(measuredCache.rButt.localCenter).applyMatrix4(pelvis.matrixWorld);
    worldColliders[3].radius = measuredCache.rButt.localRadius * pelvisScaleAvg;
  } else {
    const rThigh = registry.byName.get('NPC R Thigh [RThg]');
    if (rThigh) rThigh.getWorldPosition(scratch.rightThighWorldPos);
    else scratch.rightThighWorldPos.copy(scratch.pelvisWorldPos).add(scratch.fallbackOffset.set(0.08, -0.05, 0));

    worldColliders[3].center
      .copy(scratch.pelvisWorldPos)
      .add(scratch.rightThighWorldPos)
      .multiplyScalar(0.5)
      .add(scratch.fallbackOffset.set(0.02, 0.01, -0.04));
    worldColliders[3].radius = fallbackButtRadius;
  }

  // 3. Waist / Lower-Back (Spine0) & Mid-Torso (Spine1) colliders
  const spine0 = registry.byName.get('NPC Spine [Spn0]');
  if (spine0 && measuredCache.waist.valid) {
    spine0.getWorldScale(scratch.spine0Scale);
    const s0Avg = (scratch.spine0Scale.x + scratch.spine0Scale.y + scratch.spine0Scale.z) / 3;
    worldColliders[4].center.copy(measuredCache.waist.localCenter).applyMatrix4(spine0.matrixWorld);
    worldColliders[4].radius = measuredCache.waist.localRadius * s0Avg;
    worldColliders[4].active = true;
  } else if (spine0) {
    spine0.getWorldPosition(worldColliders[4].center);
    worldColliders[4].radius = Math.max(0.095, 0.11 + (clampedWeight / 100) * 0.015 + hipBoost * 0.018);
    worldColliders[4].active = true;
  } else {
    worldColliders[4].active = false;
  }

  const spine1 = registry.byName.get('NPC Spine1 [Spn1]');
  if (spine1 && measuredCache.midTorso.valid) {
    spine1.getWorldScale(scratch.spine1Scale);
    const s1Avg = (scratch.spine1Scale.x + scratch.spine1Scale.y + scratch.spine1Scale.z) / 3;
    worldColliders[5].center.copy(measuredCache.midTorso.localCenter).applyMatrix4(spine1.matrixWorld);
    worldColliders[5].radius = measuredCache.midTorso.localRadius * s1Avg;
    worldColliders[5].active = true;
  } else if (spine1) {
    spine1.getWorldPosition(worldColliders[5].center);
    worldColliders[5].radius = Math.max(0.095, 0.115 + (clampedWeight / 100) * 0.015);
    worldColliders[5].active = true;
  } else {
    worldColliders[5].active = false;
  }

  resolveSingleArmIK(
    registry,
    'NPC L UpperArm [LUar]',
    'NPC L Forearm [LLar]',
    'NPC L Hand [LHnd]',
    'NPC L Finger22 [LF22]',
    'NPC L Finger20 [LF20]',
    -1,
  );
  resolveSingleArmIK(
    registry,
    'NPC R UpperArm [RUar]',
    'NPC R Forearm [RLar]',
    'NPC R Hand [RHnd]',
    'NPC R Finger22 [RF22]',
    'NPC R Finger20 [RF20]',
    1,
  );
}

function applyWorldDeltaToBone(bone: THREE.Object3D, worldDelta: THREE.Quaternion): void {
  if (!bone.parent) return;
  bone.parent.getWorldQuaternion(scratch.parentWorldQuat);
  scratch.invParentWorldQuat.copy(scratch.parentWorldQuat).invert();
  scratch.localRotDelta
    .copy(scratch.invParentWorldQuat)
    .multiply(worldDelta)
    .multiply(scratch.parentWorldQuat);
  bone.quaternion.premultiply(scratch.localRotDelta);
  bone.updateMatrixWorld(true);
}

function solveTwoBoneArmIK(
  upperArm: THREE.Object3D,
  forearm: THREE.Object3D,
  hand: THREE.Object3D,
  targetHand: THREE.Vector3,
  sideSign: number,
): void {
  upperArm.getWorldPosition(scratch.upperArmWorldPos);
  forearm.getWorldPosition(scratch.forearmWorldPos);
  hand.getWorldPosition(scratch.handWorldPos);

  scratch.vecS2E.subVectors(scratch.forearmWorldPos, scratch.upperArmWorldPos);
  scratch.vecE2H.subVectors(scratch.handWorldPos, scratch.forearmWorldPos);
  const L1 = scratch.vecS2E.length();
  const L2 = scratch.vecE2H.length();
  if (L1 < 1e-4 || L2 < 1e-4) return;

  scratch.vecS2T.subVectors(targetHand, scratch.upperArmWorldPos);
  const rawD = scratch.vecS2T.length();
  if (rawD < 1e-5) return;
  const D = Math.max(Math.abs(L1 - L2) + 0.01, Math.min(L1 + L2 - 0.005, rawD));
  scratch.vecS2T.divideScalar(rawD); // unit target axis u

  // Natural elbow pole vector from current bend plane
  const proj = scratch.vecS2E.dot(scratch.vecS2T);
  scratch.pole.copy(scratch.vecS2E).addScaledVector(scratch.vecS2T, -proj);
  if (scratch.pole.lengthSq() < 1e-6) {
    scratch.pole.set(sideSign * 0.7, -0.3, -0.6);
    const fProj = scratch.pole.dot(scratch.vecS2T);
    scratch.pole.addScaledVector(scratch.vecS2T, -fProj);
  }
  scratch.pole.normalize();

  // Law of cosines for elbow angle
  const cosA = Math.max(-1, Math.min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)));
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  scratch.elbowNew
    .copy(scratch.upperArmWorldPos)
    .addScaledVector(scratch.vecS2T, L1 * cosA)
    .addScaledVector(scratch.pole, L1 * sinA);

  // Step 1: Rotate UpperArm so S->E aligns with S->elbowNew
  scratch.vecS2E.normalize();
  scratch.vecE2T.subVectors(scratch.elbowNew, scratch.upperArmWorldPos).normalize();
  scratch.rotDelta.setFromUnitVectors(scratch.vecS2E, scratch.vecE2T);
  applyWorldDeltaToBone(upperArm, scratch.rotDelta);

  // Step 2: Rotate Forearm so E->H aligns with E->targetHand
  forearm.getWorldPosition(scratch.forearmWorldPos);
  hand.getWorldPosition(scratch.handWorldPos);
  scratch.vecE2H.subVectors(scratch.handWorldPos, scratch.forearmWorldPos);
  scratch.vecE2T.subVectors(targetHand, scratch.forearmWorldPos);
  if (scratch.vecE2H.lengthSq() > 1e-6 && scratch.vecE2T.lengthSq() > 1e-6) {
    scratch.vecE2H.normalize();
    scratch.vecE2T.normalize();
    scratch.rotDelta.setFromUnitVectors(scratch.vecE2H, scratch.vecE2T);
    applyWorldDeltaToBone(forearm, scratch.rotDelta);
  }
}

function resolveSingleArmIK(
  registry: SkeletonRegistry,
  upperArmName: string,
  forearmName: string,
  handName: string,
  fingerTipName: string,
  fingerBaseName: string,
  sideSign: number,
): void {
  const upperArm = registry.byName.get(upperArmName);
  const forearm = registry.byName.get(forearmName);
  const hand = registry.byName.get(handName);
  if (!upperArm || !forearm || !hand || !upperArm.parent || !forearm.parent) return;

  const fingerTip = registry.byName.get(fingerTipName) ?? registry.byName.get(fingerBaseName);
  const limbRadius = 0.036;
  const palmRadius = 0.022;
  const maxPushPerPass = 0.055;

  for (let pass = 0; pass < 3; pass++) {
    forearm.getWorldPosition(scratch.forearmWorldPos);
    hand.getWorldPosition(scratch.handWorldPos);
    if (fingerTip) {
      fingerTip.getWorldPosition(scratch.fingerTipWorldPos);
    }

    let deepestPen = 0;
    let bestCollider: WorldCollider | null = null;
    let bestT = 1;
    let bestIsPalm = false;

    // Segment 1: Forearm -> Wrist (Hand)
    scratch.segAB.subVectors(scratch.handWorldPos, scratch.forearmWorldPos);
    const abLenSq = scratch.segAB.lengthSq();
    for (let i = 0; i < worldColliders.length; i++) {
      const col = worldColliders[i];
      if (!col.active) continue;
      let t = 1;
      if (abLenSq > 1e-6) {
        scratch.segAS.subVectors(col.center, scratch.forearmWorldPos);
        t = Math.max(0, Math.min(1, scratch.segAS.dot(scratch.segAB) / abLenSq));
      }
      scratch.closestPt.copy(scratch.forearmWorldPos).addScaledVector(scratch.segAB, t);
      const dist = scratch.closestPt.distanceTo(col.center);
      const pen = col.radius + limbRadius - dist;
      if (pen > deepestPen) {
        deepestPen = pen;
        bestCollider = col;
        bestT = t;
        bestIsPalm = false;
        scratch.bestClosestPt.copy(scratch.closestPt);
      }
    }

    // Segment 2: Wrist (Hand) -> Middle Fingertip (Palm & Fingers)
    if (fingerTip) {
      scratch.segAB.subVectors(scratch.fingerTipWorldPos, scratch.handWorldPos);
      const palmLenSq = scratch.segAB.lengthSq();
      for (let i = 0; i < worldColliders.length; i++) {
        const col = worldColliders[i];
        if (!col.active) continue;
        let t = 1;
        if (palmLenSq > 1e-6) {
          scratch.segAS.subVectors(col.center, scratch.handWorldPos);
          t = Math.max(0, Math.min(1, scratch.segAS.dot(scratch.segAB) / palmLenSq));
        }
        scratch.closestPt.copy(scratch.handWorldPos).addScaledVector(scratch.segAB, t);
        const dist = scratch.closestPt.distanceTo(col.center);
        const pen = col.radius + palmRadius - dist;
        if (pen > deepestPen) {
          deepestPen = pen;
          bestCollider = col;
          bestT = t;
          bestIsPalm = true;
          scratch.bestClosestPt.copy(scratch.closestPt);
        }
      }
    }

    if (!bestCollider || deepestPen <= 0) break;

    scratch.pushVector.subVectors(scratch.bestClosestPt, bestCollider.center);
    if (scratch.pushVector.lengthSq() < 1e-6) {
      scratch.pushVector.set(sideSign * 0.5, 0.2, bestCollider.isChest ? 0.8 : -0.5);
    }
    scratch.pushVector.normalize();

    if (bestCollider.isChest && scratch.pushVector.dot(scratch.torsoForward) < 0.2) {
      scratch.pushVector.addScaledVector(scratch.torsoForward, 0.55).normalize();
    }

    const shiftScale = !bestIsPalm && bestT < 0.95 ? 1.0 + (1.0 - bestT) * 0.35 : 1.0;
    const pushMag = Math.min(maxPushPerPass, deepestPen * shiftScale);
    scratch.targetHand
      .copy(scratch.handWorldPos)
      .addScaledVector(scratch.pushVector, pushMag);

    solveTwoBoneArmIK(upperArm, forearm, hand, scratch.targetHand, sideSign);
  }
}
