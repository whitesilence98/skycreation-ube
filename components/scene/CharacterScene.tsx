'use client';

import '@/lib/threeCache';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  EffectComposer,
  DepthOfField,
  Vignette,
  Bloom,
  Noise,
  ToneMapping,
  SMAA,
  HueSaturation,
  BrightnessContrast,
} from '@react-three/postprocessing';
import {
  BlendFunction,
  ToneMappingMode,
  SMAAPreset,
  type DepthOfFieldEffect,
  type HueSaturationEffect,
  type BrightnessContrastEffect,
  type VignetteEffect,
  type BloomEffect,
} from 'postprocessing';
import * as THREE from 'three';
import { createEnvironmentScene, ENV_CONFIG } from '@/components/scene/environments';
import { HeadModel, type SceneHandles } from '@/components/scene/HeadModel';
import { EnbEffect } from '@/components/scene/EnbEffect';
import { ReShadeEffect } from '@/components/scene/ReShadeEffect';
import { GradeEffect } from '@/components/scene/GradeEffect';
import { Room } from '@/components/scene/Room';
import { sceneTransient } from '@/lib/sceneStore';
import { useGymStore } from '@/lib/gymStore';
import type { BackgroundMode } from '@/lib/backgrounds';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { useHdr } from '@/lib/hdrState';
import { inspectHdrHeader, checkHdrDimensions } from '@/lib/hdr';
import { ExposureEffect } from '@/components/scene/ExposureEffect';
import { FrameRateCap } from '@/components/scene/FrameRateCap';
import { GraphicsRuntimeBridge } from '@/components/scene/GraphicsRuntimeBridge';
import { SHADOW_QUALITY_SPEC, useGraphicsSettings } from '@/lib/graphicsSettings';
import { StatsProbe } from '@/components/scene/StatsProbe';
import { isGradeNeutral } from '@/lib/graphics';
import {
  cameraSpherical,
  FRAMING_SPECS,
  goldenRatioOffset,
  resolveTabCameraSpec,
  CAMERA_FOV_DEFAULT,
} from '@/lib/camera';
import { rigDirections } from '@/lib/lighting';
import { useViewState } from '@/lib/viewState';
import { useCharacter, type ToneMappingId } from '@/lib/store';
import { useStudioRigStore } from '@/lib/studioRigStore';
import { usePresetUiStore } from '@/lib/presets/presetUiStore';
import { useScene } from '@/lib/sceneStore';
import { RoomCameraRig } from '@/components/scene/RoomCameraRig';
import { EnvironmentRig } from '@/components/scene/EnvironmentRig';
import { PlaceholderRoom } from '@/components/scene/PlaceholderRoom';
import { RoomCharacterController } from '@/components/scene/RoomCharacterController';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { GlbExportBridge } from '@/lib/exportGlb';
import { PresetCaptureBridge } from '@/components/scene/PresetCaptureBridge';
import { PortraitCaptureBridge } from '@/components/scene/PortraitCaptureBridge';
import { getAnchorWorldPosition, getAnchorWorldY as resolveAnchorWorldY } from '@/lib/scene/anchors';

interface CharacterSceneProps {
  manifest: Mo2Manifest | null;
  /** True once the character's mesh and albedo are both on screen. */
  onAssetsReady?: (ready: boolean) => void;
  /** Pack mode: why the pack cannot draw the head, or null once it can. */
  onIssue?: (issue: string | null) => void;
  /** Route-fixed backdrop. Overrides the persisted `backgroundMode` so a route
   *  can own its stage without writing to the shared session. */
  backgroundModeOverride?: BackgroundMode;
}

/** Camera distance and target height, calibrated for AAA portrait telephoto framing (85mm equivalent). */
const CAM = { y: -0.008, z: 0.72 } as const;
const ORBIT_MOUSE_BUTTONS = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

/** The store's display-transform vocabulary → the composer's enum. Typed as a
 *  total map so adding an id without a mode fails the typecheck. */
const TONE_MAPPING_MODE: Record<ToneMappingId, ToneMappingMode> = {
  neutral: ToneMappingMode.NEUTRAL,
  agx: ToneMappingMode.AGX,
  aces: ToneMappingMode.ACES_FILMIC,
  cineon: ToneMappingMode.CINEON,
};

const FLOOR_Y = -1.476;

/**
 * Camera standoff that fits a vertical span (metres) with margin at a given
 * vertical FOV. The fixed `FRAMING_SPECS.body.standoff` cannot fit head-to-feet
 * at the 22° portrait default: it targets the pelvis, so the toes project to
 * NDC y ≈ -1.6 and are clipped off the bottom edge.
 */
function fitStandoff(spanY: number, fovDeg: number, margin = 1.12): number {
  const half = Math.max(0.05, spanY / 2) * margin;
  return half / Math.tan((fovDeg * Math.PI) / 360);
}

