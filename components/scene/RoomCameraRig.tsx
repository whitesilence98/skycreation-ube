'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useCharacter } from '@/lib/store';

/**
 * Consistent 3rd-person follow camera for Free Walk gameplay.
 *
 * Coordinate notes:
 * - LYRA's feet sit at y = -1.5545 and her head at y ≈ 0.0
 *   (characterGroupRef.position.y = 0).
 * - Pivot sits at upper-chest / shoulder height (y = -0.28) with a subtle
 *   over-the-right-shoulder offset for clear forward sightlines.
 * - Left/right mouse drag orbits yaw & pitch; wheel zoom is disabled so
 *   gameplay framing stays consistent.
 * - Never clips/stops on pillars or room-center XZ limits — always follows
 *   the character smoothly across the full room.
 */
const PIVOT_Y_OFFSET = -0.28;
const SHOULDER_RIGHT_OFFSET = 0.08;
const DEFAULT_YAW = 0; // +Z looking toward -Z
const DEFAULT_PITCH = 0.2; // slight downward angle (~11.5°)
const FIXED_DISTANCE = 2.85;
const GAMEPLAY_FOV = 50;
const MIN_PITCH = -0.15;
const MAX_PITCH = 0.95;
const FLOOR_MIN_Y = -1.25;

export interface RoomCameraRigProps {
  /** World-space position the camera follows every frame (X/Z from RoomCharacterController). */
  followTargetRef: React.RefObject<THREE.Vector3>;
}

export function RoomCameraRig({ followTargetRef }: RoomCameraRigProps) {
  const { camera, gl } = useThree();
  const cameraFov = useCharacter((s) => s.cameraFov);

  const targetYawRef = useRef(DEFAULT_YAW);
  const targetPitchRef = useRef(DEFAULT_PITCH);

  const yawRef = useRef(DEFAULT_YAW);
  const pitchRef = useRef(DEFAULT_PITCH);

  const smoothedPivotRef = useRef(new THREE.Vector3(0, PIVOT_Y_OFFSET, 0));
  const initializedRef = useRef(false);

  const draggingRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });

  // Scratch objects to avoid per-frame allocations.
  const desiredPivot = useRef(new THREE.Vector3());
  const rightVec = useRef(new THREE.Vector3());
  const lookAtVec = useRef(new THREE.Vector3());
  const rayDirVec = useRef(new THREE.Vector3());
  const camPosVec = useRef(new THREE.Vector3());

  // Enforce centered viewport, generous far plane, and initialize Settings FOV to gameplay FOV.
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const prevFar = camera.far;
    camera.far = Math.max(prevFar, 80);
    camera.clearViewOffset();
    const store = useCharacter.getState();
    if (store.cameraFov < 45) {
      store.setCameraFov(GAMEPLAY_FOV);
    }
    camera.fov = useCharacter.getState().cameraFov;
    camera.updateProjectionMatrix();
    return () => {
      camera.far = prevFar;
      camera.updateProjectionMatrix();
    };
  }, [camera]);

  // Live-sync walk-mode camera FOV with the Settings FOV slider.
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    if (camera.fov !== cameraFov) {
      camera.fov = cameraFov;
      camera.updateProjectionMatrix();
    }
  }, [camera, cameraFov]);

  useEffect(() => {
    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 2) return;
      draggingRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };

      const sensitivity = 0.0055;
      targetYawRef.current -= dx * sensitivity;
      targetPitchRef.current = THREE.MathUtils.clamp(
        targetPitchRef.current + dy * sensitivity,
        MIN_PITCH,
        MAX_PITCH,
      );
    };

    const onPointerUp = () => {
      draggingRef.current = false;
    };

    const onWheel = (e: WheelEvent) => {
      // Zoom disabled in Free Walk to keep gameplay framing consistent.
      e.preventDefault();
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('blur', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('contextmenu', onContextMenu);

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('blur', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('contextmenu', onContextMenu);
    };
  }, [gl]);

  useFrame((_, rawDt) => {
    const target = followTargetRef?.current;
    if (!target) return;

    const dt = Math.min(rawDt, 0.05);
    desiredPivot.current.set(target.x, target.y + PIVOT_Y_OFFSET, target.z);

    if (!initializedRef.current) {
      smoothedPivotRef.current.copy(desiredPivot.current);
      yawRef.current = targetYawRef.current;
      pitchRef.current = targetPitchRef.current;
      initializedRef.current = true;
    } else {
      const followAlpha = 1 - Math.exp(-14 * dt);
      const orbitAlpha = 1 - Math.exp(-16 * dt);
      smoothedPivotRef.current.lerp(desiredPivot.current, followAlpha);
      yawRef.current += (targetYawRef.current - yawRef.current) * orbitAlpha;
      pitchRef.current += (targetPitchRef.current - pitchRef.current) * orbitAlpha;
    }

    const yaw = yawRef.current;
    const pitch = pitchRef.current;

    // Camera right vector on XZ plane for subtle over-the-shoulder offset.
    rightVec.current.set(Math.cos(yaw), 0, -Math.sin(yaw));

    lookAtVec.current
      .copy(smoothedPivotRef.current)
      .addScaledVector(rightVec.current, SHOULDER_RIGHT_OFFSET);

    const cosPitch = Math.cos(pitch);
    rayDirVec.current
      .set(Math.sin(yaw) * cosPitch, Math.sin(pitch), Math.cos(yaw) * cosPitch)
      .normalize();

    camPosVec.current.set(
      lookAtVec.current.x + rayDirVec.current.x * FIXED_DISTANCE,
      Math.max(FLOOR_MIN_Y, lookAtVec.current.y + rayDirVec.current.y * FIXED_DISTANCE),
      lookAtVec.current.z + rayDirVec.current.z * FIXED_DISTANCE,
    );

    camera.position.copy(camPosVec.current);
    camera.lookAt(lookAtVec.current);
  });

  return null;
}
