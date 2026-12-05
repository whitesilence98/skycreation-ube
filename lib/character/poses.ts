import * as THREE from 'three';
import type { SkeletonRegistry } from '@/lib/character/skeleton';

/**
 * The preset pose library.
 *
 * Poses are authored in the character's own frame — the one the viewport shows,
 * where +y is up, +x is the character's left and +z is forward — because that
 * is the only frame a person can reason about. Each entry names a bone, an
 * axis and an angle; the applier converts that axis into the bone's local
 * frame, which is where Three.js actually wants the delta.
 *
 * A pose is always applied **over the rest pose**, never accumulated: applying
 * "arms down" then "rest" must give the bind pose back, not a rotation of the
 * first.
 */
export interface PoseRotation {
  /** Bone node name as the pack authored it, e.g. `NPC L UpperArm [LUar]`. */
  bone: string;
  /** Axis in the rendered character frame. */
  axis: [number, number, number];
  degrees: number;
}

export interface BodyPose {
  id: string;
  label: string;
  /** One-line description for the tile's tooltip. */
  note: string;
  rotations: PoseRotation[];
}

/**
 * The only built-in pose is the bind pose itself.
 *
 * The 11 procedural presets that used to live here (fighting stance, wave,
 * victory …) duplicated poses the external Havok archive already ships as real
 * keyframe tracks, and nothing outside the POSES grid ever selected them. The
 * archive is now the only pose browser; `rest` survives because it is the reset
 * target — `HeadModel` falls back to `BODY_POSES[0]` when a saved id no longer
 * resolves, which must land on the bind pose rather than a stale stance.
 */
export const BODY_POSES: BodyPose[] = [
  {
    id: 'rest',
    label: 'Idle Standing',
    note: 'The pack skeleton exactly as authored — a relaxed A-pose.',
    rotations: [],
  },
];

export const DEFAULT_POSE_ID = 'rest';

export interface BoneTransformTrack {
  q?: [number, number, number, number];
  t?: [number, number, number];
}

export interface PoseTrack {
  id: string;
  name: string;
  pack: string;
  category?: string;
  event?: string;
  boneCount?: number;
  bones: Record<string, BoneTransformTrack>;
}

export interface PoseManifestItem {
  id: string;
  name: string;
  pack: string;
  category?: string;
  file?: string;
  note?: string;
  boneCount?: number;
}

export interface PosePackMeta {
  id: string;
  name: string;
  categories: string[];
  count: number;
}

export interface PoseManifest {
  version: number;
  defaultPoseId: string;
  packs: PosePackMeta[];
  poses: Record<string, PoseManifestItem>;
}

const POSE_TRACK_CACHE = new Map<string, PoseTrack>();
let manifestCache: PoseManifest | null = null;

export async function loadPoseManifest(): Promise<PoseManifest | null> {
  if (manifestCache) return manifestCache;
  try {
    const res = await fetch('/assets/preset-pack/poses/manifest.json');
    if (!res.ok) return null;
    manifestCache = (await res.json()) as PoseManifest;
    return manifestCache;
  } catch (err) {
    console.error('Failed to load pose manifest:', err);
    return null;
  }
}

export async function fetchPoseTrack(id: string, file?: string): Promise<PoseTrack | null> {
  if (POSE_TRACK_CACHE.has(id)) {
    return POSE_TRACK_CACHE.get(id)!;
  }
  const relPath =
    file ??
    (id.startsWith('halos_')
      ? `halos/${id}.json`
      : id.startsWith('gomapero_')
        ? `gomapero/${id}.json`
        : null);
  if (!relPath) return null;

  try {
    const res = await fetch(`/assets/preset-pack/poses/${relPath}`);
    if (!res.ok) return null;
    const track = (await res.json()) as PoseTrack;
    POSE_TRACK_CACHE.set(id, track);
    return track;
  } catch (err) {
    console.error(`Failed to fetch pose track ${id}:`, err);
    return null;
  }
}

const FINGER_BONE_RE = /^NPC [LR] Finger/;