function ViewControls({ packMode }: { packMode: boolean }) {
  const rotateSpeed = useCharacter((s) => s.cameraRotateSpeed);
  const cameraLockMode = useCharacter((s) => s.cameraLockMode);
  const cameraFraming = useCharacter((s) => s.cameraFraming);
  const primaryTab = useCharacter((s) => s.primaryTab);
  const featuresSection = useCharacter((s) => s.featuresSection);
  const makeupSection = useCharacter((s) => s.makeupSection);
  const physiqueSection = useCharacter((s) => s.physiqueSection);
  const equipSlot = useCharacter((s) => s.equipSlot);
  const studioPropsMode = useStudioRigStore((s) => s.editMode);
  const walkMode = useGymStore((s) => s.walkMode);

  const locked = !studioPropsMode && cameraLockMode === 'locked' && cameraFraming === 'auto';
  const spec = locked
    ? resolveTabCameraSpec({
        primaryTab,
        featuresSection,
        makeupSection,
        physiqueSection,
        equipSlot,
        packMode,
      })
    : null;

  return (
    <OrbitControls
      makeDefault
      enabled={!walkMode}
      enablePan={!locked}
      screenSpacePanning
      panSpeed={studioPropsMode ? 0.9 : 0.65}
      enableDamping
      dampingFactor={0.07}
      mouseButtons={ORBIT_MOUSE_BUTTONS}
      rotateSpeed={rotateSpeed}
      zoomSpeed={0.55}
      minDistance={spec ? spec.minDistance : 0.30}
      maxDistance={studioPropsMode ? 4.8 : spec ? spec.maxDistance : 4.5}
      minPolarAngle={locked ? Math.PI / 2 : THREE.MathUtils.degToRad(58)}
      maxPolarAngle={locked ? Math.PI / 2 : THREE.MathUtils.degToRad(95)}
      minAzimuthAngle={spec && spec.minAzimuthDeg !== null ? THREE.MathUtils.degToRad(spec.minAzimuthDeg) : -Infinity}
      maxAzimuthAngle={spec && spec.maxAzimuthDeg !== null ? THREE.MathUtils.degToRad(spec.maxAzimuthDeg) : Infinity}
      target={[0, CAM.y, 0]}
      onChange={(e) => {
        const ctrl = e?.target as OrbitControlsImpl | undefined;
        if (!ctrl) return;
        ctrl.target.x = THREE.MathUtils.clamp(ctrl.target.x, -2.2, 2.2);
        ctrl.target.y = THREE.MathUtils.clamp(ctrl.target.y, FLOOR_Y + 0.25, 1.8);
        ctrl.target.z = THREE.MathUtils.clamp(ctrl.target.z, -2.2, 2.2);
        ctrl.object.position.y = THREE.MathUtils.clamp(ctrl.object.position.y, FLOOR_Y + 0.18, 1.35);
        if (ctrl.object.position.z < -1.0) {
          ctrl.object.position.z = -1.0;
        }
      }}
    />
  );
}

/**
 * Frames the character using AAA cinematic principles:
 * - Dynamic Bone Tracking: Anchors to `NPC Head [Head]` so poses/height never detach focus.
 * - Golden Ratio: Eye line locked at 62% viewport height (Upper Third).
 * - 85mm portrait telephoto compression (22° FOV).
 * - 330px HUD drawer compensation via camera.setViewOffset.
 */
