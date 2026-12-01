'use client';

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import type { SceneDefinition } from '@/lib/scenes/types';

/** Character foot level: Skyrim female feet rest at y ≈ -1.476 m. */
export const SCENE_FLOOR_Y = -1.476;

interface SceneStageProps {
  scene: SceneDefinition;
  nearbyHotspotId?: string | null;
  renderOrder?: number;
}

/**
 * Generic GLB stage loader for any `SceneDefinition`.
 * Aligns the authored room floor to `SCENE_FLOOR_Y`, hides occlusion nodes,
 * and renders subtle floor hotspot markers and scene accent lights.
 */
export function SceneStage({
  scene: def,
  nearbyHotspotId = null,
  renderOrder = -100,
}: SceneStageProps) {
  const { scene } = useGLTF(def.glbUrl);
  const room = useMemo(() => scene.clone(true), [scene]);

  useEffect(() => {
    room.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      if (
        def.hiddenNodes.includes(object.name) ||
        def.hiddenNodes.includes(object.parent?.name ?? '')
      ) {
        object.visible = false;
        return;
      }
      object.receiveShadow = true;
      object.castShadow = false;
      object.renderOrder = renderOrder;
      object.frustumCulled = true;
    });
  }, [room, def.hiddenNodes, renderOrder]);

  return (
    <group name={`SceneStage-${def.id}`}>
      <group position={[0, SCENE_FLOOR_Y - def.roomFloorY, 0]}>
        <primitive object={room} />
      </group>

      {def.accentLights?.map((light, idx) => (
        <pointLight
          key={idx}
          position={[
            light.position[0],
            SCENE_FLOOR_Y + light.position[1],
            light.position[2],
          ]}
          color={light.color}
          intensity={light.intensity}
          distance={light.distance}
          decay={2}
        />
      ))}

      {def.hotspots.map((hotspot) => {
        const active = hotspot.id === nearbyHotspotId;
        return (
          <mesh
            key={hotspot.id}
            position={[
              hotspot.position[0],
              SCENE_FLOOR_Y + hotspot.position[1] + 0.008,
              hotspot.position[2],
            ]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[active ? 0.24 : 0.18, active ? 0.29 : 0.22, 32]} />
            <meshBasicMaterial
              color={active ? '#fff8ea' : '#f7e6c4'}
              transparent
              opacity={active ? 0.72 : 0.28}
              depthWrite={false}
            />
          </mesh>
        );
      })}
    </group>
  );
}
