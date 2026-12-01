'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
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
  onNearbyChange: (hotspot: SceneHotspot | null) => void;
  onInteract: (hotspot: SceneHotspot) => void;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

const _camTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _prevPos = new THREE.Vector3();
const _nextPos = new THREE.Vector3();

/**
 * Third-person exploration controller for walkable Game Scenes:
 * - WASD / Arrow keys move, Shift runs
 * - Pointer drag orbits camera yaw & pitch, scroll wheel adjusts distance
 * - Drives XP32 locomotion clips (`mt_walkforward` / `mt_runforward` / `mt_idle`)
 * - Resolves scene bounds + AABB furniture colliders and detects hotspot proximity
 */
export function SceneWalkController({
  scene,
  playerGroupRef,
  paused,
  inspectTarget,
  onNearbyChange,
  onInteract,
}: SceneWalkControllerProps) {
  const { camera, gl } = useThree();
  const keysRef = useRef<Record<string, boolean>>({});
  const camYawRef = useRef<number>(scene.spawn.yaw + Math.PI);
  const camPitchRef = useRef<number>(0.24);
  const camDistRef = useRef<number>(2.45);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const movingAnimRef = useRef<'idle' | 'walk' | 'run'>('idle');
  const lastNearbyIdRef = useRef<string | null>(null);
  const nearbyRef = useRef<SceneHotspot | null>(null);

  useEffect(() => {
    camYawRef.current = scene.spawn.yaw + Math.PI;
    movingAnimRef.current = 'idle';
    lastNearbyIdRef.current = null;
    nearbyRef.current = null;
    onNearbyChange(null);
  }, [scene.id, scene.spawn.yaw, onNearbyChange]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }
      const k = e.key.toLowerCase();
      keysRef.current[k] = true;

      if (k === 'e' && !e.repeat && !paused && nearbyRef.current) {
        e.preventDefault();
        onInteract(nearbyRef.current);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };

    const dom = gl.domElement;
    const onPointerDown = (e: PointerEvent) => {
      if (paused) return;
      draggingRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current || paused) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      camYawRef.current -= dx * 0.0065;
      camPitchRef.current = Math.max(-0.15, Math.min(0.85, camPitchRef.current + dy * 0.0045));
    };
    const onPointerUp = () => {
      draggingRef.current = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (paused) return;
      camDistRef.current = Math.max(1.35, Math.min(4.6, camDistRef.current + e.deltaY * 0.0018));
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [gl, paused, onInteract]);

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
      camera.position.lerp(_camTarget, Math.min(1, dt * 5));
      camera.lookAt(_lookTarget);
      return;
    }

    const player = playerGroupRef.current;
    if (!player) return;

    const keys = keysRef.current;
    const forwardInput =
      !paused
        ? (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0)
        : 0;
    const strafeInput =
      !paused
        ? (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0)
        : 0;
    const running = !paused && Boolean(keys['shift']);
    const hasInput = forwardInput !== 0 || strafeInput !== 0;

    const nextState: 'idle' | 'walk' | 'run' = hasInput ? (running ? 'run' : 'walk') : 'idle';
    if (nextState !== movingAnimRef.current) {
      movingAnimRef.current = nextState;
      const char = useCharacter.getState();
      if (nextState === 'run') char.setAnimationId('mt_runforward');
      else if (nextState === 'walk') char.setAnimationId('mt_walkforward');
      else if (char.animationId === 'mt_runforward' || char.animationId === 'mt_walkforward') {
        char.setAnimationId('mt_idle');
      }
    }

    if (hasInput) {
      const yaw = camYawRef.current;
      const moveX = -Math.sin(yaw) * forwardInput + Math.cos(yaw) * strafeInput;
      const moveZ = -Math.cos(yaw) * forwardInput - Math.sin(yaw) * strafeInput;
      const len = Math.hypot(moveX, moveZ) || 1;
      const speed = running ? 3.1 : 1.5;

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

    // Smooth 3rd-person orbit camera centered on character's upper torso (y ≈ -0.32m)
    const dist = camDistRef.current;
    const horizDist = dist * Math.cos(camPitchRef.current);
    const vertOffset = dist * Math.sin(camPitchRef.current);
    _lookTarget.set(player.position.x, -0.32, player.position.z);
    _camTarget.set(
      player.position.x + Math.sin(camYawRef.current) * horizDist,
      -0.2 + vertOffset,
      player.position.z + Math.cos(camYawRef.current) * horizDist,
    );
    camera.position.lerp(_camTarget, Math.min(1, dt * 8));
    camera.lookAt(_lookTarget);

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