function CameraRig({ bodyFraming, packMode }: { bodyFraming: boolean; packMode: boolean }) {
  const { camera, controls, gl, scene, size } = useThree();
  const hair = useCharacter((s) => s.primaryTab === 'HAIR');
  const primaryTab = useCharacter((s) => s.primaryTab);
  const featuresSection = useCharacter((s) => s.featuresSection);
  const makeupSection = useCharacter((s) => s.makeupSection);
  const physiqueSection = useCharacter((s) => s.physiqueSection);
  const equipSlot = useCharacter((s) => s.equipSlot);
  const cameraLockMode = useCharacter((s) => s.cameraLockMode);
  const cameraFov = useCharacter((s) => s.cameraFov);
  const characterHeight = useCharacter((s) => s.characterHeight);
  const cameraFraming = useCharacter((s) => s.cameraFraming);
  const cameraPoseRequest = useCharacter((s) => s.cameraPoseRequest);

  const moving = useRef(false);
  const goal = useRef(new THREE.Vector3());
  const target = useRef(new THREE.Vector3());
  const lastNonce = useRef<number | null>(null);
  const publishNow = useRef<(() => void) | null>(null);
  /* Bones register after the first render, so the very first framing pass sees
     no `NPC L Toe0 [LToe]` and falls back to a guessed floor height — a body
     shot then clips the feet. Re-fit once the rig actually exists. */
  const [rigVersion, setRigVersion] = useState(0);
  const rigSeen = useRef(false);
  useFrame(() => {
    if (rigSeen.current) return;
    if (scene.getObjectByName('NPC L Toe0 [LToe]')) {
      rigSeen.current = true;
      setRigVersion(1);
    }
  });

  // Sync camera FOV
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      if (camera.fov !== cameraFov) {
        camera.fov = cameraFov;
        camera.updateProjectionMatrix();
      }
    }
  }, [camera, cameraFov]);

  // Viewport Offset for 330px Left HUD Panel
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      const isDesktop = size.width >= 1024;
      const panelWidth = isDesktop ? 330 : 0;
      if (panelWidth > 0) {
        camera.setViewOffset(size.width, size.height, -panelWidth / 2, 0, size.width, size.height);
      } else {
        camera.clearViewOffset();
      }
    }
  }, [camera, size.width, size.height]);

  // Dynamic bone anchor resolution
  const getAnchorWorldY = useCallback(() => resolveAnchorWorldY(scene), [scene]);

  useEffect(() => {
    const anchors = getAnchorWorldY();
    let baseStandoff: number = FRAMING_SPECS.face.standoff;
    let baseTargetY: number = anchors.eyesY - goldenRatioOffset(baseStandoff, cameraFov);
    let defaultYawRad = 0;
    let defaultPitchRad = 0;

    if (cameraFraming === 'auto') {
      if (cameraLockMode === 'locked') {
        const spec = resolveTabCameraSpec({
          primaryTab,
          featuresSection,
          makeupSection,
          physiqueSection,
          equipSlot,
          packMode,
        });
        baseStandoff = spec.standoff * (spec.scaleByHeight ? characterHeight / 1.554 : 1);
        defaultYawRad = THREE.MathUtils.degToRad(spec.yawDeg);
        defaultPitchRad = THREE.MathUtils.degToRad(spec.pitchDeg);
        if (spec.anchor === 'eyes') {
          baseTargetY = anchors.eyesY - goldenRatioOffset(baseStandoff, cameraFov);
        } else if (spec.anchor === 'lips') {
          baseTargetY = anchors.lipsY;
        } else if (spec.anchor === 'jaw') {
          baseTargetY = anchors.jawY;
        } else if (spec.anchor === 'head') {
          baseTargetY = anchors.headY;
        } else if (spec.anchor === 'hands') {
          baseTargetY = anchors.handsY;
        } else if (spec.anchor === 'feet') {
          baseTargetY = anchors.feetY;
        } else {
          baseTargetY = anchors.bodyMidY;
        }
      } else if (bodyFraming) {
        /* Frame head→toe, not the pelvis: a fixed standoff clips the feet. */
        const span = anchors.headY - anchors.feetY + 0.12;
        baseStandoff = fitStandoff(span * (characterHeight / 1.554), cameraFov);
        baseTargetY = (anchors.headY + anchors.feetY) / 2;
      } else if (hair) {
        baseStandoff = FRAMING_SPECS.hair.standoff;
        baseTargetY = anchors.headY;
      } else {
        baseStandoff = FRAMING_SPECS.face.standoff;
        baseTargetY = anchors.eyesY - goldenRatioOffset(baseStandoff, cameraFov);
      }
    } else {
      const spec = (FRAMING_SPECS as any)[cameraFraming] ?? FRAMING_SPECS.face;
      baseStandoff = spec.standoff;
      if (cameraFraming === 'macro') {
        baseTargetY = anchors.eyesY - goldenRatioOffset(baseStandoff, cameraFov);
      } else if (cameraFraming === 'face') {
        baseTargetY = anchors.eyesY - goldenRatioOffset(baseStandoff, cameraFov);
      } else if (cameraFraming === 'hair') {
        baseTargetY = anchors.headY;
      } else if (cameraFraming === 'bust') {
        baseTargetY = anchors.headY - 0.12;
      } else if (cameraFraming === 'mid') {
        baseTargetY = anchors.bodyMidY + 0.15;
      } else if (cameraFraming === 'body') {
        const span = anchors.headY - anchors.feetY + 0.12;
        baseStandoff = fitStandoff(span * (characterHeight / 1.554), cameraFov);
        baseTargetY = (anchors.headY + anchors.feetY) / 2;
      } else {
        baseTargetY = spec.targetY;
      }
    }

    const orbit = controls as OrbitControlsImpl | null;
    const req = cameraPoseRequest;

    if (req && req.nonce !== lastNonce.current) {
      lastNonce.current = req.nonce;
      const current = cameraSpherical(camera.position, orbit?.target ?? new THREE.Vector3(0, baseTargetY, 0));
      // Changing only yaw or pitch must not reset the other angle or wheel zoom.
      const dist = req.distance ?? (req.reset ? baseStandoff : current.distance);
      const tY = req.targetY ?? (req.reset ? baseTargetY : orbit?.target.y ?? baseTargetY);
      const yaw = req.yaw ?? (req.reset ? defaultYawRad : (current.yawDeg * Math.PI) / 180);
      const pitch = req.pitch ?? (req.reset ? defaultPitchRad : (current.pitchDeg * Math.PI) / 180);

      const r = dist;
      const cosPitch = Math.cos(pitch);
      const sinPitch = Math.sin(pitch);
      const x = r * cosPitch * Math.sin(yaw);
      const y = Math.max(FLOOR_Y + 0.14, tY - r * sinPitch);
      const z = r * cosPitch * Math.cos(yaw);

      goal.current.set(x, y, z);
      target.current.set(0, tY, 0);
      moving.current = true;
    } else {
      const cosPitch = Math.cos(defaultPitchRad);
      const sinPitch = Math.sin(defaultPitchRad);
      const x = baseStandoff * cosPitch * Math.sin(defaultYawRad);
      const y = Math.max(FLOOR_Y + 0.14, baseTargetY - baseStandoff * sinPitch);
      const z = baseStandoff * cosPitch * Math.cos(defaultYawRad);
      goal.current.set(x, y, z);
      target.current.set(0, baseTargetY, 0);
      moving.current = true;
    }

    moving.current = true;
  }, [
    hair,
    bodyFraming,
    packMode,
    primaryTab,
    featuresSection,
    makeupSection,
    physiqueSection,
    equipSlot,
    cameraLockMode,
    characterHeight,
    cameraFraming,
    cameraPoseRequest,
    controls,
    camera,
    cameraFov,
    getAnchorWorldY,
    rigVersion,
  ]);

  useEffect(() => {
    const orbit = controls as OrbitControlsImpl | null;
    if (!orbit) return;
    const round3 = (n: number) => Math.round(n * 1000) / 1000;
    (window as unknown as {
      getCamera?: () => unknown;
      setCamera?: (cfg: { position?: [number, number, number]; target?: [number, number, number]; fov?: number }) => void;
    }).getCamera = () => {
      const view = cameraSpherical(camera.position, orbit.target);
      const fov = (camera as THREE.PerspectiveCamera).fov ?? cameraFov;
      const stats = {
        position: [round3(camera.position.x), round3(camera.position.y), round3(camera.position.z)],
        target: [round3(orbit.target.x), round3(orbit.target.y), round3(orbit.target.z)],
        fov: round3(fov),
        yawDeg: Math.round(view.yawDeg),
        pitchDeg: -Math.round(view.pitchDeg),
        distance: round3(view.distance),
      };
      console.log('Camera:', JSON.stringify(stats));
      return stats;
    };
    (window as unknown as {
      setCamera?: (cfg: { position?: [number, number, number]; target?: [number, number, number]; fov?: number }) => void;
    }).setCamera = (cfg) => {
      if (!cfg) return;
      moving.current = false;
      if (cfg.position) camera.position.set(cfg.position[0], cfg.position[1], cfg.position[2]);
      if (cfg.target) orbit.target.set(cfg.target[0], cfg.target[1], cfg.target[2]);
      if (typeof cfg.fov === 'number' && Number.isFinite(cfg.fov)) {
        useCharacter.getState().setCameraFov(cfg.fov);
      }
      orbit.update();
      publish(true);
    };
    let lastPublished = 0;
    let lastAdaptiveDist = camera.position.distanceTo(orbit.target);
    const publish = (force = false) => {
      const now = performance.now();
      if (!force && now - lastPublished < 80) return;
      lastPublished = now;
      const view = cameraSpherical(camera.position, orbit.target);
      const next = { yawDeg: Math.round(view.yawDeg), pitchDeg: -Math.round(view.pitchDeg), distance: Math.round(view.distance * 100) / 100 };
      const old = useViewState.getState();
      if (next.yawDeg !== old.yawDeg || next.pitchDeg !== old.pitchDeg || next.distance !== old.distance) useViewState.setState(next);
    };
    const start = () => { moving.current = false; gl.domElement.style.cursor = 'grabbing'; };
    const end = () => { gl.domElement.style.cursor = 'grab'; publish(true); };
    const change = () => {
      const dist = camera.position.distanceTo(orbit.target);
      const isPropsMode = useStudioRigStore.getState().editMode;
      const isLocked = !isPropsMode && useCharacter.getState().cameraLockMode === 'locked';
      if (isLocked && !moving.current && Math.abs(dist - lastAdaptiveDist) > 0.004) {
        lastAdaptiveDist = dist;
        const anchors = getAnchorWorldY();
        const faceY = anchors.eyesY - goldenRatioOffset(FRAMING_SPECS.face.standoff, cameraFov);
        const t = Math.min(1, Math.max(0, (dist - 1.25) / 2.25));
        const smooth = t * t * (3 - 2 * t);
        const desiredY = THREE.MathUtils.lerp(faceY, anchors.bodyMidY, smooth);
        const dy = desiredY - orbit.target.y;
        if (Math.abs(dy) > 0.0005) {
          orbit.target.y += dy;
          camera.position.y += dy;
        }
      } else {
        lastAdaptiveDist = dist;
      }
      // Clamp pan target to safe stage bounds so the character is never lost
      const xzBound = isPropsMode ? 6.0 : 2.0;
      const minY = FLOOR_Y + 0.08;
      const maxY = isPropsMode ? FLOOR_Y + 4.5 : FLOOR_Y + 2.6;
      const clampedX = THREE.MathUtils.clamp(orbit.target.x, -xzBound, xzBound);
      const clampedY = THREE.MathUtils.clamp(orbit.target.y, minY, maxY);
      const clampedZ = THREE.MathUtils.clamp(orbit.target.z, -xzBound, xzBound);
      if (clampedX !== orbit.target.x || clampedY !== orbit.target.y || clampedZ !== orbit.target.z) {
        camera.position.x += clampedX - orbit.target.x;
        camera.position.y += clampedY - orbit.target.y;
        camera.position.z += clampedZ - orbit.target.z;
        orbit.target.set(clampedX, clampedY, clampedZ);
      }
      publish();
    };
    publishNow.current = () => publish(true);
    gl.domElement.style.cursor = 'grab';
    publish(true);
    orbit.addEventListener('start', start);
    orbit.addEventListener('end', end);
    orbit.addEventListener('change', change);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      const k = e.key.toLowerCase();
      if (k === '1') useCharacter.getState().setCameraFraming('body');
      else if (k === '2') useCharacter.getState().setCameraFraming('bust');
      else if (k === '3') useCharacter.getState().setCameraFraming('face');
      else if (k === '4') useCharacter.getState().setCameraFraming('mid');
      else if (k === 'r') useCharacter.getState().resetCameraView();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      delete (window as unknown as { getCamera?: () => unknown; setCamera?: unknown }).getCamera;
      delete (window as unknown as { setCamera?: unknown }).setCamera;
      orbit.removeEventListener('start', start);
      orbit.removeEventListener('end', end);
      orbit.removeEventListener('change', change);
      publishNow.current = null;
      gl.domElement.style.cursor = '';
    };
  }, [camera, controls, gl, cameraFov, getAnchorWorldY]);
  // Before drei's -1 update: camera and target move together, never fight damping.
  useFrame((_, dt) => {
    if (camera.position.y < FLOOR_Y + 0.14) {
      camera.position.y = FLOOR_Y + 0.14;
    }
    if (!moving.current) return;
    const orbit = controls as OrbitControlsImpl | null;
    const alpha = 1 - Math.exp(-10 * Math.min(dt, 0.1));
    camera.position.lerp(goal.current, alpha);
    orbit?.target.lerp(target.current, alpha);
    if (camera.position.distanceTo(goal.current) < 0.0005 && (!orbit || orbit.target.distanceTo(target.current) < 0.0005)) {
      camera.position.copy(goal.current);
      orbit?.target.copy(target.current);
      moving.current = false;
      // The exact final pose never reaches OrbitControls, so flush it here.
      publishNow.current?.();
    }
    if (!orbit) camera.lookAt(target.current);
  }, -2);
  return null;
}

