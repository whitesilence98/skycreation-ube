import * as THREE from 'three';
import type { SkeletonRegistry } from './skeleton';
import type { DrivenBone } from './wiggleDriver';

export const MAX_SKIN_RIPPLES = 6;
export const MAX_SKIN_TRAILS = 5;
export const MAX_SKIN_CAPSULES = 6;

export type SkinWaveShape = 'slap' | 'train';

export interface SkinPhysicsStepSettings {
  enabled: boolean;
  rippleStrength: number;
  trailingStrength: number;
  waveShape: SkinWaveShape;
  waveSpeed: number;
  wavelength: number;
  decay: number;
  handTouchEnabled: boolean;
  handTouchStrength: number;
  relightDents: boolean;
}

export interface SharedSkinPhysicsUniforms {
  uSkinPhysEnabled: { value: number };
  uSkinWaveShape: { value: number };
  uSkinRippleStrength: { value: number };
  uSkinTrailingStrength: { value: number };
  uSkinHandTouchStrength: { value: number };
  uSkinHandTouchSoftness: { value: number };
  uSkinHandTouchMaxDepth: { value: number };
  uSkinRelightStrength: { value: number };
  uRippleOriginAge: { value: THREE.Vector4[] };
  uRippleParams: { value: THREE.Vector4[] };
  uTrailAnchorRadius: { value: THREE.Vector4[] };
  uTrailOffset: { value: THREE.Vector4[] };
  uCapsuleA: { value: THREE.Vector4[] };
  uCapsuleB: { value: THREE.Vector4[] };
}

let _sharedUniforms: SharedSkinPhysicsUniforms | null = null;

export function getSharedSkinPhysicsUniforms(): SharedSkinPhysicsUniforms {
  if (_sharedUniforms) return _sharedUniforms;
  _sharedUniforms = {
    uSkinPhysEnabled: { value: 0 },
    uSkinWaveShape: { value: 1 },
    uSkinRippleStrength: { value: 0.65 },
    uSkinTrailingStrength: { value: 0.55 },
    uSkinHandTouchStrength: { value: 0 },
    uSkinHandTouchSoftness: { value: 0.028 },
    uSkinHandTouchMaxDepth: { value: 0.022 },
    uSkinRelightStrength: { value: 1.0 },
    uRippleOriginAge: {
      value: Array.from({ length: MAX_SKIN_RIPPLES }, () => new THREE.Vector4(0, 0, 0, -1)),
    },
    uRippleParams: {
      value: Array.from({ length: MAX_SKIN_RIPPLES }, () => new THREE.Vector4(0, 0.85, 0.055, 0.35)),
    },
    uTrailAnchorRadius: {
      value: Array.from({ length: MAX_SKIN_TRAILS }, () => new THREE.Vector4(0, 0, 0, 0.12)),
    },
    uTrailOffset: {
      value: Array.from({ length: MAX_SKIN_TRAILS }, () => new THREE.Vector4(0, 0, 0, 0)),
    },
    uCapsuleA: {
      value: Array.from({ length: MAX_SKIN_CAPSULES }, () => new THREE.Vector4(0, 0, 0, 0.03)),
    },
    uCapsuleB: {
      value: Array.from({ length: MAX_SKIN_CAPSULES }, () => new THREE.Vector4(0, 0, 0, 0)),
    },
  };
  return _sharedUniforms;
}

const CHEST_RE = /(?:Breast|GT_SH_)/i;
const GLUTE_RE = /(?:Butt|SoftButt)/i;
const BELLY_RE = /Belly/i;
const THIGH_RE = /(?:FrontThigh|RearThigh|Thigh)/i;

/**
 * Bake a per-vertex `aSkinPhysicsMask` vec4 attribute (x=chest, y=glutes, z=belly, w=thighs)
 * from each SkinnedMesh's existing bone weights. Runs once per geometry UUID.
 */
export function bakeSkinPhysicsMask(registry: SkeletonRegistry): void {
  for (const mesh of registry.skinnedMeshes) {
    if (!mesh.parent) continue;
    const geom = mesh.geometry;
    if (geom.getAttribute('aSkinPhysicsMask')) continue;

    const skinIndex = geom.getAttribute('skinIndex');
    const skinWeight = geom.getAttribute('skinWeight');
    if (!skinIndex || !skinWeight || !mesh.skeleton) continue;

    const bones = mesh.skeleton.bones;
    const boneRegion = new Int8Array(bones.length).fill(-1);
    for (let b = 0; b < bones.length; b++) {
      const name = bones[b]?.name ?? '';
      if (CHEST_RE.test(name)) boneRegion[b] = 0;
      else if (GLUTE_RE.test(name)) boneRegion[b] = 1;
      else if (BELLY_RE.test(name)) boneRegion[b] = 2;
      else if (THIGH_RE.test(name)) boneRegion[b] = 3;
    }

    const count = skinIndex.count;
    const mask = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      let c = 0;
      let g = 0;
      let be = 0;
      let th = 0;
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k);
        if (w <= 0.005) continue;
        const bi = skinIndex.getComponent(i, k);
        const reg = boneRegion[bi];
        if (reg === 0) c += w;
        else if (reg === 1) g += w;
        else if (reg === 2) be += w;
        else if (reg === 3) th += w;
      }
      const o = i * 4;
      mask[o] = Math.min(1, c * 1.45);
      mask[o + 1] = Math.min(1, g * 1.45);
      mask[o + 2] = Math.min(1, be * 1.35);
      mask[o + 3] = Math.min(1, th * 0.75);
    }

    geom.setAttribute('aSkinPhysicsMask', new THREE.BufferAttribute(mask, 4));
  }
}

