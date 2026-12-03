'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { AnimationId } from '@/lib/animations/authoredAnimation';
import {
  CAMERA_ARM_IN_RATE,
  CAMERA_ARM_OUT_RATE,
  CAMERA_AUTOCENTER_DELAY_MS,
  CAMERA_AUTOCENTER_RATE,
  CAMERA_CEILING_Y_MAX,
  CAMERA_FLOOR_Y_MIN,
  CAMERA_FOCUS_SPEC,
  CAMERA_HYSTERESIS_DEADZONE,
  CAMERA_LOOK_FOLLOW_RATE,
  CAMERA_MIN_ARM_DIST,
  CAMERA_PIVOT_Y,
  CAMERA_POS_FOLLOW_RATE,
  CAMERA_PRESET_ORDER,
  CAMERA_PRESETS,
  CAMERA_SPRINT_FOV_BOOST,
  CAMERA_WALL_PADDING,
  CAMERA_WHISKER_STRENGTH,
  type CameraDistancePreset,
  type SceneCameraHudState,
} from '@/lib/scenes/camera';
import {
  probeSpringArmOcclusion,
  sampleCameraWhiskerNudge,
} from '@/lib/scenes/cameraOcclusion';
import { resolveSceneCollision } from '@/lib/scenes/collider';
import type { SceneDefinition, SceneHotspot } from '@/lib/scenes/types';
import { useCharacter } from '@/lib/store';

export interface SceneInspectTarget {
  cameraOffset: [number, number, number];
  lookAt: [number, number, number];
}

interface SceneWalkControllerProps {
  scene: SceneDefinition;
  playerGroupRef: RefObject<THREE.Group | null>;
  paused: boolean;
  inspectTarget: SceneInspectTarget | null;
  cyclePresetNonce?: number;
  onNearbyChange: (hotspot: SceneHotspot | null) => void;
  onInteract: (hotspot: SceneHotspot) => void;
  onCameraStateChange?: (state: SceneCameraHudState) => void;
}

type LocomotionKey =
  | 'idle'
  | 'forward'
  | 'backward'
  | 'left'
  | 'right'
  | 'forwardleft'
  | 'forwardright'
  | 'backwardleft'
  | 'backwardright';

const LOCOMOTION_CLIPS: Record<'walk' | 'run', Record<LocomotionKey, AnimationId>> = {
  walk: {
    idle: 'mt_idle',
    forward: 'mt_walkforward',
    backward: 'mt_walkbackward',
    left: 'mt_walkleft',
    right: 'mt_walkright',
    forwardleft: 'mt_walkforwardleft',
    forwardright: 'mt_walkforwardright',
    backwardleft: 'mt_walkbackwardleft',
    backwardright: 'mt_walkbackwardright',
  },
  run: {
    idle: 'mt_idle',
    forward: 'mt_runforward',
    backward: 'mt_RunBackward',
    left: 'mt_RunLeft',
    right: 'mt_RunRight',
    forwardleft: 'mt_RunForwardLeft',
    forwardright: 'mt_RunForwardRight',
    backwardleft: 'mt_RunBackwardLeft',
    backwardright: 'mt_RunBackwardRight',
  },
};