/** Environment map for specular response, plus focus tracking for the DoF.
 *
 *  `postprocessing`'s `focusDistance` and `focusRange` are **world units**, not
 *  a depth normalised across near..far — the CoC shader subtracts the former
 *  from a true view-space distance and smoothsteps over the latter. So the
 *  focus has to be the camera's actual distance to the face plane, which the
 *  orbit controls let the user change. */
function PipelineRig({
  dof,
  packMode,
}: {
  dof: React.RefObject<DepthOfFieldEffect | null>;
  packMode: boolean;
}) {
  const { gl, scene } = useThree();
  const envMode = useCharacter((s) => s.envMode);
  const envRotation = useCharacter((s) => s.envRotation);
  const envIntensity = useCharacter((s) => s.envIntensity);
  const hdrSource = useHdr(s => s.source);
  const [customReady, setCustomReady] = useState(false);

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    let envTarget: THREE.WebGLRenderTarget | undefined;
    let texture: THREE.DataTexture | undefined;
    let envScene: THREE.Scene | undefined;
    let ready = false;
    try {
      if (hdrSource) {
        inspectHdrHeader(hdrSource.buffer, hdrSource.format);
        const loader = hdrSource.format === 'hdr' ? new HDRLoader() : new EXRLoader();
        texture = loader.createDataTexture(hdrSource.buffer);
        checkHdrDimensions(texture.image.width, texture.image.height);
        texture.mapping = THREE.EquirectangularReflectionMapping;
        envTarget = pmrem.fromEquirectangular(texture);
        ready = true;
        useHdr.setState({ status: 'ready', error: null });
      }
    } catch (error) {
      useHdr.setState({ status: 'error', error: error instanceof Error ? error.message : 'Could not decode this HDRI. Try a standard equirectangular HDR panorama.' });
    } finally {
      texture?.dispose();
    }
    try {
      if (!envTarget) {
        envScene = createEnvironmentScene(envMode);
        envTarget = pmrem.fromScene(envScene, 0.04);
      }
      scene.environment = envTarget.texture;
      setCustomReady(ready);
    } finally {
      pmrem.dispose();
      envScene?.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
        }
      });
    }
    const owned = envTarget;
    return () => {
      if (scene.environment === owned?.texture) scene.environment = null;
      owned?.dispose();
    };
  }, [gl, scene, envMode, hdrSource]);

  useEffect(() => {
    scene.environmentIntensity = (customReady ? 1 : ENV_CONFIG[envMode].baseIntensity) * envIntensity;
  }, [scene, envMode, envIntensity, customReady]);

  useEffect(() => {
    if (!scene.environmentRotation) {
      scene.environmentRotation = new THREE.Euler(0, 0, 0);
    }
    scene.environmentRotation.set(0, THREE.MathUtils.degToRad(envRotation), 0);
  }, [scene, envRotation]);

  // Focus on the active tab's bone anchor when Cam Lock is active, or orbit.target in Free Cam.
  // Smoothly damp focusDistance & focusRange so tab switches rack focus cinematically.
  const focus = useRef(new THREE.Vector3(0, CAM.y, 0.06));
  const smoothFocusDist = useRef<number | null>(null);
  const smoothFocusRange = useRef<number | null>(null);
  useFrame(({ camera, controls }, delta) => {
    const effect = dof.current;
    if (!effect) return;
    const state = useCharacter.getState();
    const orbit = controls as OrbitControlsImpl | null;

    let rangeMult: number;
    if (state.cameraFocusMode === 'manual') {
      smoothFocusDist.current = state.cameraFocusDistance;
      smoothFocusRange.current = Math.max(0.08, 0.24 * state.cameraFocusDistance);
    } else if (state.cameraFocusMode === 'face') {
      const headBone = scene.getObjectByName('NPC Head [Head]');
      if (headBone) {
        headBone.getWorldPosition(focus.current);
      } else {
        focus.current.set(0, CAM.y, 0.06);
      }
      const d = camera.position.distanceTo(focus.current);
      smoothFocusDist.current = d;
      smoothFocusRange.current = Math.max(0.1, 0.24 * d);
    } else if (state.cameraLockMode === 'locked') {
      const spec = resolveTabCameraSpec({
        primaryTab: state.primaryTab,
        featuresSection: state.featuresSection,
        makeupSection: state.makeupSection,
        physiqueSection: state.physiqueSection,
        equipSlot: state.equipSlot,
        packMode,
      });
      getAnchorWorldPosition(scene, spec.anchor, focus.current);
      const d = camera.position.distanceTo(focus.current);
      rangeMult = spec.focusRangeScale ?? (d > 1.2 ? 1.4 : 0.28);
      const targetRange = Math.max(0.12, rangeMult * d);
      if (smoothFocusDist.current === null || smoothFocusRange.current === null) {
        smoothFocusDist.current = d;
        smoothFocusRange.current = targetRange;
      } else {
        const dt = Math.min(delta, 0.05);
        smoothFocusDist.current = THREE.MathUtils.damp(smoothFocusDist.current, d, 10, dt);
        smoothFocusRange.current = THREE.MathUtils.damp(smoothFocusRange.current, targetRange, 10, dt);
      }
    } else {
      if (orbit) focus.current.set(orbit.target.x, orbit.target.y, orbit.target.z + 0.06);
      const d = camera.position.distanceTo(focus.current);
      rangeMult = d > 1.2 ? 1.4 : 0.28;
      smoothFocusDist.current = d;
      smoothFocusRange.current = Math.max(0.12, rangeMult * d);
    }

    effect.cocMaterial.focusDistance = smoothFocusDist.current;
    effect.cocMaterial.focusRange = smoothFocusRange.current;
  });

  return null;
}

