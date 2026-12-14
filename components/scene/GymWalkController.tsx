'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { CapsuleCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { sceneTransient } from '@/lib/sceneStore';
import { useDialogueStore } from '@/lib/dialogue/dialogueStore';

export interface GymWalkControllerProps {
  enabled: boolean;
  spawnPosition?: [number, number, number];
  onPositionChange?: (pos: [number, number, number]) => void;
}

interface MovementKeys {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
}

const CAPSULE_RADIUS = 0.3;
const CAPSULE_HALF_HEIGHT = 0.55;
const WALK_SPEED = 2.4;
const SPRINT_SPEED = 4.6;
const VELOCITY_SMOOTHING = 14;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function GymWalkController({
  enabled,
  spawnPosition = [0, 0, 0],
  onPositionChange,
}: GymWalkControllerProps) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const onPositionChangeRef = useRef(onPositionChange);
  const { camera } = useThree();
  const fwdRef = useRef(new THREE.Vector3());
  const rightRef = useRef(new THREE.Vector3());
  const keysRef = useRef<MovementKeys>({
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
  });

  useEffect(() => {
    onPositionChangeRef.current = onPositionChange;
  }, [onPositionChange]);

  useEffect(() => {
    if (!enabled) {
      keysRef.current.forward = false;
      keysRef.current.backward = false;
      keysRef.current.left = false;
      keysRef.current.right = false;
      keysRef.current.sprint = false;
      return;
    }

    const updateKey = (code: string, pressed: boolean) => {
      const keys = keysRef.current;
      switch (code) {
        case 'KeyW':
        case 'ArrowUp':
          keys.forward = pressed;
          break;
        case 'KeyS':
        case 'ArrowDown':
          keys.backward = pressed;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          keys.left = pressed;
          break;
        case 'KeyD':
        case 'ArrowRight':
          keys.right = pressed;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          keys.sprint = pressed;
          break;
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      updateKey(event.code, true);
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      updateKey(event.code, false);
    };

    const handleBlur = () => {
      const keys = keysRef.current;
      keys.forward = false;
      keys.backward = false;
      keys.left = false;
      keys.right = false;
      keys.sprint = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [enabled]);

  useFrame((_, delta) => {
    const body = bodyRef.current;
    if (!enabled || !body) return;

    // Pause WASD movement while NPC dialogue is active
    const dialogueOpen = useDialogueStore.getState().active;
    const keys = keysRef.current;
    const inputForward = dialogueOpen ? 0 : (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
    const inputRight = dialogueOpen ? 0 : (keys.right ? 1 : 0) - (keys.left ? 1 : 0);

    // Camera-relative horizontal forward & right vectors
    const fwd = fwdRef.current;
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    else fwd.normalize();

    const right = rightRef.current;
    right.set(-fwd.z, 0, fwd.x).normalize();

    let moveX = fwd.x * inputForward + right.x * inputRight;
    let moveZ = fwd.z * inputForward + right.z * inputRight;

    const len = Math.hypot(moveX, moveZ);
    if (len > 0) {
      moveX /= len;
      moveZ /= len;
    }

    const speed = keys.sprint ? SPRINT_SPEED : WALK_SPEED;
    const targetVx = moveX * speed;
    const targetVz = moveZ * speed;

    const currentVel = body.linvel();
    const dt = Math.min(delta, 0.1);
    const alpha = 1 - Math.exp(-VELOCITY_SMOOTHING * dt);
    const nextVx = currentVel.x + (targetVx - currentVel.x) * alpha;
    const nextVz = currentVel.z + (targetVz - currentVel.z) * alpha;

    body.setLinvel({ x: nextVx, y: currentVel.y, z: nextVz }, true);

    if (len > 0.05) {
      sceneTransient.walkYaw = Math.atan2(moveX, moveZ);
      sceneTransient.locomotion = keys.sprint ? 'run' : 'walk';
    } else {
      sceneTransient.locomotion = 'idle';
    }

    const pos = body.translation();
    onPositionChangeRef.current?.([pos.x, pos.y, pos.z]);
  });

  return (
    <RigidBody
      ref={bodyRef}
      type="dynamic"
      colliders={false}
      position={spawnPosition}
      enabledRotations={[false, false, false]}
      friction={0}
      name="gym-walk-controller"
    >
      <CapsuleCollider
        args={[CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS]}
        position={[0, CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS, 0]}
      />
    </RigidBody>
  );
}
