'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { sceneTransient } from '@/lib/sceneStore';

/**
 * GTA-style 3rd-person follow camera with spring-arm wall/prop collision.
 *
 * Coordinate notes:
 * - In Studio/Gym, LYRA's feet sit at y = -1.5545 and her head at y ≈ 0.0
 *   (characterGroupRef.position.y = 0).
 * - Pivot is placed at upper-chest / shoulder height (y = -0.28) with a subtle
 *   over-the-right-shoulder offset so the full body stays cleanly framed and
 *   zooming in keeps her head/face in view.
 * - Left/right mouse drag orbits yaw & pitch; wheel zooms distance.
 * - A spring-arm raycast from the pivot to the desired camera position pulls
 *   the camera forward whenever a wall, backdrop, or studio prop is in the way.
 */
const PIVOT_Y_OFFSET = -0.28;
const SHOULDER_RIGHT_OFFSET = 0.08;
const DEFAULT_YAW = 0; // +Z looking toward -Z
const DEFAULT_PITCH = 0.18; // slight downward angle (~10.3°)
const DEFAULT_DISTANCE = 2.65;
const MIN_DISTANCE = 1.1;
const MAX_DISTANCE = 4.4;
const MIN_PITCH = -0.22;
const MAX_PITCH = 1.05;
const ROOM_LIMIT_XZ = 3.35;
const FLOOR_MIN_Y = -1.3;
const CEILING_MAX_Y = 2.4;
const COLLISION_PADDING = 0.22;
const MIN_COLLISION_DIST = 0.65;

export interface RoomCameraRigProps {
  /** World-space position the camera follows every frame (X/Z from RoomCharacterController). */
  followTargetRef: React.RefObject<THREE.Vector3>;
}

export function RoomCameraRig({ followTargetRef }: RoomCameraRigProps) {
  const { camera, gl } = useThree();

  const targetYawRef = useRef(DEFAULT_YAW);
  const targetPitchRef = useRef(DEFAULT_PITCH);
  const targetDistRef = useRef(DEFAULT_DISTANCE);

  const yawRef = useRef(DEFAULT_YAW);
  const pitchRef = useRef(DEFAULT_PITCH);
  const distRef = useRef(DEFAULT_DISTANCE);
  const effectiveDistRef = useRef(DEFAULT_DISTANCE);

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
  const raycasterRef = useRef(new THREE.Raycaster());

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
      e.preventDefault();
      targetDistRef.current = THREE.MathUtils.clamp(
        targetDistRef.current + e.deltaY * 0.0022,
        MIN_DISTANCE,
        MAX_DISTANCE,
      );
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
      distRef.current = targetDistRef.current;
      initializedRef.current = true;
    } else {
      const followAlpha = 1 - Math.exp(-10 * dt);
      const orbitAlpha = 1 - Math.exp(-16 * dt);
      smoothedPivotRef.current.lerp(desiredPivot.current, followAlpha);
      yawRef.current += (targetYawRef.current - yawRef.current) * orbitAlpha;
      pitchRef.current += (targetPitchRef.current - pitchRef.current) * orbitAlpha;
      distRef.current += (targetDistRef.current - distRef.current) * orbitAlpha;
    }

    const yaw = yawRef.current;
    const pitch = pitchRef.current;
    const dist = distRef.current;

    // Camera right vector on XZ plane for subtle GTA over-the-shoulder offset.
    rightVec.current.set(Math.cos(yaw), 0, -Math.sin(yaw));

    lookAtVec.current
      .copy(smoothedPivotRef.current)
      .addScaledVector(rightVec.current, SHOULDER_RIGHT_OFFSET);

    const cosPitch = Math.cos(pitch);
    rayDirVec.current
      .set(Math.sin(yaw) * cosPitch, Math.sin(pitch), Math.cos(yaw) * cosPitch)
      .normalize();

    // GTA spring-arm collision: raycast from lookAtVec toward desired camera pos.
    let targetEffectiveDist = dist;
    const colliderRoot = sceneTransient.roomColliderRoot;
    if (colliderRoot) {
      const raycaster = raycasterRef.current;
      raycaster.set(lookAtVec.current, rayDirVec.current);
      raycaster.near = 0.05;
      raycaster.far = dist + COLLISION_PADDING;
      const hits = raycaster.intersectObject(colliderRoot, true);
      if (hits.length > 0) {
        targetEffectiveDist = Math.max(
          MIN_COLLISION_DIST,
          hits[0].distance - COLLISION_PADDING,
        );
      }
    }

    // Snap in fast when blocked, ease out smoothly when clear.
    const distAlpha =
      targetEffectiveDist < effectiveDistRef.current
        ? 1 - Math.exp(-28 * dt)
        : 1 - Math.exp(-8 * dt);
    effectiveDistRef.current +=
      (targetEffectiveDist - effectiveDistRef.current) * distAlpha;

    const finalDist = effectiveDistRef.current;
    camPosVec.current.set(
      THREE.MathUtils.clamp(
        lookAtVec.current.x + rayDirVec.current.x * finalDist,
        -ROOM_LIMIT_XZ,
        ROOM_LIMIT_XZ,
      ),
      THREE.MathUtils.clamp(
        lookAtVec.current.y + rayDirVec.current.y * finalDist,
        FLOOR_MIN_Y,
        CEILING_MAX_Y,
      ),
      THREE.MathUtils.clamp(
        lookAtVec.current.z + rayDirVec.current.z * finalDist,
        -ROOM_LIMIT_XZ,
        ROOM_LIMIT_XZ,
      ),
    );

    camera.position.copy(camPosVec.current);
    camera.lookAt(lookAtVec.current);
  });

  return null;
}