function FocusModeRig({
  active,
  baseSaturation,
  baseBloomIntensity,
  baseBloomThreshold,
  baseVignetteOffset,
  baseVignetteDarkness,
  hueRef,
  bcRef,
  vigRef,
  bloomRef,
}: {
  active: boolean;
  baseSaturation: number;
  baseBloomIntensity: number;
  baseBloomThreshold: number;
  baseVignetteOffset: number;
  baseVignetteDarkness: number;
  hueRef: React.RefObject<HueSaturationEffect | null>;
  bcRef: React.RefObject<BrightnessContrastEffect | null>;
  vigRef: React.RefObject<VignetteEffect | null>;
  bloomRef: React.RefObject<BloomEffect | null>;
}) {
  const blend = useRef(active ? 1 : 0);

  useFrame((_, delta) => {
    const target = active ? 1 : 0;
    const dt = Math.min(delta, 0.05);
    blend.current = THREE.MathUtils.damp(blend.current, target, 4.5, dt);
    if (Math.abs(blend.current - target) < 0.002) blend.current = target;
    const t = blend.current;

    if (hueRef.current) {
      hueRef.current.saturation = THREE.MathUtils.lerp(baseSaturation, -0.75, t);
    }
    if (bcRef.current) {
      bcRef.current.brightness = THREE.MathUtils.lerp(0, -0.12, t);
      bcRef.current.contrast = THREE.MathUtils.lerp(0, 0.15, t);
    }
    if (vigRef.current) {
      vigRef.current.offset = THREE.MathUtils.lerp(baseVignetteOffset, 0.22, t);
      vigRef.current.darkness = THREE.MathUtils.lerp(baseVignetteDarkness, 0.78, t);
    }
    if (bloomRef.current) {
      bloomRef.current.intensity = THREE.MathUtils.lerp(baseBloomIntensity, 0.6, t);
      bloomRef.current.luminanceMaterial.threshold = THREE.MathUtils.lerp(baseBloomThreshold, 1.0, t);
    }
  });

  return null;
}

