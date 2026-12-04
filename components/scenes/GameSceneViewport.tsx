'use client';

import { useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import {
  Bloom,
  EffectComposer,
  Noise,
  SMAA,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { BlendFunction, SMAAPreset, ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { EnvironmentRig } from '@/components/scene/EnvironmentRig';
import { EnbReshadeEffect } from '@/components/scene/EnbReshadeEffect';
import { ExposureEffect } from '@/components/scene/ExposureEffect';
import { FrameRateCap } from '@/components/scene/FrameRateCap';
import { GradeEffect } from '@/components/scene/GradeEffect';
import { GraphicsRuntimeBridge } from '@/components/scene/GraphicsRuntimeBridge';
import { StatsProbe } from '@/components/scene/StatsProbe';
import { SceneCharacter } from '@/components/scenes/SceneCharacter';
import { NpcActor } from '@/components/scenes/NpcActor';
import { SceneStage } from '@/components/scenes/SceneStage';
import {
  SceneWalkController,
  type SceneInspectTarget,
} from '@/components/scenes/SceneWalkController';
import { GlbExportBridge } from '@/lib/exportGlb';
import { isGradeNeutral } from '@/lib/graphics';
import { SHADOW_QUALITY_SPEC, useGraphicsSettings } from '@/lib/graphicsSettings';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { rigDirections } from '@/lib/lighting';
import type { SceneCameraHudState } from '@/lib/scenes/camera';
import { CAMERA_PRESETS } from '@/lib/scenes/camera';
import type { SceneDefinition, SceneHotspot } from '@/lib/scenes/types';
import { useCharacter, type ToneMappingId } from '@/lib/store';

const TONE_MAPPING_MODE: Record<ToneMappingId, ToneMappingMode> = {
  neutral: ToneMappingMode.NEUTRAL,
  agx: ToneMappingMode.AGX,
  aces: ToneMappingMode.ACES_FILMIC,
  cineon: ToneMappingMode.CINEON,
};

interface GameSceneViewportProps {
  scene: SceneDefinition;
  manifest: Mo2Manifest | null;
  paused: boolean;
  nearbyHotspot: SceneHotspot | null;
  inspectTarget: SceneInspectTarget | null;
  cyclePresetNonce?: number;
  onNearbyChange: (hotspot: SceneHotspot | null) => void;
  onInteract: (hotspot: SceneHotspot) => void;
  onCameraStateChange?: (state: SceneCameraHudState) => void;
  onAssetsReady?: (ready: boolean) => void;
  onIssue?: (issue: string | null) => void;
}

function SceneWorld({
  scene,
  manifest,
  paused,
  nearbyHotspot,
  inspectTarget,
  cyclePresetNonce,
  onNearbyChange,
  onInteract,
  onCameraStateChange,
  onAssetsReady,
  onIssue,
}: GameSceneViewportProps) {
  const playerGroupRef = useRef<THREE.Group | null>(null);
  const lighting = useCharacter((s) => s.lighting);
  const fx = useCharacter((s) => s.fx);
  const grade = useCharacter((s) => s.grade);
  const enbEnabled = useCharacter((s) => s.enbEnabled);
  const enbPreset = useCharacter((s) => s.enbPreset);
  const exposure = useCharacter((s) => s.exposure);
  const toneMapping = useCharacter((s) => s.toneMapping);
  const shadowQuality = useGraphicsSettings((s) => s.shadowQuality);
  const shadowSpec = SHADOW_QUALITY_SPEC[shadowQuality];
  const dirs = rigDirections(lighting);

  return (
    <>
      <EnvironmentRig />
      <StatsProbe priority={0} />

      <ambientLight intensity={0.72 * (1 + grade.ambient / 10)} color="#fff2e6" />
      <directionalLight
        position={dirs.key}
        intensity={2.4 * lighting.intensity}
        color={lighting.keyColor}
        castShadow={shadowSpec.enabled}
        shadow-mapSize={[shadowSpec.mapSize, shadowSpec.mapSize]}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
        shadow-camera-near={0.2}
        shadow-camera-far={16}
        shadow-bias={-0.0004}
        shadow-normalBias={0.015}
      />
      <directionalLight
        position={dirs.fill}
        intensity={1.15 * lighting.fill * lighting.intensity}
        color="#dce6f2"
      />
      <directionalLight
        position={dirs.rim}
        intensity={1.25 * lighting.rim * lighting.intensity}
        color="#f0dfbe"
      />

      <SceneStage key={scene.id} scene={scene} nearbyHotspotId={nearbyHotspot?.id ?? null} />

      <SceneCharacter
        manifest={manifest}
        playerGroupRef={playerGroupRef}
        spawnPosition={scene.spawn.position}
        spawnYaw={scene.spawn.yaw}
        onAssetsReady={onAssetsReady}
        onIssue={onIssue}
      />

      <SceneWalkController
        scene={scene}
        playerGroupRef={playerGroupRef}
        paused={paused}
        inspectTarget={inspectTarget}
        cyclePresetNonce={cyclePresetNonce}
        onNearbyChange={onNearbyChange}
        onInteract={onInteract}
        onCameraStateChange={onCameraStateChange}
      />

      {scene.npcSpawn && (
        <NpcActor
          playerGroupRef={playerGroupRef}
          position={scene.npcSpawn.position}
          yaw={scene.npcSpawn.yaw}
        />
      )}

      <GlbExportBridge />

      <EffectComposer multisampling={fx.smaa ? 0 : 4}>
        {fx.bloom && (
          <Bloom
            intensity={0.18}
            luminanceThreshold={0.9}
            luminanceSmoothing={0.18}
            mipmapBlur
            radius={0.45}
          />
        )}
        {enbEnabled && <EnbReshadeEffect mode={enbPreset} />}
        {!isGradeNeutral(grade) && <GradeEffect settings={grade} />}
        {fx.vignette && <Vignette eskil={false} offset={0.34} darkness={0.46} />}
        {exposure !== 1 && <ExposureEffect exposure={exposure} />}
        <ToneMapping mode={TONE_MAPPING_MODE[toneMapping]} />
        {fx.smaa && <SMAA preset={SMAAPreset.HIGH} />}
        {fx.grain && <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.04} />}
      </EffectComposer>
    </>
  );
}

export function GameSceneViewport(props: GameSceneViewportProps) {
  return (
    <Canvas
      frameloop="never"
      dpr={[1, 1.5]}
      shadows
      camera={{
        fov: CAMERA_PRESETS.medium.fov,
        near: 0.1,
        // 500, not 45: the `club` cell owns a 403 m sky sphere and four 182 m
        // painted backdrops. At 45 they are clipped away and the cell reads as a
        // void. near 0.1 / far 500 still gives ~2 mm depth precision at 3 m.
        far: 500,
        position: [
          props.scene.spawn.position[0],
          0.3,
          props.scene.spawn.position[2] + CAMERA_PRESETS.medium.dist,
        ],
      }}
      onContextMenu={(e) => e.preventDefault()}
      onCreated={({ gl }) => {
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.setClearColor('#121216', 1);
        gl.info.autoReset = false;
      }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <FrameRateCap />
      <GraphicsRuntimeBridge />
      <SceneWorld {...props} />
    </Canvas>
  );
}
