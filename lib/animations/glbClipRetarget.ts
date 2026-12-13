/**
 * lib/animations/glbClipRetarget.ts
 *
 * Re-plays a Blender-authored XP32 GLB clip on the live `SkeletonRegistry`.
 *
 * `public/assets/animations/selfie.glb` is already XP32: its 150 nodes carry
 * the exact registry bone names, and its world rest **positions** agree with
 * the registry rest to 0.5 mm median / 1.4 mm p90 (measured, 103 shared bones).
 * Only the per-bone *rolls* differ, because Blender recomputes them — so a
 * bone's local rest quaternion is not comparable, while its world rest position
 * is. That is why the deleted `retargetGlbAnimation.ts` (a VRM-name mapper that
 * needed swing/aim solving) was the wrong shape for this asset.
 *
 * The retarget is therefore done in world space and never touches local rest
 * quaternions:
 *
 *   Δ        = Q_anim · inv(Q_glbRest)   // world rotation the bone underwent
 *   Δ'       = mirror(Δ)                 // see below
 *   Q_target = Δ' · Q_regRest            // same rotation, on our rolled bone
 *   Q_local  = inv(Q_parent_target) · Q_target
 *
 * Both rigs share world axes (positions agree to 0.5 mm), so Δ needs no frame
 * change. It does need a **mirror conjugation**: every registry bone's world
 * matrix has det = -1 (the NIF frame reflection, measured 333/333), so the
 * registry's world orientation is right-handed-negated relative to the GLB's.
 * Conjugating the delta by the reflection `diag(-1, 1, 1)` is, for a
 * quaternion, `(x, y, z, w) -> (-x, y, z, -w)`.
 *
 * That single term is what a naive `Δ · Q_regRest` gets wrong: measured mean
 * error against the GLB's own FK was 0.305 m without it and **0.0002 m** with
 * it (probe bones, offset-invariant, 4 sampled times).
 *
 * Bone roll is deliberately not carried over: the registry's roll is the one
 * the rest of the app poses against.
 *
 * Tracks target `bone.uuid`: `PropertyBinding.parseTrackName` reads `[`/`]` in
 * XP32 names (`NPC Spine2 [Spn2]`) as array syntax, so a name track is
 * unresolvable.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three-stdlib';
import type { SkeletonRegistry } from '@/lib/character/skeleton';
import {
  classifyClipCategory,
  formatClipLabel,
  type GlbAnimationMeta,
} from '@/lib/animations/authoredAnimation';

const SAMPLE_FPS = 30;

/**
 * Bones the soft-body sim writes after the mixer. A retargeted rotation track on
 * one of these is overwritten in the same frame, so it is dropped at source.
 * Not `Breast00` - it carries no skin, so animating it is still meaningful.
 */
const PHYSICS_OWNED =
  /^(?:[LR] Breast0[1-3]|NPC [LR] Breast|NPC [LR] Pectoral|NPC [LR] Butt|Butt|HDT Belly|NPC Belly\d*|Belly)$/;

/** Depth below the root, so parents are retargeted before their children. */
function boneDepth(bone: THREE.Bone): number {
  let depth = 0;
  let node: THREE.Object3D | null = bone.parent;
  while (node) {
    depth++;
    node = node.parent;
  }
  return depth;
}

function collectByName(root: THREE.Object3D): Map<string, THREE.Object3D> {
  const map = new Map<string, THREE.Object3D>();
  root.traverse((node) => {
    if (node.name && !map.has(node.name)) map.set(node.name, node);
  });
  return map;
}

/**
 * Registry rest world rotations, composed from the local rest quaternions.
 *
 * `registry.restWorld()` cannot be used: it carries the NIF frame's det = -1
 * mirror, and `extractRotation` of a mirrored basis is not a rotation. This is
 * the same quaternion-only product `applyBodyPose` and `buildAuthoredClip` use.
 */
function registryRestWorldQuats(registry: SkeletonRegistry): Map<string, THREE.Quaternion> {
  const out = new Map<string, THREE.Quaternion>();
  const resolve = (name: string): THREE.Quaternion => {
    const cached = out.get(name);
    if (cached) return cached;
    const bone = registry.byName.get(name);
    const rest = registry.restPose(name);
    const parentIsBone = bone?.parent instanceof THREE.Bone;
    const parentQ =
      parentIsBone && registry.restPose((bone!.parent as THREE.Bone).name)
        ? resolve((bone!.parent as THREE.Bone).name)
        : new THREE.Quaternion();
    const q = parentQ.clone().multiply(rest ? rest.quaternion : new THREE.Quaternion()).normalize();
    out.set(name, q);
    return q;
  };
  for (const name of registry.byName.keys()) resolve(name);
  return out;
}

/**
 * Retarget `sourceClip` (which animates `sourceRoot`) onto `registry`.
 *
 * Returns `null` when no bone name is shared, which is the signal for the
 * caller to fall back to the hand-authored clip.
 *
 * Horizontal translation is intentionally not carried over so clips stay
 * in-place, while vertical COM/Pelvis translation (`y`) IS carried over
 * (scaled by rest hip height) so crouching, sitting, and lying clips stay
 * grounded on the floor instead of floating at standing height.
 */
