import * as THREE from 'three';
import type { SkeletonRegistry } from './skeleton';
import type { SoftGroup } from './softBodyDiscovery';
import { discoverSoftBones } from './softBodyDiscovery';
import { ampFor, springFor, MAX_ANGLE } from './wigglePresets';

/**
 * Drive `wiggle`'s WiggleBone without mutating the XP32 skeleton.
 *
 * WiggleBone re-parents its target under a recursive clone and zeroes the
 * target's local position every step - both destroy an XP32 rig. So the
 * WiggleBone is created on a throwaway *proxy* Object3D; the real bone only
 * ever receives a rotation. Its position, parent and scale are never written.
 *
 * Chain per bone: `pivot` (never in the scene graph, holds the parent bone's
 * animated world transform) -> wiggle's own wrapper (zeroed, see createDriver)
 * -> `proxy` (sits at the rest offset). The proxy's chain origin is therefore
 * the anatomical joint, which is what makes the swing read as a rotation about
 * the joint instead of a translation.
 */

const GROUP_RADIUS: Record<SoftGroup, number> = { chest: 0.065, glutes: 0.075, belly: 0.045 };

/** Analytical arm capsules + head sphere. Hands/arms push the chest and glutes;
 *  the belly is exempt because idle breathing chatter against a forearm never resolves. */
const CAPSULE_COLLIDERS: readonly { a: string; b: string; radius: number }[] = [
  { a: 'NPC L Forearm [LLar]', b: 'NPC L Hand [LHnd]', radius: 0.044 },
  { a: 'NPC R Forearm [RLar]', b: 'NPC R Hand [RHnd]', radius: 0.044 },
  { a: 'NPC L UpperArm [LUar]', b: 'NPC L Forearm [LLar]', radius: 0.046 },
  { a: 'NPC R UpperArm [RUar]', b: 'NPC R Forearm [RLar]', radius: 0.046 },
];

const HEAD_COLLIDER = { name: 'NPC Head [Head]', radius: 0.075, offset: new THREE.Vector3(0, -0.04, 0.03) };

export type SoftSide = 'L' | 'R' | 'C';

export interface DrivenBone {
  name: string;
  group: SoftGroup;
  side: SoftSide;
  bone: THREE.Bone;
  pivot: THREE.Object3D;
  /** Simulated world-space tip position (2nd-order spring). */
  simPos: THREE.Vector3;
  /** Simulated world-space velocity in m/s. */
  simVel: THREE.Vector3;
  restLocal: THREE.Vector3;
  /** `normalize(restLocal)` - the direction the delta rotation starts from. */
  restDir: THREE.Vector3;
  mass: number;
  radius: number;
  amp: number;
  /** Orientation authored by the mixer (or rest). What physics composes onto. */
  baseQuat: THREE.Quaternion;
  /** What physics wrote last step, so a mixer write is detectable. */
  writtenQuat: THREE.Quaternion;
}

const _goal = new THREE.Vector3();
const _lag = new THREE.Vector3();
const _col = new THREE.Vector3();
const _colB = new THREE.Vector3();
const _seg = new THREE.Vector3();
const _n = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _acc = new THREE.Vector3();
const _delta = new THREE.Quaternion();
const _slerp = new THREE.Quaternion();

function sideForBone(name: string): SoftSide {
  if (/^L\s|\bL\s*Breast|\bL\s*Butt/i.test(name)) return 'L';
  if (/^R\s|\bR\s*Breast|\bR\s*Butt/i.test(name)) return 'R';
  return 'C';
}