interface TrailSpring {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
}

const HAND_CAPSULE_DEFS: ReadonlyArray<{ a: string; b: string; radius: number }> = [
  { a: 'NPC L Hand [LHnd]', b: 'NPC L Finger22 [LF22]', radius: 0.026 },
  { a: 'NPC R Hand [RHnd]', b: 'NPC R Finger22 [RF22]', radius: 0.026 },
  { a: 'NPC L Forearm [LLar]', b: 'NPC L Hand [LHnd]', radius: 0.036 },
  { a: 'NPC R Forearm [RLar]', b: 'NPC R Hand [RLar]', radius: 0.036 },
  { a: 'NPC L Hand [LHnd]', b: 'NPC L Finger02 [LF02]', radius: 0.020 },
  { a: 'NPC R Hand [RHnd]', b: 'NPC R Finger02 [RF02]', radius: 0.020 },
];

// Fallback bone names without bracket suffixes (some XP32 rigs omit them)
function findBone(registry: SkeletonRegistry, name: string): THREE.Bone | undefined {
  const direct = registry.byName.get(name);
  if (direct) return direct;
  const stripped = name.replace(/\s*\[[^\]]+\]$/, '');
  return registry.byName.get(stripped);
}

const _tmpA = new THREE.Vector3();
const _tmpB = new THREE.Vector3();
const _dv = new THREE.Vector3();

export class SkinPhysicsController {
  private prevVel = new Map<string, THREE.Vector3>();
  private cooldown = new Map<string, number>();
  private trails: TrailSpring[] = Array.from({ length: MAX_SKIN_TRAILS }, () => ({
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
  }));
  private nextRippleSlot = 0;

  spawnRipple(
    origin: THREE.Vector3,
    strength: number,
    waveSpeed = 0.85,
    wavelength = 0.055,
    decay = 0.35,
  ): void {
    const u = getSharedSkinPhysicsUniforms();
    // Prefer an inactive slot; otherwise overwrite oldest / round-robin
    let slot = -1;
    for (let i = 0; i < MAX_SKIN_RIPPLES; i++) {
      if (u.uRippleOriginAge.value[i].w < 0) {
        slot = i;
        break;
      }
    }
    if (slot === -1) {
      slot = this.nextRippleSlot;
      this.nextRippleSlot = (this.nextRippleSlot + 1) % MAX_SKIN_RIPPLES;
    }
    u.uRippleOriginAge.value[slot].set(origin.x, origin.y, origin.z, 0.001);
    u.uRippleParams.value[slot].set(
      Math.min(0.032, Math.max(0.004, strength)),
      waveSpeed,
      wavelength,
      decay,
    );
  }

