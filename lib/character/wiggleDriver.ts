import * as THREE from 'three';
import { WiggleBone } from 'wiggle';
import type { SkeletonRegistry } from './skeleton';
import type { SoftGroup } from './softBodyDiscovery';
import { discoverSoftBones } from './softBodyDiscovery';
import { ampFor, velocityFor, MAX_ANGLE } from './wigglePresets';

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

/** Analytical spheres. Hands and arms push the chest and glutes; the belly is
 *  exempt because idle breathing chatter against a forearm never resolves. */
const COLLIDERS: readonly { name: string; radius: number; offset: THREE.Vector3 }[] = [
  { name: 'NPC L Hand [LHnd]', radius: 0.048, offset: new THREE.Vector3() },
  { name: 'NPC R Hand [RHnd]', radius: 0.048, offset: new THREE.Vector3() },
  { name: 'NPC L Forearm [LLar]', radius: 0.042, offset: new THREE.Vector3(0, 0.05, 0) },
  { name: 'NPC R Forearm [RLar]', radius: 0.042, offset: new THREE.Vector3(0, 0.05, 0) },
  { name: 'NPC Head [Head]', radius: 0.075, offset: new THREE.Vector3(0, -0.04, 0.03) },
];

export interface DrivenBone {
  name: string;
  group: SoftGroup;
  bone: THREE.Bone;
  pivot: THREE.Object3D;
  wiggle: WiggleBone;
  restLocal: THREE.Vector3;
  /** `normalize(restLocal)` - the direction the delta rotation starts from. */
  restDir: THREE.Vector3;
  mass: number;
  radius: number;
  amp: number;
  velocity: number;
  /** Orientation authored by the mixer (or rest). What physics composes onto. */
  baseQuat: THREE.Quaternion;
  /** What physics wrote last step, so a mixer write is detectable. */
  writtenQuat: THREE.Quaternion;
}

const _goal = new THREE.Vector3();
const _lag = new THREE.Vector3();
const _col = new THREE.Vector3();
const _n = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _delta = new THREE.Quaternion();
const _slerp = new THREE.Quaternion();

export function createDriver(registry: SkeletonRegistry, u: number): DrivenBone[] {
  const out: DrivenBone[] = [];
  for (const s of discoverSoftBones(registry)) {
    const parent = s.bone.parent;
    if (!parent) continue;

    const pivot = new THREE.Object3D();
    pivot.name = `wiggle:pivot:${s.name}`;
    const proxy = new THREE.Object3D();
    proxy.name = `wiggle:proxy:${s.name}`;
    proxy.position.copy(s.restLocal);
    pivot.add(proxy);

    /* The proxy's world transform is read during construction, so the pivot has
       to already sit on the parent bone. */
    parent.updateWorldMatrix(true, false);
    parent.matrixWorld.decompose(pivot.position, pivot.quaternion, pivot.scale);
    pivot.updateMatrixWorld(true);

    const velocity = velocityFor(s.group, u, s.mass);
    const wiggle = new WiggleBone(proxy, { velocity });
    /* WiggleBone clones the target, so the rest offset ends up on the wrapper
       AND the proxy - its goal would land a rest-length too far out. Zero the
       wrapper to cancel the duplicate. ponytail: poking a transform the library
       owns; drop if wiggle ever stops cloning. */
    proxy.parent?.position.set(0, 0, 0);
    proxy.parent?.updateMatrix();

    const restDir = s.restLocal.clone().normalize();
    if (restDir.lengthSq() < 0.5) restDir.set(0, 1, 0);
    /* Seed the base from rest, not from the bone's current quaternion: a rebuild
       can fire mid-animation (a part streams in) and would otherwise adopt the
       previous frame's physics pose as this bone's rest. */
    const base = (registry.restPose(s.name)?.quaternion ?? s.bone.quaternion).clone();

    out.push({
      name: s.name,
      group: s.group,
      bone: s.bone,
      pivot,
      wiggle,
      restLocal: s.restLocal,
      restDir,
      mass: s.mass,
      radius: GROUP_RADIUS[s.group],
      amp: ampFor(s.group, u),
      velocity,
      baseQuat: base,
      writtenQuat: base.clone(),
    });
  }
  /* Parents first: a child's pivot reads its parent's world matrix, which the
     parent's own write has just moved. `L Breast01 -> 02 -> 03` is a real chain,
     so without this a child would swing off the previous frame's parent. */
  return out.sort((a, b) => depthOf(a.bone) - depthOf(b.bone));
}

function depthOf(bone: THREE.Bone): number {
  let depth = 0;
  for (let n = bone.parent; n; n = n.parent) depth++;
  return depth;
}

export interface StepOptions {
  /** `bounciness` 0..1 - lerps velocity and travel budget. */
  u: number;
  collisions: boolean;
  /** World-space nudge added to the spring state; `null` when idle. */
  impulse: THREE.Vector3 | null;
  registry: SkeletonRegistry;
}

export function stepDriver(list: readonly DrivenBone[], dt: number, opts: StepOptions): void {
  for (const d of list) {
    const parent = d.bone.parent;
    if (!parent) continue;

    /* 1. Pivot follows the animated parent bone. */
    parent.updateWorldMatrix(true, false);
    parent.matrixWorld.decompose(d.pivot.position, d.pivot.quaternion, d.pivot.scale);
    d.pivot.updateMatrixWorld(true);

    /* 2. Where the bone would be with no physics. */
    _goal.copy(d.restLocal).applyMatrix4(d.pivot.matrixWorld);

    /* 3. Spring. `velocity` is read every step, so the slider is live and the
       spring keeps its state across a retune. */
    d.velocity = velocityFor(d.group, opts.u, d.mass);
    d.amp = ampFor(d.group, opts.u);
    d.wiggle.options.velocity = d.velocity;
    d.wiggle.update(dt);

    /* 4. Impulse, collide, then clamp - in that order, so an impulse can never
       park the bone outside its budget and a hand can never end the frame
       inside it. `oldBoneWorldPosition` is the live spring state; writing to it
       is how both stick. */
    const p = d.wiggle.oldBoneWorldPosition;
    if (opts.impulse) p.add(opts.impulse);

    if (opts.collisions && d.group !== 'belly') {
      for (const c of COLLIDERS) {
        const cb = opts.registry.byName.get(c.name);
        if (!cb) continue;
        cb.getWorldPosition(_col);
        _col.add(c.offset);
        _n.copy(p).sub(_col);
        const cd = _n.length();
        const min = c.radius + d.radius;
        if (cd > 1e-4 && cd < min) p.addScaledVector(_n, (min - cd) / cd);
      }
    }

    _lag.copy(p).sub(_goal);
    const dist = _lag.length();
    if (dist > d.amp) p.copy(_goal).addScaledVector(_lag, d.amp / dist);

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
    d.wiggle.reset();
    d.bone.quaternion.copy(d.baseQuat);
    d.writtenQuat.copy(d.bone.quaternion);
    d.bone.updateMatrix();
  }
}

export function disposeDriver(list: DrivenBone[]): void {
  for (const d of list) {
    d.wiggle.dispose();
    d.bone.quaternion.copy(d.baseQuat);
    d.bone.updateMatrix();
    d.pivot.removeFromParent();
  }
  list.length = 0;
}