export function createDriver(registry: SkeletonRegistry, u: number): DrivenBone[] {
  const out: DrivenBone[] = [];
  for (const s of discoverSoftBones(registry)) {
    const parent = s.bone.parent;
    if (!parent) continue;

    const pivot = new THREE.Object3D();
    pivot.name = `wiggle:pivot:${s.name}`;

    parent.updateWorldMatrix(true, false);
    parent.matrixWorld.decompose(pivot.position, pivot.quaternion, pivot.scale);
    pivot.updateMatrixWorld(true);

    const simPos = s.restLocal.clone().applyMatrix4(pivot.matrixWorld);
    const restDir = s.restLocal.clone().normalize();
    if (restDir.lengthSq() < 0.5) restDir.set(0, 1, 0);
    const base = (registry.restPose(s.name)?.quaternion ?? s.bone.quaternion).clone();

    out.push({
      name: s.name,
      group: s.group,
      side: sideForBone(s.name),
      bone: s.bone,
      pivot,
      simPos,
      simVel: new THREE.Vector3(),
      restLocal: s.restLocal,
      restDir,
      mass: s.mass,
      radius: GROUP_RADIUS[s.group],
      amp: ampFor(s.group, u),
      baseQuat: base,
      writtenQuat: base.clone(),
    });
  }
  return out.sort((a, b) => depthOf(a.bone) - depthOf(b.bone));
}

function depthOf(bone: THREE.Bone): number {
  let depth = 0;
  for (let n = bone.parent; n; n = n.parent) depth++;
  return depth;
}

export interface TargetedImpulse {
  group: SoftGroup;
  side: SoftSide;
  vector: THREE.Vector3;
  sympathetic?: number;
}

export interface StepOptions {
  /** `bounciness` 0..1 - lerps stiffness, damping, and travel budget. */
  u: number;
  collisions: boolean;
  /** World-space velocity kick (m/s) added to all driven bones; `null` when idle. */
  impulse: THREE.Vector3 | null;
  /** Targeted velocity kick (e.g. from clicking a specific breast/glute). */
  targetedImpulse?: TargetedImpulse | null;
  /** Optional BodySlide chest radius boost (metres). */
  chestRadiusBoost?: number;
  registry: SkeletonRegistry;
}

