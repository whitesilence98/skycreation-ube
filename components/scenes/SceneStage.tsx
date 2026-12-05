'use client';

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { useGraphicsSettings } from '@/lib/graphicsSettings';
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
function applyBakedLightingMode(root: THREE.Object3D, enabled: boolean) {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial)) continue;
      if (mat.aoMap) {
        if (mat.userData.__authoredAoIntensity === undefined) {
          mat.userData.__authoredAoIntensity = mat.aoMapIntensity;
        }
        mat.aoMapIntensity = enabled ? mat.userData.__authoredAoIntensity : 0;
      }
      if (mat.lightMap) {
        if (mat.userData.__authoredLightMapIntensity === undefined) {
          mat.userData.__authoredLightMapIntensity = mat.lightMapIntensity;
        }
        mat.lightMapIntensity = enabled ? mat.userData.__authoredLightMapIntensity : 0;
      }
      if (mat.userData.__authoredEnvIntensity === undefined) {
        mat.userData.__authoredEnvIntensity = mat.envMapIntensity;
      }
      mat.envMapIntensity = enabled
        ? mat.userData.__authoredEnvIntensity * 0.7
        : mat.userData.__authoredEnvIntensity;
      mat.needsUpdate = true;
    }
  });
}

function ExtraStage({ stage, bakedLighting }: { stage: SceneExtraStage; bakedLighting: boolean }) {
  const { scene } = useGLTF(stage.url, DRACO_PATH);
  const hidden = useCharacter((s) => s.hiddenStageGroups.includes(stage.group));
  const room = useMemo(() => scene.clone(true), [scene]);

  useEffect(() => {
    applyBakedLightingMode(room, bakedLighting);
  }, [room, bakedLighting]);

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
  const bakedLighting = useGraphicsSettings((s) => s.bakedLighting);
  const room = useMemo(() => scene.clone(true), [scene]);

  useEffect(() => {
    applyBakedLightingMode(room, bakedLighting);
  }, [room, bakedLighting]);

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
        <ExtraStage key={stage.group} stage={stage} bakedLighting={bakedLighting} />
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
