/**
 * lib/animations/authoredAnimation.ts
 *
 * Bakes `AUTHORED_CLIPS` into `THREE.AnimationClip`s targeting the live XP32
 * `SkeletonRegistry`.
 *
 * Each motion is a rotation about an axis given in the character's frame. The
 * axis is carried into the bone's local frame by that bone's rest **world**
 * quaternion, then post-multiplied onto the rest local — the identical
 * derivation `applyBodyPose` uses, which is why a clip authored here reads the
 * same as the matching `BODY_POSES` entry.
 *
 * Tracks target `bone.uuid`: `PropertyBinding.parseTrackName` reads `[`/`]` in
 * XP32 names (`NPC Spine2 [Spn2]`) as array syntax, so a name-based track is
 * unresolvable.
 */
import * as THREE from 'three';
import type { SkeletonRegistry } from '@/lib/character/skeleton';
import { AUTHORED_CLIPS, type AuthoredClipDef } from '@/lib/character/authoredClips';

export type AuthoredAnimationId = 'idle-clip' | 'selfie';

export const AUTHORED_ANIMATION_IDS: readonly AuthoredAnimationId[] = ['idle-clip', 'selfie'];

/**
 * Whether a background driver (room-life AI, tour exit, station close) may
 * replace the current animation. The two ambient loops are auto-owned;
 * `selfie` and `rest` are an explicit choice in the POSES panel and are never
 * stomped by the clock.
 */
export function isAutoAnimation(id: string): boolean {
  return id === 'idle' || id === 'idle-clip';
}

const FPS = 30;

interface CacheEntry {
  /** Bone count the clip was baked against; uuids of existing bones are stable. */
  bones: number;
  clip: THREE.AnimationClip;
}

/* Per-registry so two characters in one page never share a bake. */
const cache = new WeakMap<SkeletonRegistry, Map<AuthoredAnimationId, CacheEntry>>();

/**
 * Deterministic, non-allocating-per-frame keyframes for one authored clip.
 *
 * Frame 0 holds the constant pose only (every `sin` starts at zero), so the
 * clip is also a valid additive delta base for the export path.
 */
export function buildAuthoredClip(
  id: AuthoredAnimationId,
  registry: SkeletonRegistry,
): THREE.AnimationClip | null {
  const boneCount = registry.byName.size;
  let byRegistry = cache.get(registry);
  if (!byRegistry) {
    byRegistry = new Map();
    cache.set(registry, byRegistry);
  }
  const hit = byRegistry.get(id);
  if (hit && hit.bones === boneCount) return hit.clip;

  const def: AuthoredClipDef = AUTHORED_CLIPS[id];
  const count = Math.max(2, Math.round(def.seconds * FPS) + 1);
  const times = new Float32Array(count);
  for (let i = 0; i < count; i++) times[i] = (i / (count - 1)) * def.seconds;

  /* Group motions per bone: one track per bone, not one per motion. */
  const byBone = new Map<string, { bone: THREE.Bone; motions: AuthoredClipDef['motions'] }>();
  for (const motion of def.motions) {
    const bone = registry.byName.get(motion.bone);
    if (!bone) continue;
    const rest = registry.restPose(motion.bone);
    if (!rest) continue;
    const entry = byBone.get(motion.bone);
    if (entry) entry.motions.push(motion);
    else byBone.set(motion.bone, { bone, motions: [motion] });
  }

  const axisLocal = new THREE.Vector3();
  const inverseWorld = new THREE.Quaternion();
  const delta = new THREE.Quaternion();
  const composed = new THREE.Quaternion();
  const tracks: THREE.KeyframeTrack[] = [];

  /* Rest world rotations, composed from the local rest quaternions.
     `registry.restWorld()` cannot be used: it carries the NIF frame's
     det = -1 mirror, and `Matrix4.extractRotation` of a mirrored basis is not
     a rotation. `applyBodyPose` reads the live bone's world quaternion, which
     is this same quaternion-only product. */
  const restWorldQ = new Map<string, THREE.Quaternion>();
  const worldQOf = (name: string): THREE.Quaternion => {
    const cached = restWorldQ.get(name);
    if (cached) return cached;
    const bone = registry.byName.get(name);
    const rest = registry.restPose(name);
    const parentQ =
      bone && bone.parent instanceof THREE.Bone && registry.restPose(bone.parent.name)
        ? worldQOf(bone.parent.name)
        : new THREE.Quaternion();
    const q = parentQ.clone().multiply(rest ? rest.quaternion : new THREE.Quaternion()).normalize();
    restWorldQ.set(name, q);
    return q;
  };

  for (const [name, { bone, motions }] of byBone) {
    const restLocal = registry.restPose(name)!.quaternion;
    inverseWorld.copy(worldQOf(name)).invert();

    const values = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const t = times[i];
      composed.copy(restLocal);
      for (const motion of motions) {
        let degrees = motion.degrees;
        if (motion.period) {
          const phase = (2 * Math.PI * t) / motion.period + (motion.phase ?? 0);
          degrees = motion.degrees * Math.sin(phase);
          /* A pure sine would offset the constant term it sits next to; the
             authored `degrees` is the peak, not a bias. */
        }
        axisLocal
          .set(motion.axis[0], motion.axis[1], motion.axis[2])
          .normalize()
          .applyQuaternion(inverseWorld);
        delta.setFromAxisAngle(axisLocal, THREE.MathUtils.degToRad(degrees));
        composed.multiply(delta);
      }
      const o = i * 4;
      values[o] = composed.x;
      values[o + 1] = composed.y;
      values[o + 2] = composed.z;
      values[o + 3] = composed.w;
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bone.uuid}.quaternion`, times, values));
  }

  if (tracks.length === 0) return null;

  const clip = new THREE.AnimationClip(`authored_${id}`, def.seconds, tracks);
  byRegistry.set(id, { bones: boneCount, clip });
  return clip;
}

/** Drop this registry's cached clips so a rebuild never serves stale uuids. */
export function invalidateAuthoredCache(registry: SkeletonRegistry): void {
  cache.delete(registry);
}