function FocusPlayerOverlay({
  active,
  characterGroupRef,
}: {
  active: boolean;
  characterGroupRef: React.RefObject<THREE.Group | null>;
}) {
  useFrame(({ gl, scene, camera }) => {
    if (!active) return;
    const charGroup = characterGroupRef.current;
    if (!charGroup || !charGroup.visible) return;

    const hidden: THREE.Object3D[] = [];
    for (const child of scene.children) {
      if (child === charGroup || child instanceof THREE.Light) continue;
      if (child.visible) {
        hidden.push(child);
        child.visible = false;
      }
    }

    const prevAutoClear = gl.autoClear;
    const prevBackground = scene.background;
    try {
      scene.background = null;
      gl.autoClear = false;
      gl.clearDepth();
      gl.render(scene, camera);
    } finally {
      for (const obj of hidden) obj.visible = true;
      scene.background = prevBackground;
      gl.autoClear = prevAutoClear;
    }
  }, 2);

  return null;
}

function SceneContent({ manifest, onAssetsReady, onIssue, backgroundModeOverride }: CharacterSceneProps) {
  const onReady = useCallback((_h: SceneHandles) => {}, []);
  const onDirty = useCallback(() => {}, []);
  const dof = useRef<DepthOfFieldEffect>(null);
  const focusHueRef = useRef<HueSaturationEffect>(null);
  const focusBCRef = useRef<BrightnessContrastEffect>(null);
  const focusVigRef = useRef<VignetteEffect>(null);
  const focusBloomRef = useRef<BloomEffect>(null);
  const isPropsMode = useStudioRigStore((s) => s.editMode);
  const isFocusActive = useStudioRigStore((s) => s.focusActive);
  const characterGroupRef = useRef<THREE.Group>(null);
  const enbEnabled = useCharacter((s) => s.enbEnabled);
  const reshadeEnabled = useCharacter((s) => s.reshadeEnabled);
  const reshade = useCharacter((s) => s.reshade);
  const toneMapping = useCharacter((s) => s.toneMapping);
  const exposure = useCharacter(s => s.exposure);
  const fx = useCharacter((s) => s.fx);
  const postFxParams = useCharacter((s) => s.postFxParams);
  const cameraBokehScale = useCharacter((s) => s.cameraBokehScale);
  const grade = useCharacter((s) => s.grade);
  const lighting = useCharacter((s) => s.lighting);
  const dirs = rigDirections(lighting);
  /* Pack mode's outfit runs to y ≈ −1.4, far outside the head framing.
     Both BODY (Physique) and EQUIPMENT (Gear Slots) tabs, as well as PRESET,
     pull back to full-body framing. */
  const primaryTab = useCharacter((s) => s.primaryTab);
  const studioStep = useCharacter((s) => s.studioStep);
  const hasAnyPreset = usePresetUiStore((s) => s.slots.some((slot) => !slot.isEmpty));
  const walkMode = useGymStore((s) => s.walkMode);
  const showCharacterModel = walkMode || studioStep !== 'preset' || hasAnyPreset;
  const bodyFraming = (manifest?.sourceLayout === 'pack' && (primaryTab === 'BODY' || primaryTab === 'EQUIPMENT')) || primaryTab === 'PRESET';
  const backgroundMode = useCharacter((s) => s.backgroundMode);
  const stageMode = backgroundModeOverride ?? backgroundMode;
  const customBackgroundUrl = useCharacter((s) => s.customBackgroundUrl);
  const shadowQuality = useGraphicsSettings((s) => s.shadowQuality);
  const roomPostFx = useGraphicsSettings((s) => s.roomPostFx);
  const shadowSpec = SHADOW_QUALITY_SPEC[shadowQuality];
  const keyLightRef = useRef<THREE.DirectionalLight>(null);

  useEffect(() => {
    const key = keyLightRef.current;
    if (!key) return;
    if (key.shadow.map) {
      key.shadow.map.dispose();
      key.shadow.map = null;
    }
    key.shadow.mapSize.set(shadowSpec.mapSize, shadowSpec.mapSize);
    key.shadow.needsUpdate = true;
  }, [shadowSpec.mapSize, shadowSpec.enabled]);

  const isBody = bodyFraming;
  const packMode = manifest?.sourceLayout === 'pack';
  const roomPlayerPosRef = useRef(new THREE.Vector3());
  const focusModeAllowed = isPropsMode || walkMode;
  const focusActiveInScene = focusModeAllowed && isFocusActive;
  const postFxAllowed = roomPostFx === 'always' || (roomPostFx === 'station' && !walkMode);
  const baseBloomIntensity = postFxAllowed && fx.bloom ? postFxParams.bloomIntensity : 0;
  const baseBloomThreshold = postFxParams.bloomThreshold;
  const baseSaturation = 0;
  const baseVignetteOffset =
    reshadeEnabled && reshade.vignette.enabled ? reshade.vignette.offset : postFxParams.vignetteOffset;
  const baseVignetteDarkness =
    reshadeEnabled && reshade.vignette.enabled
      ? reshade.vignette.darkness
      : postFxAllowed && fx.vignette
        ? postFxParams.vignetteDarkness
        : 0;

  return (
    <>
      <Room id={stageMode} customUrl={customBackgroundUrl} />
      {walkMode ? (
        <>
          <EnvironmentRig />
          <RoomCameraRig followTargetRef={roomPlayerPosRef} />
          <RoomCharacterController
            characterGroupRef={characterGroupRef}
            playerPosRef={roomPlayerPosRef}
            groundY={0}
            halfExtent={stageMode === 'snowberry-hall' ? 10 : 11}
          />
        </>
      ) : (
        <>
          <CameraRig bodyFraming={bodyFraming} packMode={packMode} />
          <PipelineRig dof={dof} packMode={packMode} />
        </>
      )}
      {focusModeAllowed && (
        <>
          <FocusModeRig
            active={focusActiveInScene}
            baseSaturation={baseSaturation}
            baseBloomIntensity={baseBloomIntensity}
            baseBloomThreshold={baseBloomThreshold}
            baseVignetteOffset={baseVignetteOffset}
            baseVignetteDarkness={baseVignetteDarkness}
            hueRef={focusHueRef}
            bcRef={focusBCRef}
            vigRef={focusVigRef}
            bloomRef={focusBloomRef}
          />
          <FocusPlayerOverlay active={focusActiveInScene} characterGroupRef={characterGroupRef} />
        </>
      )}
      <StatsProbe />

      {/* Key from screen-right, fill from screen-left — the reference's cheeks
          measure [168,147,132] (viewer's right) and [130,110,90] (left).

          The ratio is the point. The previous rig was ambient 1.45 plus three
          directionals at 2.0–3.4 plus a 0.9 point light 15 cm from the chin
          (decay 2 makes that ~4× the fill's irradiance), i.e. four sources of
          comparable weight from four directions: a flat, grey, shadowless
          face. This is a real key/fill/rim — one dominant warm key, a weak
          cool fill three stops down, a rim to separate the hair, and a low
          ambient so the shadows keep shape. The environment map carries the
          specular. */}
      {stageMode !== 'blender-preview' && (
        <group name="CharacterStudioLights">
          <ambientLight intensity={0.75 * (1 + grade.ambient / 10)} color="#fff2e6" />
          {/* The key is the one shadow caster. A directional light's shadow camera
              is an orthographic box around its target, calibrated for both tight
              head framing and full-body silhouette framing. */}
          <directionalLight
            ref={keyLightRef}
            position={dirs.key}
            intensity={2.8 * lighting.intensity}
            color={lighting.keyColor}
            castShadow={shadowSpec.enabled}
            shadow-mapSize={[shadowSpec.mapSize, shadowSpec.mapSize]}
            shadow-camera-left={isBody ? -1.1 : -0.55}
            shadow-camera-right={isBody ? 1.1 : 0.55}
            shadow-camera-top={isBody ? 0.95 : 0.75}
            shadow-camera-bottom={isBody ? -1.65 : -0.75}
            shadow-camera-near={0.1}
            shadow-camera-far={isBody ? 6.0 : 3.0}
            shadow-bias={-0.0003}
            shadow-normalBias={0.012}
          />
          <directionalLight position={dirs.fill} intensity={1.35 * lighting.fill * lighting.intensity} color={postFxParams.fillColor} />
          <directionalLight position={dirs.rim} intensity={1.4 * lighting.rim * lighting.intensity} color={postFxParams.rimColor} />
          <directionalLight position={dirs.bounce} intensity={0.85 * lighting.intensity} color={postFxParams.bounceColor} />
        </group>
      )}




      <group ref={characterGroupRef} visible={showCharacterModel}>
        {/* Face key fill attached to character so it moves & turns with her in walk mode */}
        {stageMode !== 'blender-preview' && (
          <pointLight position={[0.05, 0.05, 0.38]} intensity={0.38 * lighting.intensity} color="#ffffff" distance={0} decay={2} />
        )}
        <Suspense fallback={null}>
          <HeadModel
            manifest={manifest}
            onReady={onReady}
            onDirty={onDirty}
            onAssetsReady={onAssetsReady}
            onIssue={onIssue}
          />
        </Suspense>
      </group>

      <GlbExportBridge />
      <PresetCaptureBridge />
      <PortraitCaptureBridge />

      <ViewControls packMode={packMode} />

      {/* Tone mapping happens exactly once, in the composer: three gates
          `renderer.toneMapping` on `currentRenderTarget === null`
          (WebGLPrograms.js), so everything drawn into the composer's target is
          linear and the trailing <ToneMapping> is the only conversion. The
          Canvas's own `toneMapping` option is therefore inert while this is
          mounted — do not "fix" exposure by touching it. */}
      {/* SMAA replaces MSAA when enabled; hair alpha-to-coverage needs MSAA. */}
      <EffectComposer multisampling={postFxAllowed && fx.smaa ? 0 : 4}>
        {/* World units, not normalised depth. `focusDistance`/`focusRange` are
            overwritten every frame by PipelineRig; these are only the values
            used on the first frame. Unmounting is safe: PipelineRig guards on
            a null ref, and the pass order is rebuilt on the next commit. */}
        {postFxAllowed && fx.dof && (
          <DepthOfField ref={dof} focusDistance={walkMode ? 2.85 : CAM.z} focusRange={0.22} bokehScale={cameraBokehScale} height={720} />
        )}
        {/* No N8AO. `n8ao@2.0.1` crashes three 0.187 inside
            `WebGLTextures.setupRenderTarget` — every frame throws and the
            viewport renders black. It was the only reason for
            `enableNormalPass`, so that goes too (it costs a full extra
            normal buffer). The socket/lip contact the AO would have given is
            replaced by the key/fill ratio below. */}
        {((postFxAllowed && fx.bloom) || focusModeAllowed) && (
          <Bloom
            ref={focusBloomRef}
            intensity={baseBloomIntensity}
            luminanceThreshold={baseBloomThreshold}
            luminanceSmoothing={0.18}
            mipmapBlur
            radius={postFxParams.bloomRadius}
          />
        )}
        {focusModeAllowed && (
          <HueSaturation ref={focusHueRef} saturation={baseSaturation} />
        )}
        {focusModeAllowed && <BrightnessContrast ref={focusBCRef} brightness={0} contrast={0} />}
        {/* The grade pass is mounted only when it would change a pixel, so the
            neutral state costs nothing and the default frame is untouched. It
            sits before Vignette so the vignette darkens the graded image, as a
            camera overlay would. */}
        {stageMode !== 'blender-preview' && postFxAllowed && !isGradeNeutral(grade) && <GradeEffect settings={grade} />}
        {stageMode !== 'blender-preview' && ((postFxAllowed && fx.vignette) || (reshadeEnabled && reshade.vignette.enabled) || focusModeAllowed) && (
          <Vignette
            ref={focusVigRef}
            eskil={false}
            offset={baseVignetteOffset}
            darkness={baseVignetteDarkness}
          />
        )}
        {stageMode !== 'blender-preview' && exposure !== 1 && <ExposureEffect exposure={exposure} />}
        <ToneMapping mode={stageMode === 'blender-preview' ? ToneMappingMode.AGX : TONE_MAPPING_MODE[toneMapping]} />
        {/* ENB Palette + Warmth (sRGB post-tonemap) */}
        {stageMode !== 'blender-preview' && enbEnabled && <EnbEffect />}
        {/* ReShade Post-Processing Injector (runs on top of ENB) */}
        {stageMode !== 'blender-preview' && reshadeEnabled && <ReShadeEffect />}
        {/* SMAA runs on clean edges before film grain to prevent false edge noise detection */}
        {postFxAllowed && fx.smaa && <SMAA preset={SMAAPreset.HIGH} />}
        {stageMode !== 'blender-preview' && ((postFxAllowed && fx.grain) || (reshadeEnabled && reshade.grain.enabled)) && (
          <Noise
            premultiply
            blendFunction={BlendFunction.SOFT_LIGHT}
            opacity={reshadeEnabled && reshade.grain.enabled ? reshade.grain.opacity : postFxParams.grainOpacity}
          />
        )}
      </EffectComposer>

    </>
  );
}

function createCustomRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  try {
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    return renderer;
  } catch (err) {
    console.warn('[CharacterScene] Primary WebGL renderer creation failed, attempting fallback...', err);
  }

  try {
    const fallbackRenderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    });
    fallbackRenderer.toneMapping = THREE.NoToneMapping;
    fallbackRenderer.shadowMap.enabled = true;
    fallbackRenderer.shadowMap.type = THREE.PCFShadowMap;
    return fallbackRenderer;
  } catch (fatalErr) {
    console.error('[CharacterScene] Fatal WebGL context creation failure:', fatalErr);
    throw new Error(
      'Could not allocate a WebGL context in your browser. ' +
      'Please check chrome://settings/system (or edge://settings/system) and make sure "Use hardware acceleration when available" is turned ON, then relaunch the browser.'
    );
  }
}

/** Dev-only: no "enter room" UI exists yet, so `0` toggles the placeholder
 *  room on/off for manual verification. Remove once a real room-entry
 *  feature sets `useScene.activeRoomId` itself. */
function DevRoomToggle() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key !== '0') return;
      const { activeRoomId, setActiveRoom } = useScene.getState();
      setActiveRoom(activeRoomId ? null : 'placeholder-room');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  return null;
}

/** Smoothly rotates LYRA toward camera-relative WASD facing in Walk Mode, and returns to 0 on exit. */
function WalkFacingRig({ characterGroupRef }: { characterGroupRef: React.RefObject<THREE.Group | null> }) {
  useFrame((_, delta) => {
    const grp = characterGroupRef.current;
    if (!grp) return;
    const walking = useGymStore.getState().walkMode;
    const targetYaw = walking ? sceneTransient.walkYaw : 0;
    let diff = targetYaw - grp.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const k = 1 - Math.exp(-12 * Math.min(delta, 0.1));
    grp.rotation.y += diff * k;
  });
  return null;
}

