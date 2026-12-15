'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import type CameraControlsImpl from 'camera-controls';
import { sceneTransient } from '@/lib/sceneStore';

/**
 * Room-navigation camera: drei's `<CameraControls>`, active only while a
 * room is open (`useScene.activeRoomId` set — see CharacterScene.tsx's
 * branch). Deliberately generic and separate from `CameraRig`, which stays
 * exclusive to the character-creator studio framing.
 *
 * ponytail: default look-at + a simple box boundary matching
 * PlaceholderRoom's size is the whole feature for now (no room anchors, no
 * per-room bounds). Extend once a real room asset with named anchors exists.
 */
const ROOM_BOUNDARY = new THREE.Box3(
  new THREE.Vector3(-3.5, 0, -3.5),
  new THREE.Vector3(3.5, 2.8, 3.5),
);

/** Eye-ish height above the WASD controller's feet-origin target. */
const FOLLOW_EYE_HEIGHT = 1.5;

export interface RoomCameraRigProps {
  /** World-space position the camera orbits/follows every frame (feet-level, Y added by FOLLOW_EYE_HEIGHT). */
  followTargetRef: React.RefObject<THREE.Vector3>;
}

export function RoomCameraRig({ followTargetRef }: RoomCameraRigProps) {
  const controlsRef = useRef<CameraControlsImpl | null>(null);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    // Over-the-shoulder-ish starting pose behind the player's spawn point.
    controls.setLookAt(0, FOLLOW_EYE_HEIGHT, 3, 0, FOLLOW_EYE_HEIGHT - 0.2, 0, false);
    controls.setBoundary(ROOM_BOUNDARY);
    controls.boundaryEnclosesCamera = true;
    // smoothTime (seconds-to-target) is camera-controls' own critically-damped
    // follow knob — no custom spring/SmoothDamp code needed.
    controls.smoothTime = 0.18;
  }, []);

  // Point the orbit target at the live player position every frame; camera
  // position stays at its current user-controlled spherical offset, so it
  // follows automatically (standard camera-controls "moving target" pattern).
  useFrame(() => {
    const controls = controlsRef.current;
    const target = followTargetRef?.current;
    if (!controls || !target) return;
    controls.setTarget(target.x, target.y + FOLLOW_EYE_HEIGHT, target.z, true);
    // Room publishes its mesh root once it loads (BackgroundStage); picked up
    // here lazily since Suspense means it may not exist on the first frames.
    const colliderRoot = sceneTransient.roomColliderRoot;
    if (colliderRoot && controls.colliderMeshes[0] !== colliderRoot) {
      controls.colliderMeshes = [colliderRoot];
    } else if (!colliderRoot && controls.colliderMeshes.length > 0) {
      controls.colliderMeshes = [];
    }
  });

  return <CameraControls ref={controlsRef} makeDefault minDistance={0.6} maxDistance={6} />;
}
