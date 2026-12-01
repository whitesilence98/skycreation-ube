'use client';

import { memo, Suspense, useCallback, useEffect, type RefObject } from 'react';
import * as THREE from 'three';
import { HeadModel, type SceneHandles } from '@/components/scene/HeadModel';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { useCharacter } from '@/lib/store';

interface SceneCharacterProps {
  manifest: Mo2Manifest | null;
  playerGroupRef: RefObject<THREE.Group | null>;
  spawnPosition: [number, number, number];
  spawnYaw: number;
  onAssetsReady?: (ready: boolean) => void;
  onIssue?: (issue: string | null) => void;
}

/**
 * Mounts the live customized character inside a walkable 3D game scene.
 * `HeadModel` sits at local y = 0 so its feet rest on `SCENE_FLOOR_Y = -1.476`.
 */
export const SceneCharacter = memo(function SceneCharacter({
  manifest,
  playerGroupRef,
  spawnPosition,
  spawnYaw,
  onAssetsReady,
  onIssue,
}: SceneCharacterProps) {
  const onReady = useCallback((_h: SceneHandles) => {}, []);
  const onDirty = useCallback(() => {}, []);
  const lightingIntensity = useCharacter((s) => s.lighting.intensity);

  useEffect(() => {
    if (!playerGroupRef.current) return;
    playerGroupRef.current.position.set(spawnPosition[0], 0, spawnPosition[2]);
    playerGroupRef.current.rotation.y = spawnYaw;
  }, [playerGroupRef, spawnPosition, spawnYaw]);

  return (
    <group ref={playerGroupRef} name="scene-player-root">
      <Suspense fallback={null}>
        <HeadModel
          manifest={manifest}
          onReady={onReady}
          onDirty={onDirty}
          onAssetsReady={onAssetsReady}
          onIssue={onIssue}
        />
      </Suspense>
      {/* Subtle face catchlight that travels with the character */}
      <pointLight
        position={[0.05, 0.06, 0.42]}
        intensity={0.28 * lightingIntensity}
        color="#ffffff"
        distance={2.2}
        decay={2}
      />
    </group>
  );
});