export function CharacterScene({ manifest, onAssetsReady, onIssue, backgroundModeOverride }: CharacterSceneProps) {
  return (
    <>
      <DevRoomToggle />
      <Canvas
      frameloop="never"
      dpr={[1, 1.5]}
      /* One shadow-casting key light (see the light block above). This is the
         stand-in for the SSAO pass that cannot run here: without it the nose,
         lip line and eye sockets receive no contact darkening at all, which is
         a large part of why the face reads as an airbrushed mask. PCF soft
         shadows are the default type and are enough at this map size. */
      shadows
      gl={(defaults) => createCustomRenderer(defaults.canvas as HTMLCanvasElement)}
      camera={{ fov: CAMERA_FOV_DEFAULT, near: 0.1, far: 35, position: [0, CAM.y, CAM.z] }}
      onCreated={({ gl }) => {
        gl.outputColorSpace = THREE.SRGBColorSpace;
        /* Matches the studio pool's outer edge, so a frame cleared before the
           backdrop quad draws does not flash black. */
        gl.setClearColor('#121216', 1);
        /* The composer issues several internal renders per frame; with the
           default auto-reset the counters would only describe the last one.
           StatsProbe reads and resets them once per window instead. */
        gl.info.autoReset = false;
      }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <FrameRateCap />
      <GraphicsRuntimeBridge />
      <SceneContent
        manifest={manifest}
        onAssetsReady={onAssetsReady}
        onIssue={onIssue}
        backgroundModeOverride={backgroundModeOverride}
      />
    </Canvas>
    </>
  );
}
