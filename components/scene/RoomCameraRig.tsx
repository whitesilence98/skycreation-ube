'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CameraControls } from '@react-three/drei';
import type CameraControlsImpl from 'camera-controls';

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

export function RoomCameraRig() {
  const controlsRef = useRef<CameraControlsImpl | null>(null);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    // Fly to a default "stand in the middle of the room, look at the far wall" pose.
    controls.setLookAt(0, 1.6, 4, 0, 1.2, 0, true);
    controls.setBoundary(ROOM_BOUNDARY);
    controls.boundaryEnclosesCamera = true;
  }, []);

  return <CameraControls ref={controlsRef} makeDefault minDistance={0.5} maxDistance={6} />;
}