/**
 * Applies a Havok keyframe track directly onto registered bones.
 * Bones agree on local coordinate frames with NIF/Havok; quaternions
 * and COM/pelvis displacements are assigned cleanly over the reset skeleton.
 */
export function applyPoseTrack(registry: SkeletonRegistry, track: PoseTrack, intensity = 1.0): void {
  registry.reset();
  const clampedIntensity = Math.max(0, Math.min(2.0, intensity));
  const targetQuat = new THREE.Quaternion();

  for (const [boneName, transform] of Object.entries(track.bones)) {
    if (FINGER_BONE_RE.test(boneName)) continue;
    const bone = registry.byName.get(boneName);
    if (!bone) continue;

    if (transform.q) {
      targetQuat.set(transform.q[0], transform.q[1], transform.q[2], transform.q[3]);
      if (clampedIntensity !== 1.0) {
        bone.quaternion.slerp(targetQuat, clampedIntensity);
      } else {
        bone.quaternion.copy(targetQuat);
      }
    }
    // Only anatomical root displacement (COM / Root / Pos) should apply translation.
    // Limb joints (Thighs, Calves, Feet, Arms, Hands, Fingers, Spine) must strictly rotate
    // around their authored pivot lengths to preserve exact human anatomy and prevent joint popping.
    if (
      transform.t &&
      (boneName === 'NPC COM [COM ]' ||
        boneName === 'x_NPC Translate [Pos ]' ||
        boneName === 'NPC Root [Root]')
    ) {
      bone.position.set(
        transform.t[0] * clampedIntensity,
        transform.t[1] * clampedIntensity,
        transform.t[2] * clampedIntensity,
      );
    }
  }

  registry.updateWorld();
}

/**
 * Applies a pose over the rest pose.
 *
 * The axis arrives in the character's frame, but the delta has to be expressed
 * in the bone's own local frame, so it is carried across by the bone's rest
 * world rotation. Post-multiplying the rest local quaternion is what puts the
 * delta there — pre-multiplying would rotate about the parent's axes instead
 * and make "lower the arm" swing the whole shoulder.
 *
 * `reset` runs first so a pose is absolute. Bones the active mesh does not have
 * are skipped: a hairstyle only carries the head chain, and asking it for an
 * elbow is not an error.
 */
export function applyBodyPose(registry: SkeletonRegistry, pose: BodyPose, intensity = 1.0): void {
  registry.reset();
  registry.updateWorld();

  const worldQuat = new THREE.Quaternion();
  const inverseWorld = new THREE.Quaternion();
  const localAxis = new THREE.Vector3();
  const delta = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  const clampedIntensity = Math.max(0, Math.min(2.0, intensity));

  for (const rotation of pose.rotations) {
    const bone = registry.byName.get(rotation.bone);
    if (!bone) continue;
    /* A bone that no registered mesh carries is skipped, not an error: a
       hairstyle only ships the head chain, so its elbow bones legitimately do
       not exist. */
    if (!registry.restPose(rotation.bone)) continue;

    /* The bone's *current* world rotation, not its rest: rotations accumulate
       left to right within one pose, so a second rotation on the same bone has
       to be expressed against the frame the first one left it in. */
    bone.getWorldQuaternion(worldQuat);
    inverseWorld.copy(worldQuat).invert();
    axis.set(rotation.axis[0], rotation.axis[1], rotation.axis[2]);
    if (axis.lengthSq() === 0) continue;
    localAxis.copy(axis.normalize()).applyQuaternion(inverseWorld);
    delta.setFromAxisAngle(localAxis, THREE.MathUtils.degToRad(rotation.degrees * clampedIntensity));

    /* Post-multiply, not assign from rest: the quaternion started at rest via
       `reset`, so this composes this rotation on top of whatever the pose
       already did to the bone. */
    bone.quaternion.multiply(delta);
    /* The next rotation reads this bone (or a child) back through
       `getWorldQuaternion`, so the matrices have to catch up first. */
    bone.updateMatrixWorld(true);
  }

  registry.updateWorld();
}
