'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import type { SceneDefinition, SceneExtraStage } from '@/lib/scenes/types';
import { useCharacter } from '@/lib/store';

/** Character foot level: Skyrim female feet rest at y \u2248 -1.476 m. */
export const SCENE_FLOOR_Y = -1.476;

/* Draco decoder is vendored into `public/draco`, so a scene never depends on
   gstatic.com being reachable. */
const DRACO_PATH = '/draco/';

interface SceneStageProps {
  scene: SceneDefinition;
  nearbyHotspotId?: string | null;
  renderOrder?: number;
}

/**
 * One extra GLB stage (ceilings, interactables). Each instance calls `useGLTF`
 * exactly once, which is why this is a component instead of a `.map` in the
 * parent: hook order has to stay fixed regardless of how many stages a scene has.
 */
function ExtraStage({ stage }: { stage: SceneExtraStage }) {
  const { scene } = useGLTF(stage.url, DRACO_PATH);
  const hidden = useCharacter((s) => s.hiddenStageGroups.includes(stage.group));
  const room = useMemo(() => scene.clone(true), [scene]);

  return (
    <group name={stage.group} visible={!hidden}>
      <group position={[0, SCENE_FLOOR_Y - (stage.floorY ?? 0), 0]}>
        <primitive object={room} />
      </group>
    </group>
  );
}

/**
 * Generic GLB stage loader for any `SceneDefinition`.
 * Aligns the authored room floor to `SCENE_FLOOR_Y`, hides occlusion nodes,
 * mounts extra stages, and renders subtle floor hotspot markers and accent lights.
 */
export function SceneStage({
  scene: def,
  nearbyHotspotId = null,
  renderOrder = -100,
}: SceneStageProps) {
  const { scene } = useGLTF(def.glbUrl, DRACO_PATH);
  const room = useMemo(() => scene.clone(true), [scene]);

  useMemo(() => {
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

      {def.extraStages?.map((stage) => (
        <ExtraStage key={stage.group} stage={stage} />
      ))}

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