export function retargetGlbClipToRegistry(
  sourceRoot: THREE.Object3D,
  sourceClip: THREE.AnimationClip,
  registry: SkeletonRegistry,
  id = 'glb',
): THREE.AnimationClip | null {
  const nodes = collectByName(sourceRoot);
  sourceRoot.updateMatrixWorld(true);

  const glbRestWorldQ = new Map<string, THREE.Quaternion>();
  for (const [name, node] of nodes) {
    glbRestWorldQ.set(name, node.getWorldQuaternion(new THREE.Quaternion()).normalize());
  }

  const regRestWorldQ = registryRestWorldQuats(registry);

  const targets: { name: string; bone: THREE.Bone; node: THREE.Object3D; depth: number }[] = [];
  for (const [name, bone] of registry.byName) {
    /* Physics owns these bones outright: it writes them post-mixer, so a
       retargeted rotation track would be overwritten the same frame anyway.
       Measured 1,674 channels across the 18 shipped clips. */
    if (PHYSICS_OWNED.test(name)) continue;
    /* GLTFLoader runs node names through `PropertyBinding.sanitizeNodeName`
       (`NPC L Hand [LHnd]` -> `NPC_L_Hand__LHnd_`), so check both forms. */
    const node = nodes.get(name) ?? nodes.get(THREE.PropertyBinding.sanitizeNodeName(name));
    if (!node) continue;
    const restQ = glbRestWorldQ.get(node.name);
    if (!restQ) continue;
    targets.push({ name, bone, node, depth: boneDepth(bone) });
  }
  if (targets.length === 0) return null;
  /* Parents first: a child's target world quaternion is resolved from its
     parent's, so the parent must already be solved this frame. */
  targets.sort((a, b) => a.depth - b.depth);

  const duration = Math.max(0.1, sourceClip.duration);
  const count = Math.max(2, Math.round(duration * SAMPLE_FPS) + 1);
  const times = new Float32Array(count);
  for (let i = 0; i < count; i++) times[i] = (i / (count - 1)) * duration;

  const values = new Map<string, Float32Array>();
  for (const { name } of targets) values.set(name, new Float32Array(count * 4));

  /* Vertical root/COM height track so crouching/sitting/lying clips lower to
     the ground while keeping `NPC Root [Root]` anchored at y = 0. */
  const comTarget =
    targets.find((t) => t.name === 'NPC COM [COM ]') ??
    targets.find((t) => t.name === 'NPC Pelvis [Pelv]') ??
    null;
  const comPosValues = comTarget ? new Float32Array(count * 3) : null;
  const glbComRestPos = new THREE.Vector3();
  const glbRootRestPos = new THREE.Vector3();
  let glbComRestHeight = 0;
  let regComRestHeight = 0;
  const regComRestLocalPos = new THREE.Vector3();
  const regComParentInvQ = new THREE.Quaternion();
  let regComParentInvScale = 1;

  if (comTarget) {
    comTarget.node.getWorldPosition(glbComRestPos);
    const glbRootNode =
      nodes.get('NPC Root [Root]') ??
      nodes.get(THREE.PropertyBinding.sanitizeNodeName('NPC Root [Root]'));
    if (glbRootNode) glbRootNode.getWorldPosition(glbRootRestPos);
    glbComRestHeight = Math.abs(glbComRestPos.y - glbRootRestPos.y);

    registry.group.updateMatrixWorld(true);
    const regComWorld = new THREE.Vector3();
    const regRootWorld = new THREE.Vector3();
    comTarget.bone.getWorldPosition(regComWorld);
    const regRootBone = registry.byName.get('NPC Root [Root]');
    if (regRootBone) regRootBone.getWorldPosition(regRootWorld);
    regComRestHeight = Math.abs(regComWorld.y - regRootWorld.y);

    const rest = registry.restPose(comTarget.name);
    if (rest) regComRestLocalPos.copy(rest.position);
    else regComRestLocalPos.copy(comTarget.bone.position);

    const comParent = comTarget.bone.parent;
    if (comParent) {
      const ps = new THREE.Vector3();
      comParent.getWorldQuaternion(regComParentInvQ).invert();
      comParent.getWorldScale(ps);
      const avgS = (Math.abs(ps.x) + Math.abs(ps.y) + Math.abs(ps.z)) / 3;
      if (avgS > 1e-5) regComParentInvScale = 1 / avgS;
    }
  }
  const comHeightRatio =
    glbComRestHeight > 0.05 && regComRestHeight > 0.05
      ? regComRestHeight / glbComRestHeight
      : 1;
  const animComWorldPos = new THREE.Vector3();
  const comLocalDelta = new THREE.Vector3();
  let comMaxAbsDy = 0;

  const mixer = new THREE.AnimationMixer(sourceRoot);
  const action = mixer.clipAction(sourceClip);
  action.setLoop(THREE.LoopRepeat, Infinity);
  action.play();

  const animWorldQ = new THREE.Quaternion();
  const delta = new THREE.Quaternion();
  const mirrored = new THREE.Quaternion();
  const invRest = new THREE.Quaternion();
  const targetWorldQ = new THREE.Quaternion();
  const parentWorldQ = new THREE.Quaternion();
  const localQ = new THREE.Quaternion();
  /* Target world quaternions for this frame, keyed by registry bone name. */
  const solved = new Map<string, THREE.Quaternion>();

  for (let frame = 0; frame < count; frame++) {
    const t = frame === count - 1 ? 0 : times[frame];
    mixer.setTime(t);
    sourceRoot.updateMatrixWorld(true);
    solved.clear();

    for (const { name, bone, node } of targets) {
      node.getWorldQuaternion(animWorldQ).normalize();
      invRest.copy(glbRestWorldQ.get(node.name)!).invert();
      delta.copy(animWorldQ).multiply(invRest).normalize();
      /* Mirror conjugation by the registry frame's reflection. */
      mirrored.set(-delta.x, delta.y, delta.z, -delta.w).normalize();

      targetWorldQ.copy(mirrored).multiply(regRestWorldQ.get(name) ?? new THREE.Quaternion()).normalize();

      const parent = bone.parent instanceof THREE.Bone ? (bone.parent as THREE.Bone) : null;
      const parentSolved = parent ? solved.get(parent.name) : null;
      parentWorldQ.copy(parentSolved ?? (parent ? regRestWorldQ.get(parent.name) ?? new THREE.Quaternion() : new THREE.Quaternion()));

      localQ.copy(parentWorldQ).invert().multiply(targetWorldQ).normalize();
      /* Clone: `targetWorldQ` is reused next bone, and a child resolves its
         parent from this map. Storing the temp would make every child see its
         own quaternion as its parent and collapse the local to identity. */
      solved.set(name, targetWorldQ.clone());

      const out = values.get(name)!;
      const o = frame * 4;
      out[o] = localQ.x;
      out[o + 1] = localQ.y;
      out[o + 2] = localQ.z;
      out[o + 3] = localQ.w;
    }

    if (comTarget && comPosValues) {
      comTarget.node.getWorldPosition(animComWorldPos);
      const dy = (animComWorldPos.y - glbComRestPos.y) * comHeightRatio;
      if (Math.abs(dy) > comMaxAbsDy) comMaxAbsDy = Math.abs(dy);
      comLocalDelta
        .set(0, dy, 0)
        .applyQuaternion(regComParentInvQ)
        .multiplyScalar(regComParentInvScale);
      const po = frame * 3;
      comPosValues[po] = regComRestLocalPos.x + comLocalDelta.x;
      comPosValues[po + 1] = regComRestLocalPos.y + comLocalDelta.y;
      comPosValues[po + 2] = regComRestLocalPos.z + comLocalDelta.z;
    }
  }

  mixer.stopAllAction();
  mixer.uncacheRoot(sourceRoot);

  const tracks: THREE.KeyframeTrack[] = targets.map(
    ({ name, bone }) => new THREE.QuaternionKeyframeTrack(`${bone.uuid}.quaternion`, times, values.get(name)!),
  );
  if (comTarget && comPosValues && comMaxAbsDy > 0.005) {
    tracks.push(new THREE.VectorKeyframeTrack(`${comTarget.bone.uuid}.position`, times, comPosValues));
  }
  return new THREE.AnimationClip(`glb_${id}`, duration, tracks);
}