  step(
    dt: number,
    list: readonly DrivenBone[],
    registry: SkeletonRegistry,
    settings: SkinPhysicsStepSettings,
  ): void {
    const u = getSharedSkinPhysicsUniforms();
    u.uSkinPhysEnabled.value = settings.enabled ? 1 : 0;
    if (!settings.enabled) return;

    u.uSkinWaveShape.value = settings.waveShape === 'slap' ? 1 : 0;
    u.uSkinRippleStrength.value = settings.rippleStrength;
    u.uSkinTrailingStrength.value = settings.trailingStrength;
    u.uSkinHandTouchStrength.value = settings.handTouchEnabled ? settings.handTouchStrength : 0;
    u.uSkinRelightStrength.value = settings.relightDents ? 1.0 : 0.0;

    // 1. Advance active ripples
    for (let i = 0; i < MAX_SKIN_RIPPLES; i++) {
      const oa = u.uRippleOriginAge.value[i];
      if (oa.w < 0) continue;
      oa.w += dt;
      const decay = Math.max(0.08, u.uRippleParams.value[i].w);
      if (oa.w > decay * 5.0 || oa.w > 2.2) {
        oa.w = -1;
      }
    }

    // 2. Detect bone jolts -> auto ripples + update trailing flesh springs
    // Map up to 5 representative bones: L/R chest, L/R glutes, belly
    const trailSlots: Array<{ bone: DrivenBone; region: number; radius: number } | null> = [
      null,
      null,
      null,
      null,
      null,
    ];

    for (const d of list) {
      const key = d.bone.name;
      const cd = (this.cooldown.get(key) ?? 0) - dt;
      this.cooldown.set(key, Math.max(0, cd));

      let pv = this.prevVel.get(key);
      if (!pv) {
        pv = d.simVel.clone();
        this.prevVel.set(key, pv);
      }
      _dv.copy(d.simVel).sub(pv);
      pv.copy(d.simVel);

      const jolt = _dv.length();
      if (jolt > 0.06 && cd <= 0) {
        const amp = Math.min(0.028, 0.010 + jolt * 0.022);
        this.spawnRipple(d.simPos, amp, settings.waveSpeed, settings.wavelength, settings.decay);
        this.cooldown.set(key, 0.14);
      }

      if (d.group === 'chest' && d.side === 'L' && !trailSlots[0]) {
        trailSlots[0] = { bone: d, region: 0, radius: Math.max(0.11, d.radius * 2.2) };
      } else if (d.group === 'chest' && d.side === 'R' && !trailSlots[1]) {
        trailSlots[1] = { bone: d, region: 0, radius: Math.max(0.11, d.radius * 2.2) };
      } else if (d.group === 'glutes' && d.side === 'L' && !trailSlots[2]) {
        trailSlots[2] = { bone: d, region: 1, radius: Math.max(0.15, d.radius * 2.4) };
      } else if (d.group === 'glutes' && d.side === 'R' && !trailSlots[3]) {
        trailSlots[3] = { bone: d, region: 1, radius: Math.max(0.15, d.radius * 2.4) };
      } else if (d.group === 'belly' && !trailSlots[4]) {
        trailSlots[4] = { bone: d, region: 2, radius: Math.max(0.14, d.radius * 2.2) };
      }
    }

    const stiffness = 140;
    const damping = 11.5;
    for (let i = 0; i < MAX_SKIN_TRAILS; i++) {
      const slot = trailSlots[i];
      const sp = this.trails[i];
      if (!slot) {
        u.uTrailOffset.value[i].set(0, 0, 0, 0);
        continue;
      }
      // Drive trailing skin in the opposite direction of bone velocity (inertia lag)
      const targetX = -slot.bone.simVel.x * 0.032;
      const targetY = -slot.bone.simVel.y * 0.036;
      const targetZ = -slot.bone.simVel.z * 0.032;

      const ax = (targetX - sp.pos.x) * stiffness - sp.vel.x * damping;
      const ay = (targetY - sp.pos.y) * stiffness - sp.vel.y * damping;
      const az = (targetZ - sp.pos.z) * stiffness - sp.vel.z * damping;
      sp.vel.x += ax * dt;
      sp.vel.y += ay * dt;
      sp.vel.z += az * dt;
      sp.pos.x += sp.vel.x * dt;
      sp.pos.y += sp.vel.y * dt;
      sp.pos.z += sp.vel.z * dt;

      // Clamp max trailing displacement to 2.8 cm
      const len = sp.pos.length();
      if (len > 0.028) sp.pos.multiplyScalar(0.028 / len);

      u.uTrailAnchorRadius.value[i].set(
        slot.bone.simPos.x,
        slot.bone.simPos.y,
        slot.bone.simPos.z,
        slot.radius,
      );
      u.uTrailOffset.value[i].set(sp.pos.x, sp.pos.y, sp.pos.z, slot.region);
    }

    // 3. Phase 2: HandTouch capsule colliders
    if (settings.handTouchEnabled && settings.handTouchStrength > 0.001) {
      for (let i = 0; i < MAX_SKIN_CAPSULES; i++) {
        const def = HAND_CAPSULE_DEFS[i];
        const ba = findBone(registry, def.a);
        const bb = findBone(registry, def.b);
        if (ba && bb) {
          ba.getWorldPosition(_tmpA);
          bb.getWorldPosition(_tmpB);
          u.uCapsuleA.value[i].set(_tmpA.x, _tmpA.y, _tmpA.z, def.radius);
          u.uCapsuleB.value[i].set(_tmpB.x, _tmpB.y, _tmpB.z, 1);
        } else {
          u.uCapsuleB.value[i].w = 0;
        }
      }
    } else {
      for (let i = 0; i < MAX_SKIN_CAPSULES; i++) {
        u.uCapsuleB.value[i].w = 0;
      }
    }
  }

  reset(): void {
    const u = getSharedSkinPhysicsUniforms();
    u.uSkinPhysEnabled.value = 0;
    for (let i = 0; i < MAX_SKIN_RIPPLES; i++) {
      u.uRippleOriginAge.value[i].set(0, 0, 0, -1);
    }
    for (let i = 0; i < MAX_SKIN_TRAILS; i++) {
      this.trails[i].pos.set(0, 0, 0);
      this.trails[i].vel.set(0, 0, 0);
      u.uTrailOffset.value[i].set(0, 0, 0, 0);
    }
    for (let i = 0; i < MAX_SKIN_CAPSULES; i++) {
      u.uCapsuleB.value[i].w = 0;
    }
    this.prevVel.clear();
    this.cooldown.clear();
  }
}