export function stepDriver(list: readonly DrivenBone[], dt: number, opts: StepOptions): void {
  const h = dt * 0.5;
  for (const d of list) {
    const parent = d.bone.parent;
    if (!parent) continue;

    /* 1. Pivot follows the animated parent bone. */
    parent.updateWorldMatrix(true, false);
    parent.matrixWorld.decompose(d.pivot.position, d.pivot.quaternion, d.pivot.scale);
    d.pivot.updateMatrixWorld(true);

    /* 2. Where the bone would be with no physics. */
    _goal.copy(d.restLocal).applyMatrix4(d.pivot.matrixWorld);

    /* 3. Apply velocity impulses before integrating. */
    if (opts.impulse) d.simVel.add(opts.impulse);
    if (opts.targetedImpulse && opts.targetedImpulse.group === d.group) {
      const t = opts.targetedImpulse;
      if (t.side === 'C' || t.side === d.side) {
        d.simVel.add(t.vector);
      } else {
        const sym = t.sympathetic ?? 0.25;
        d.simVel.x -= t.vector.x * sym;
        d.simVel.y += t.vector.y * sym;
        d.simVel.z += t.vector.z * sym;
      }
    }

    /* 4. 2nd-order underdamped harmonic spring (2 substeps for stability). */
    const { stiffness, damping } = springFor(d.group, opts.u, d.mass);
    d.amp = ampFor(d.group, opts.u);
    const p = d.simPos;
    const v = d.simVel;
    for (let s = 0; s < 2; s++) {
      _acc
        .copy(p)
        .sub(_goal)
        .multiplyScalar(-stiffness)
        .addScaledVector(v, -damping);
      v.addScaledVector(_acc, h);
      p.addScaledVector(v, h);
    }

    /* 5. Collide, then clamp - damp outward velocity if clamped. */
    if (opts.collisions && d.group !== 'belly') {
      const effectiveRadius =
        d.group === 'chest' ? Math.max(0.045, d.radius + (opts.chestRadiusBoost ?? 0)) : d.radius;

      for (const cap of CAPSULE_COLLIDERS) {
        const ba = opts.registry.byName.get(cap.a);
        const bb = opts.registry.byName.get(cap.b);
        if (!ba || !bb) continue;
        ba.getWorldPosition(_col);
        bb.getWorldPosition(_colB);
        _seg.subVectors(_colB, _col);
        const segLenSq = _seg.lengthSq();
        const t = segLenSq > 1e-6 ? Math.max(0, Math.min(1, _n.subVectors(p, _col).dot(_seg) / segLenSq)) : 0;
        _col.addScaledVector(_seg, t);
        _n.copy(p).sub(_col);
        const cd = _n.length();
        const min = cap.radius + effectiveRadius;
        if (cd > 1e-4 && cd < min) {
          _n.divideScalar(cd);
          p.copy(_col).addScaledVector(_n, min);
          const inward = v.dot(_n);
          if (inward < 0) v.addScaledVector(_n, -inward);
        }
      }

      const headBone = opts.registry.byName.get(HEAD_COLLIDER.name);
      if (headBone) {
        headBone.getWorldPosition(_col);
        _col.add(HEAD_COLLIDER.offset);
        _n.copy(p).sub(_col);
        const cd = _n.length();
        const min = HEAD_COLLIDER.radius + effectiveRadius;
        if (cd > 1e-4 && cd < min) {
          _n.divideScalar(cd);
          p.copy(_col).addScaledVector(_n, min);
          const inward = v.dot(_n);
          if (inward < 0) v.addScaledVector(_n, -inward);
        }
      }
    }

    _lag.copy(p).sub(_goal);
    const dist = _lag.length();
    if (dist > d.amp && dist > 1e-6) {
      _n.copy(_lag).divideScalar(dist);
      p.copy(_goal).addScaledVector(_n, d.amp);
      const outward = v.dot(_n);
      if (outward > 0) v.addScaledVector(_n, -outward * 1.2);
    }

    /* 5. Rotation only, back onto the real bone. Both directions live in pivot
       space, so this is the minimal rotation from rest to the lagged one. The
       base is whatever the mixer last wrote; a matching quaternion means the
       mixer did not touch this bone this frame and the previous base stands. */
    if (d.bone.quaternion.angleTo(d.writtenQuat) > 1e-4) d.baseQuat.copy(d.bone.quaternion);

    _dir.copy(p);
    d.pivot.worldToLocal(_dir);
    if (_dir.lengthSq() < 1e-9) _dir.copy(d.restDir);
    _dir.normalize();
    _delta.setFromUnitVectors(d.restDir, _dir);
    /* Metre budget alone is not enough: a short rest offset can spend it all on
       a swing far past anatomical range, which reads as a detached limb. The
       angular cap is the anatomical ceiling; slerp from identity enforces it. */
    const angle = 2 * Math.acos(Math.min(1, Math.abs(_delta.w)));
    if (angle > MAX_ANGLE[d.group]) {
      _slerp.identity().slerp(_delta, MAX_ANGLE[d.group] / angle);
      _delta.copy(_slerp);
    }
    d.bone.quaternion.copy(_delta).multiply(d.baseQuat);
    d.writtenQuat.copy(d.bone.quaternion);
    d.bone.updateMatrix();
  }
}

/** Put every driven bone back on its mixer-authored orientation. */
export function resetDriver(list: readonly DrivenBone[]): void {
  for (const d of list) {
    const parent = d.bone.parent;
    if (parent) {
      parent.updateWorldMatrix(true, false);
      parent.matrixWorld.decompose(d.pivot.position, d.pivot.quaternion, d.pivot.scale);
      d.pivot.updateMatrixWorld(true);
      d.simPos.copy(d.restLocal).applyMatrix4(d.pivot.matrixWorld);
    }
    d.simVel.set(0, 0, 0);
    d.bone.quaternion.copy(d.baseQuat);
    d.writtenQuat.copy(d.bone.quaternion);
    d.bone.updateMatrix();
  }
}

export function disposeDriver(list: DrivenBone[]): void {
  for (const d of list) {
    d.bone.quaternion.copy(d.baseQuat);
    d.bone.updateMatrix();
    d.pivot.removeFromParent();
  }
  list.length = 0;
}
