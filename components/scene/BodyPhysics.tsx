'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useCharacter } from '@/lib/store';
import { useStudioRigStore } from '@/lib/studioRigStore';
import { useBodySlideStore } from '@/lib/bodyslide/store';
import { computeBodySlideBoosts } from '@/lib/character/armCollision';
import type { SkeletonRegistry } from '@/lib/character/skeleton';
import { createDriver, stepDriver, resetDriver, disposeDriver } from '@/lib/character/wiggleDriver';
import type { DrivenBone, TargetedImpulse } from '@/lib/character/wiggleDriver';
import { bakeSkinPhysicsMask, SkinPhysicsController } from '@/lib/character/skinPhysics';

interface BodyPhysicsProps {
  registry: SkeletonRegistry;
}

export function BodyPhysics({ registry }: BodyPhysicsProps) {
  const enabled = useCharacter((s) => s.bodyPhysicsEnabled);
  const bounciness = useCharacter((s) => s.bodyPhysicsBounciness);
  const collisionsEnabled = useCharacter((s) => s.bodyCollisionsEnabled);
  const impulseNonce = useCharacter((s) => s.physicsImpulseNonce);
  const skinPhysicsEnabled = useCharacter((s) => s.skinPhysicsEnabled);
  const skinRippleNonce = useCharacter((s) => s.skinRippleNonce);
  const bodyPoseId = useCharacter((s) => s.bodyPoseId);
  const weight = useCharacter((s) => s.weight);

  const { gl, camera } = useThree();
  const driverRef = useRef<DrivenBone[]>([]);
  const skinCtrlRef = useRef(new SkinPhysicsController());
  const nonceRef = useRef(impulseNonce);
  const skinNonceRef = useRef(skinRippleNonce);
  const poseRef = useRef(bodyPoseId);
  const weightRef = useRef(weight);
  const lastCamRef = useRef(new THREE.Vector3());
  const camReadyRef = useRef(false);
  const pendingClickRef = useRef<TargetedImpulse | null>(null);

  const scratch = useRef({
    impulse: new THREE.Vector3(),
    camVel: new THREE.Vector3(),
    rand: new THREE.Vector3(),
    anchor: new THREE.Vector3(),
  }).current;

  /* Soft bones come from skin weights, so the set only changes when the mesh
     set does. Registration fires once per part on mount, so coalesce the burst
     into one rebuild - otherwise a 30-part outfit runs 30 weight scans. */
  useEffect(() => {
    let pending = 0;
    const rebuild = () => {
      disposeDriver(driverRef.current);
      driverRef.current = createDriver(registry, bounciness);
      bakeSkinPhysicsMask(registry);
      camReadyRef.current = false;
    };
    rebuild();
    const unsub = registry.subscribe(() => {
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        rebuild();
      });
    });
    return () => {
      unsub();
      if (pending) cancelAnimationFrame(pending);
    };
    // `bounciness` is live-applied per step; rebuilding on it would drop the pose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registry]);

  useEffect(() => () => {
    disposeDriver(driverRef.current);
    skinCtrlRef.current.reset();
  }, []);

  /* Disabling must land exactly on rest, not "wherever the spring was". */
  useEffect(() => {
    if (!enabled) resetDriver(driverRef.current);
  }, [enabled, bodyPoseId]);

  useEffect(() => {
    if (!skinPhysicsEnabled) skinCtrlRef.current.reset();
  }, [skinPhysicsEnabled, bodyPoseId]);

  /* Click-to-bounce on breasts, glutes, and belly. */
  useEffect(() => {
    const dom = gl.domElement;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button !== 0 || (!enabled && !skinPhysicsEnabled) || driverRef.current.length === 0) return;
      if (useStudioRigStore.getState().editMode) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) >= 6) return;

      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      ndc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);

      let best: DrivenBone | null = null;
      let bestDistSq = Infinity;
      for (const d of driverRef.current) {
        const hitRadius = d.radius * 2.0;
        if (raycaster.ray.distanceSqToPoint(d.simPos) <= hitRadius * hitRadius) {
          const originDistSq = raycaster.ray.origin.distanceToSquared(d.simPos);
          if (originDistSq < bestDistSq) {
            bestDistSq = originDistSq;
            best = d;
          }
        }
      }

      if (best) {
        if (enabled) {
          const strength = 0.18 + bounciness * 0.34;
          const vector = new THREE.Vector3(
            raycaster.ray.direction.x * strength * 0.45,
            strength,
            raycaster.ray.direction.z * strength * 0.45,
          );
          pendingClickRef.current = {
            group: best.group,
            side: best.side,
            vector,
            sympathetic: 0.28,
          };
        }
        if (skinPhysicsEnabled) {
          const st = useCharacter.getState();
          // Offset origin toward camera by bone radius so the slap starts on the skin surface
          const surfaceOrigin = best.simPos
            .clone()
            .addScaledVector(raycaster.ray.direction, -best.radius * 0.85);
          skinCtrlRef.current.spawnRipple(
            surfaceOrigin,
            0.022,
            st.skinWaveSpeed,
            st.skinWavelength,
            st.skinDecay,
          );
        }
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointerup', onPointerUp);
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointerup', onPointerUp);
    };
  }, [gl, camera, enabled, skinPhysicsEnabled, bounciness]);

  useFrame(({ camera }, delta) => {
    const list = driverRef.current;
    if ((!enabled && !skinPhysicsEnabled) || list.length === 0) return;

    /* AAA convention: secondary motion degrades before frame rate does. Past
       20 m the character is a silhouette; hold pose and stop simulating. */
    list[0].bone.getWorldPosition(scratch.anchor);
    if (camera.position.distanceTo(scratch.anchor) > 20) return;

    /* `wiggle` switches between one and two integration steps at a 10 ms delta,
       so a fast display (240 Hz = 4.2 ms) would silently halve the settle rate.
       Floor above that threshold so every refresh runs the same two steps; the
       ceiling is the backgrounded-tab guard. */
    const dt = Math.min(Math.max(delta, 0.012), 0.033);

    if (enabled) {
      scratch.impulse.set(0, 0, 0);

      /* Camera orbit is the cheapest source of parent motion at runtime. */
      if (!camReadyRef.current) {
        lastCamRef.current.copy(camera.position);
        camReadyRef.current = true;
      } else {
        scratch.camVel
          .copy(camera.position)
          .sub(lastCamRef.current)
          .divideScalar(Math.max(dt, 0.001));
        lastCamRef.current.copy(camera.position);
        const speed = scratch.camVel.length();
        if (speed > 0.02 && speed < 8) {
          const k = 0.055 * (0.25 + bounciness * 0.75);
          const horiz = Math.hypot(scratch.camVel.x, scratch.camVel.z);
          scratch.impulse.set(
            -scratch.camVel.x * k * 0.75,
            -scratch.camVel.y * k * 1.4 - horiz * k * 0.45,
            -scratch.camVel.z * k * 0.75,
          );
        }
      }

      if (impulseNonce !== nonceRef.current) {
        nonceRef.current = impulseNonce;
        const k = 0.16 + bounciness * 0.30;
        scratch.impulse.y += k;
        scratch.impulse.z += k * 0.45;
        scratch.impulse.x += (Math.random() - 0.5) * k * 0.2;
      }

      const posed = bodyPoseId !== poseRef.current || Math.abs(weight - weightRef.current) > 0.02;
      if (posed) {
        poseRef.current = bodyPoseId;
        weightRef.current = weight;
        scratch.rand.set((Math.random() - 0.5) * 0.06, 0.12, (Math.random() - 0.5) * 0.06);
        scratch.impulse.add(scratch.rand);
      }

      const targetedImpulse = pendingClickRef.current;
      pendingClickRef.current = null;
      const { breastBoost } = computeBodySlideBoosts(useBodySlideStore.getState().sliders);

      stepDriver(list, dt, {
        u: bounciness,
        collisions: collisionsEnabled,
        impulse: scratch.impulse.lengthSq() > 0 ? scratch.impulse : null,
        targetedImpulse,
        chestRadiusBoost: breastBoost * 0.03,
        registry,
      });
    } else {
      // Keep simPos & real world velocity synced from animated bones for SkinPhysics-only mode
      for (const d of list) {
        const prevX = d.simPos.x;
        const prevY = d.simPos.y;
        const prevZ = d.simPos.z;
        d.bone.getWorldPosition(d.simPos);
        const invDt = 1 / Math.max(dt, 0.008);
        const vx = (d.simPos.x - prevX) * invDt;
        const vy = (d.simPos.y - prevY) * invDt;
        const vz = (d.simPos.z - prevZ) * invDt;
        // Clamp teleport spikes (e.g. first frame / pose snap)
        if (vx * vx + vy * vy + vz * vz < 64) {
          d.simVel.set(vx, vy, vz);
        } else {
          d.simVel.set(0, 0, 0);
        }
      }
    }

    const st = useCharacter.getState();
    if (skinRippleNonce !== skinNonceRef.current) {
      skinNonceRef.current = skinRippleNonce;
      if (st.skinPhysicsEnabled) {
        const seenGroups = new Set<string>();
        for (const d of list) {
          const key = `${d.group}_${d.side}`;
          if (seenGroups.has(key)) continue;
          seenGroups.add(key);
          skinCtrlRef.current.spawnRipple(
            d.simPos,
            0.024,
            st.skinWaveSpeed,
            st.skinWavelength,
            st.skinDecay,
          );
        }
      }
    }

    skinCtrlRef.current.step(dt, list, registry, {
      enabled: st.skinPhysicsEnabled,
      rippleStrength: st.skinRippleStrength,
      trailingStrength: st.skinTrailingStrength,
      waveShape: st.skinWaveShape,
      waveSpeed: st.skinWaveSpeed,
      wavelength: st.skinWavelength,
      decay: st.skinDecay,
      handTouchEnabled: st.skinHandTouchEnabled,
      handTouchStrength: st.skinHandTouchStrength,
      relightDents: st.skinRelightDents,
    });
  });

  return null;
}
