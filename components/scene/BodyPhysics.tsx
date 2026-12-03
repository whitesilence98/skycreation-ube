'use client';

import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useCharacter } from '@/lib/store';
import type { SkeletonRegistry } from '@/lib/character/skeleton';
import { discoverSoftBones } from '@/lib/character/softBodyDiscovery';
import { createDriver, stepDriver, resetDriver, disposeDriver } from '@/lib/character/wiggleDriver';
import type { DrivenBone } from '@/lib/character/wiggleDriver';

interface BodyPhysicsProps {
  registry: SkeletonRegistry;
}

export function BodyPhysics({ registry }: BodyPhysicsProps) {
  const enabled = useCharacter((s) => s.bodyPhysicsEnabled);
  const bounciness = useCharacter((s) => s.bodyPhysicsBounciness);
  const collisionsEnabled = useCharacter((s) => s.bodyCollisionsEnabled);
  const impulseNonce = useCharacter((s) => s.physicsImpulseNonce);
  const bodyPoseId = useCharacter((s) => s.bodyPoseId);
  const weight = useCharacter((s) => s.weight);

  const driverRef = useRef<DrivenBone[]>([]);
  const nonceRef = useRef(impulseNonce);
  const poseRef = useRef(bodyPoseId);
  const weightRef = useRef(weight);
  const lastCamRef = useRef(new THREE.Vector3());
  const camReadyRef = useRef(false);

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

  useEffect(() => () => disposeDriver(driverRef.current), []);

  /* Disabling must land exactly on rest, not "wherever the spring was". */
  useEffect(() => {
    if (!enabled) resetDriver(driverRef.current);
  }, [enabled, bodyPoseId]);

  useFrame(({ camera }, delta) => {
    const list = driverRef.current;
    if (!enabled || list.length === 0) return;

    /* AAA convention: secondary motion degrades before frame rate does. Past
       20 m the character is a silhouette; hold pose and stop simulating. */
    list[0].bone.getWorldPosition(scratch.anchor);
    if (camera.position.distanceTo(scratch.anchor) > 20) return;

    /* `wiggle` switches between one and two integration steps at a 10 ms delta,
       so a fast display (240 Hz = 4.2 ms) would silently halve the settle rate.
       Floor above that threshold so every refresh runs the same two steps; the
       ceiling is the backgrounded-tab guard. */
    const dt = Math.min(Math.max(delta, 0.012), 0.033);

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
        const k = 0.004 * (0.4 + bounciness * 0.6);
        scratch.impulse.set(-scratch.camVel.x * k, 0, -scratch.camVel.z * k);
      }
    }

    if (impulseNonce !== nonceRef.current) {
      nonceRef.current = impulseNonce;
      const k = 0.012 + bounciness * 0.02;
      scratch.impulse.y += k;
      scratch.impulse.z += k * 0.6;
    }

    const posed = bodyPoseId !== poseRef.current || Math.abs(weight - weightRef.current) > 0.02;
    if (posed) {
      poseRef.current = bodyPoseId;
      weightRef.current = weight;
      scratch.rand.set(Math.random() - 0.5, Math.random() - 0.5, 0).multiplyScalar(0.004);
      scratch.impulse.add(scratch.rand);
    }

    stepDriver(list, dt, {
      u: bounciness,
      collisions: collisionsEnabled,
      impulse: scratch.impulse.lengthSq() > 0 ? scratch.impulse : null,
      registry,
    });
  });

  return null;
}