/** Fetch a GLB and retarget its first clip onto `registry`. */
export async function loadGlbClipForRegistry(
  url: string,
  registry: SkeletonRegistry,
  id = 'glb',
): Promise<THREE.AnimationClip | null> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const source = gltf.animations[0];
  if (!source) return null;
  return retargetGlbClipToRegistry(gltf.scene, source, registry, id);
}

/**
 * Fetch a multi-clip GLB (`animations.glb`) once and dynamically retarget every
 * animation clip it contains onto `registry`.
 */
export async function loadAllGlbClipsForRegistry(
  url: string,
  registry: SkeletonRegistry,
): Promise<{ clips: Map<string, THREE.AnimationClip>; metas: GlbAnimationMeta[] }> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const clips = new Map<string, THREE.AnimationClip>();
  const metas: GlbAnimationMeta[] = [];
  for (let i = 0; i < gltf.animations.length; i++) {
    const source = gltf.animations[i];
    const glbName = source.name || `clip_${i}`;
    const id = glbName;
    /* Clone the glTF scene per clip so `mixer.stopAllAction()` on clip N does
       not leave `gltf.scene` posed when clip N+1 reads `glbRestWorldQ`. */
    const retargeted = retargetGlbClipToRegistry(gltf.scene.clone(true), source, registry, id);
    if (retargeted) {
      clips.set(id, retargeted);
      metas.push({
        id,
        glbName,
        label: formatClipLabel(glbName),
        category: classifyClipCategory(glbName),
      });
    }
  }
  return { clips, metas };
}
