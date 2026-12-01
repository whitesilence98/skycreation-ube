'use client';

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';

const ROOM_URL = '/assets/rooms/geisha_room.glb';

/** Character foot level: Skyrim female feet rest at y ≈ -1.476 m. */
const FLOOR_Y = -1.476;
/** The Blender room floor sits at z = 0.019 m (Z-up), so y = 0.019 after conversion. */
const ROOM_FLOOR_Y = 0.019;

/** Walls between the camera and the character, plus the room's own camera.
 *  The room is already the right way round: Blender's `-Y` front wall lands at
 *  three's `+Z`, behind the camera, and the shoji windows at `-Z` sit behind the
 *  character. Only the ceiling and front wall are dropped so an orbit-out past
 *  the room shell, or a high angle, does not look into a closed box. */
const HIDDEN = ['Wall_Front_Wood', 'Geisha_Ceiling', 'Geisha_Main_Cam'];

/**
 * GeishaRoomStage
 *
 * Room shell exported from `geisha_room_scene.blend`, dropped so its floor
 * matches the character's floor.
 *
 * No collision, no lights: the room is a backdrop. Lighting comes from
 * `CharacterScene`, so the character keeps the same key/fill/rim as the studio.
 */
export function GeishaRoomStage({ renderOrder = -100 }: { renderOrder?: number }) {
  const { scene } = useGLTF(ROOM_URL);
  const room = useMemo(() => scene.clone(true), [scene]);

  useEffect(() => {
    room.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      if (HIDDEN.includes(object.name) || HIDDEN.includes(object.parent?.name ?? '')) {
        object.visible = false;
        return;
      }
      object.receiveShadow = true;
      object.castShadow = false;
      object.renderOrder = renderOrder;
      object.frustumCulled = true;
    });
  }, [room, renderOrder]);

  return (
    <group name="GeishaRoomStage" position={[0, FLOOR_Y - ROOM_FLOOR_Y, 0]}>
      <primitive object={room} />
    </group>
  );
}