function directionKey(fwd: number, strafe: number): LocomotionKey {
  if (!fwd && !strafe) return 'idle';
  if (fwd > 0) return strafe > 0 ? 'forwardright' : strafe < 0 ? 'forwardleft' : 'forward';
  if (fwd < 0) return strafe > 0 ? 'backwardright' : strafe < 0 ? 'backwardleft' : 'backward';
  return strafe > 0 ? 'right' : 'left';
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const _camTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _prevPos = new THREE.Vector3();
const _nextPos = new THREE.Vector3();

/**
 * GTA / RAGE-style third-person exploration controller for walkable Game Scenes:
 * - WASD / Arrow keys move, Shift runs
 * - Right-Click holds Over-the-Shoulder Focus + 8-way directional strafe
 * - 5-ray spring-arm occlusion with fast pull-in and elastic hysteresis
 * - Proactive wall whiskers, lazy auto-center, Close/Medium/Far presets (V),
 *   shoulder swap (C), Look-Behind (B / MMB), Recenter (R), and Pointer Lock (L)
 */
export function SceneWalkController({
  scene,
  playerGroupRef,
  paused,
  inspectTarget,
  cyclePresetNonce = 0,
  onNearbyChange,
  onInteract,
  onCameraStateChange,
}: SceneWalkControllerProps) {
  const { camera, gl } = useThree();
  const keysRef = useRef<Record<string, boolean>>({});
  const camYawRef = useRef<number>(scene.spawn.yaw + Math.PI);
  const camPitchRef = useRef<number>(0.22);
  const presetIndexRef = useRef<number>(1); // 'medium'
  const wheelOffsetRef = useRef<number>(0);
  const wheelOffsetTargetRef = useRef<number>(0);
  const armFractionRef = useRef<number>(1);
  const shoulderTargetRef = useRef<number>(1); // +1 right, -1 left
  const shoulderCurrentRef = useRef<number>(1);
  const focusModeRef = useRef<boolean>(false);
  const lookBehindRef = useRef<boolean>(false);
  const pointerLockedRef = useRef<boolean>(false);
  const wantLockRef = useRef<boolean>(true); // scenes lock pointer by default
  const draggingRef = useRef<boolean>(false);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastLookInputMsRef = useRef<number>(0);

  const smoothCamPosRef = useRef<THREE.Vector3 | null>(null);
  const smoothLookRef = useRef<THREE.Vector3 | null>(null);

  const movingAnimRef = useRef<string>('idle');
  const lastNearbyIdRef = useRef<string | null>(null);
  const nearbyRef = useRef<SceneHotspot | null>(null);
  const lastHudSigRef = useRef<string>('');
  const prevCycleNonceRef = useRef<number>(cyclePresetNonce);

  const emitHudState = () => {
    if (!onCameraStateChange) return;
    const preset: CameraDistancePreset = CAMERA_PRESET_ORDER[presetIndexRef.current] ?? 'medium';
    const focused = focusModeRef.current;
    const pointerLocked = pointerLockedRef.current;
    const shoulder = shoulderTargetRef.current >= 0 ? 'right' : 'left';
    const sig = `${preset}|${focused}|${pointerLocked}|${shoulder}`;
    if (sig === lastHudSigRef.current) return;
    lastHudSigRef.current = sig;
    onCameraStateChange({ preset, focused, pointerLocked, shoulder });
  };

  useEffect(() => {
    camYawRef.current = scene.spawn.yaw + Math.PI;
    camPitchRef.current = 0.22;
    armFractionRef.current = 1;
    smoothCamPosRef.current = null;
    smoothLookRef.current = null;
    movingAnimRef.current = 'idle';
    lastNearbyIdRef.current = null;
    nearbyRef.current = null;
    onNearbyChange(null);
  }, [scene.id, scene.spawn.yaw, onNearbyChange]);

  useEffect(() => {
    if (cyclePresetNonce === prevCycleNonceRef.current) return;
    prevCycleNonceRef.current = cyclePresetNonce;
    presetIndexRef.current = (presetIndexRef.current + 1) % CAMERA_PRESET_ORDER.length;
    wheelOffsetTargetRef.current = 0;
    emitHudState();
  });

  useEffect(() => {
    emitHudState();
  });

  useEffect(() => {
    if (!paused) return;
    draggingRef.current = false;
    focusModeRef.current = false;
    lookBehindRef.current = false;
    if (document.pointerLockElement === gl.domElement) {
      document.exitPointerLock();
    }
  }, [paused, gl]);

  useEffect(() => {
    const dom = gl.domElement;

    const onLockChange = () => {
      const locked = document.pointerLockElement === dom;
      pointerLockedRef.current = locked;
      // User released the pointer (Esc / P): stop auto-locking until they ask again.
      if (!locked && !paused) wantLockRef.current = false;
      emitHudState();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }
      const k = e.key.toLowerCase();
      keysRef.current[k] = true;
      if (wantLockRef.current && !paused && document.pointerLockElement !== dom) {
        dom.requestPointerLock?.();
      }

      if (k === 'e' && !e.repeat && !paused && nearbyRef.current) {
        e.preventDefault();
        onInteract(nearbyRef.current);
        return;
      }
      if (paused || e.repeat) return;

      if (k === 't' && scene.toggleGroup) {
        useCharacter.getState().toggleStageGroup(scene.toggleGroup);
      } else if (k === 'v') {
        presetIndexRef.current = (presetIndexRef.current + 1) % CAMERA_PRESET_ORDER.length;
        wheelOffsetTargetRef.current = 0;
        emitHudState();
      } else if (k === 'c') {
        shoulderTargetRef.current *= -1;
        emitHudState();
      } else if (k === 'b') {
        lookBehindRef.current = true;
        lastLookInputMsRef.current = performance.now();
      } else if (k === 'r') {
        const player = playerGroupRef.current;
        if (player) {
          camYawRef.current = player.rotation.y + Math.PI;
          camPitchRef.current = 0.22;
          wheelOffsetTargetRef.current = 0;
          lastLookInputMsRef.current = performance.now();
        }
      } else if (k === 'l' || k === 'p') {
        if (document.pointerLockElement === dom) {
          wantLockRef.current = false;
          document.exitPointerLock();
        } else {
          wantLockRef.current = true;
          dom.requestPointerLock?.();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current[k] = false;
      if (k === 'b') lookBehindRef.current = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (paused) return;
      if (e.button === 2) {
        focusModeRef.current = true;
        emitHudState();
        return;
      }
      if (e.button === 1) {
        e.preventDefault();
        lookBehindRef.current = true;
        lastLookInputMsRef.current = performance.now();
        return;
      }
      if (wantLockRef.current && !paused && document.pointerLockElement !== dom) {
        dom.requestPointerLock?.();
        return;
      }
      if (document.pointerLockElement !== dom) {
        draggingRef.current = true;
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (paused) return;
      if (document.pointerLockElement === dom) {
        const dx = e.movementX || 0;
        const dy = e.movementY || 0;
        if (dx !== 0 || dy !== 0) {
          camYawRef.current -= dx * 0.0024;
          camPitchRef.current = clamp(camPitchRef.current + dy * 0.0019, -0.22, 0.85);
          lastLookInputMsRef.current = performance.now();
        }
        return;
      }
      if (!draggingRef.current) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      if (dx !== 0 || dy !== 0) {
        camYawRef.current -= dx * 0.0065;
        camPitchRef.current = clamp(camPitchRef.current + dy * 0.0045, -0.22, 0.85);
        lastLookInputMsRef.current = performance.now();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 2 && focusModeRef.current) {
        focusModeRef.current = false;
        emitHudState();
      }
      if (e.button === 1) {
        lookBehindRef.current = false;
      }
      draggingRef.current = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (paused) return;
      wheelOffsetTargetRef.current = clamp(
        wheelOffsetTargetRef.current + e.deltaY * 0.0014,
        -0.45,
        0.65,
      );
    };

    const onBlur = () => {
      draggingRef.current = false;
      focusModeRef.current = false;
      lookBehindRef.current = false;
      keysRef.current = {};
      emitHudState();
    };

    document.addEventListener('pointerlockchange', onLockChange);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      document.removeEventListener('pointerlockchange', onLockChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, paused, onInteract, playerGroupRef, scene.toggleGroup]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    if (inspectTarget) {
      _camTarget.set(
        inspectTarget.cameraOffset[0],
        inspectTarget.cameraOffset[1] - 1.476,
        inspectTarget.cameraOffset[2],
      );
      _lookTarget.set(
        inspectTarget.lookAt[0],
        inspectTarget.lookAt[1] - 1.476,
        inspectTarget.lookAt[2],
      );
      const k = 1 - Math.exp(-8 * dt);
      camera.position.lerp(_camTarget, k);
      camera.lookAt(_lookTarget);
      if (camera instanceof THREE.PerspectiveCamera) {
        const baseFov = CAMERA_PRESETS.medium.fov;
        if (Math.abs(camera.fov - baseFov) > 0.02) {
          camera.fov += (baseFov - camera.fov) * Math.min(1, dt * 6);
          camera.updateProjectionMatrix();
        }
      }
      smoothCamPosRef.current?.copy(camera.position);
      smoothLookRef.current?.copy(_lookTarget);
      return;
    }

    const player = playerGroupRef.current;
    if (!player) return;

    const keys = keysRef.current;
    const forwardInput = !paused
      ? (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0)
      : 0;
    const strafeInput = !paused
      ? (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0)
      : 0;
    const running = !paused && Boolean(keys['shift']);
    const hasInput = forwardInput !== 0 || strafeInput !== 0;
    const focused = !paused && focusModeRef.current;

    const yaw = camYawRef.current;
    const moveX = -Math.sin(yaw) * forwardInput + Math.cos(yaw) * strafeInput;
    const moveZ = -Math.cos(yaw) * forwardInput - Math.sin(yaw) * strafeInput;

    // Locomotion clip driver: 8-way strafe in OTS Focus mode, forward-facing turn in Explore
    const animTag = !hasInput
      ? 'idle'
      : focused
        ? `${running ? 'run' : 'walk'}:${directionKey(forwardInput, strafeInput)}`
        : `${running ? 'run' : 'walk'}:forward`;

    if (animTag !== movingAnimRef.current) {
      movingAnimRef.current = animTag;
      const char = useCharacter.getState();
      if (!hasInput) {
        if (char.animationId !== 'mt_idle' && char.animationId !== 'selfie' && char.animationId !== 'rest') {
          char.setAnimationId('mt_idle');
        }
      } else if (focused) {
        const dir = directionKey(forwardInput, strafeInput);
        char.setAnimationId(LOCOMOTION_CLIPS[running ? 'run' : 'walk'][dir]);
      } else {
        char.setAnimationId(running ? 'mt_runforward' : 'mt_walkforward');
      }
    }

    if (hasInput) {
      const len = Math.hypot(moveX, moveZ) || 1;
      /* Must match each clip's natural stride speed or the feet skate.
         Measured planted-foot ground speed across the 8 walk clips is
         0.92–1.01 m/s and across the 8 run clips 2.86–3.17 m/s, so one
         constant per gait covers every direction. */
      const speed = running ? 3.1 : 1.0;

      _prevPos.copy(player.position);
      _nextPos.set(
        player.position.x + (moveX / len) * speed * dt,
        0,
        player.position.z + (moveZ / len) * speed * dt,
      );

      const resolved = resolveSceneCollision(
        _prevPos,
        _nextPos,
        scene.colliders,
        scene.walkBounds,
        0.24,
      );
      player.position.copy(resolved);

      if (focused) {
        // Face camera forward in Over-the-Shoulder focus mode
        player.rotation.y = lerpAngle(player.rotation.y, yaw + Math.PI, Math.min(1, dt * 16));
      } else {
        const moveDx = resolved.x - _prevPos.x;
        const moveDz = resolved.z - _prevPos.z;
        if (moveDx * moveDx + moveDz * moveDz > 1e-6) {
          const targetYaw = Math.atan2(moveDx, moveDz);
          player.rotation.y = lerpAngle(player.rotation.y, targetYaw, Math.min(1, dt * 12));
        } else {
          const intentYaw = Math.atan2(moveX, moveZ);
          player.rotation.y = lerpAngle(player.rotation.y, intentYaw, Math.min(1, dt * 10));
        }
      }
    } else if (focused) {
      player.rotation.y = lerpAngle(player.rotation.y, yaw + Math.PI, Math.min(1, dt * 14));
    }

    const wallBounds = scene.cameraWallBounds ?? scene.walkBounds;

    // Lazy auto-center + proactive side whiskers (Explore mode only, never fights manual look)
    const lookIdle = performance.now() - lastLookInputMsRef.current > CAMERA_AUTOCENTER_DELAY_MS;
    if (!focused && !lookBehindRef.current && hasInput && lookIdle && !draggingRef.current) {
      const behindYaw = Math.atan2(moveX, moveZ) + Math.PI;
      camYawRef.current = lerpAngle(camYawRef.current, behindYaw, Math.min(1, dt * CAMERA_AUTOCENTER_RATE));

      const whiskerBias = sampleCameraWhiskerNudge(
        player.position.x,
        player.position.z,
        camYawRef.current,
        1.8,
        wallBounds,
      );
      if (Math.abs(whiskerBias) > 0.04) {
        camYawRef.current += whiskerBias * CAMERA_WHISKER_STRENGTH * dt;
      }
    }

    // Smooth preset, zoom offset, and shoulder lateral offset
    const presetKey = CAMERA_PRESET_ORDER[presetIndexRef.current] ?? 'medium';
    const preset = CAMERA_PRESETS[presetKey];
    wheelOffsetRef.current += (wheelOffsetTargetRef.current - wheelOffsetRef.current) * Math.min(1, dt * 10);
    shoulderCurrentRef.current +=
      (shoulderTargetRef.current - shoulderCurrentRef.current) * Math.min(1, dt * 12);

    const activeSpec = focused ? CAMERA_FOCUS_SPEC : preset;
    const desiredDist = clamp(
      activeSpec.dist + (focused ? 0 : wheelOffsetRef.current),
      CAMERA_MIN_ARM_DIST,
      3.4,
    );
    const activeYaw = lookBehindRef.current ? camYawRef.current + Math.PI : camYawRef.current;

    const horizDist = desiredDist * Math.cos(camPitchRef.current);
    const vertOffset = desiredDist * Math.sin(camPitchRef.current);

    const rightX = Math.cos(activeYaw) * shoulderCurrentRef.current;
    const rightZ = -Math.sin(activeYaw) * shoulderCurrentRef.current;
    const pivotX = player.position.x + rightX * activeSpec.shoulder;
    const pivotZ = player.position.z + rightZ * activeSpec.shoulder;

    const wantX = pivotX + Math.sin(activeYaw) * horizDist;
    const wantY = clamp(
      CAMERA_PIVOT_Y + activeSpec.heightBias + vertOffset,
      CAMERA_FLOOR_Y_MIN,
      CAMERA_CEILING_Y_MAX,
    );
    const wantZ = pivotZ + Math.cos(activeYaw) * horizDist;

    // 5-ray spring-arm occlusion + asymmetric hysteresis (fast pull-in, elastic recovery)
    const freeFraction = probeSpringArmOcclusion(
      pivotX,
      CAMERA_PIVOT_Y,
      pivotZ,
      wantX,
      wantY,
      wantZ,
      wallBounds,
      scene.colliders,
      { includeColliders: true },
    );

    const padFrac = CAMERA_WALL_PADDING / Math.max(desiredDist, 1e-3);
    const minFrac = CAMERA_MIN_ARM_DIST / Math.max(desiredDist, 1e-3);
    const targetArm = clamp(freeFraction - (freeFraction < 1 ? padFrac : 0), minFrac, 1);

    if (targetArm < armFractionRef.current) {
      const pullK = 1 - Math.exp(-CAMERA_ARM_IN_RATE * dt);
      armFractionRef.current += (targetArm - armFractionRef.current) * pullK;
    } else if (targetArm > armFractionRef.current + CAMERA_HYSTERESIS_DEADZONE) {
      const recoverK = 1 - Math.exp(-CAMERA_ARM_OUT_RATE * dt);
      armFractionRef.current += (targetArm - armFractionRef.current) * recoverK;
    }

    const arm = clamp(armFractionRef.current, minFrac, 1);
    _camTarget.set(
      pivotX + (wantX - pivotX) * arm,
      clamp(CAMERA_PIVOT_Y + (wantY - CAMERA_PIVOT_Y) * arm, CAMERA_FLOOR_Y_MIN, CAMERA_CEILING_Y_MAX),
      pivotZ + (wantZ - pivotZ) * arm,
    );
    _lookTarget.set(pivotX, CAMERA_PIVOT_Y + (focused ? 0.04 : 0), pivotZ);

    if (!smoothCamPosRef.current) smoothCamPosRef.current = _camTarget.clone();
    if (!smoothLookRef.current) smoothLookRef.current = _lookTarget.clone();

    const posK = 1 - Math.exp(-CAMERA_POS_FOLLOW_RATE * dt);
    const lookK = 1 - Math.exp(-CAMERA_LOOK_FOLLOW_RATE * dt);
    smoothCamPosRef.current.lerp(_camTarget, posK);
    smoothLookRef.current.lerp(_lookTarget, lookK);

    camera.position.copy(smoothCamPosRef.current);
    camera.lookAt(smoothLookRef.current);

    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = activeSpec.fov + (running && hasInput && !focused ? CAMERA_SPRINT_FOV_BOOST : 0);
      if (Math.abs(camera.fov - targetFov) > 0.02) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }
    }

    // Hotspot proximity scan
    let best: SceneHotspot | null = null;
    let bestDistSq = Infinity;
    for (const hotspot of scene.hotspots) {
      const dx = hotspot.position[0] - player.position.x;
      const dz = hotspot.position[2] - player.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= hotspot.radius * hotspot.radius && d2 < bestDistSq) {
        bestDistSq = d2;
        best = hotspot;
      }
    }

    const bestId = best?.id ?? null;
    if (bestId !== lastNearbyIdRef.current) {
      lastNearbyIdRef.current = bestId;
      nearbyRef.current = best;
      onNearbyChange(best);
    }
  });

  return null;
}
