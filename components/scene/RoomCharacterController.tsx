'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useCharacter } from '@/lib/store';
import { useGymStore } from '@/lib/gymStore';
import { useStudioRigStore } from '@/lib/studioRigStore';
import { useDialogueStore } from '@/lib/dialogue/dialogueStore';
import { sceneTransient, useInteractPrompt } from '@/lib/sceneStore';
import type { GlbAnimationCategory, GlbAnimationMeta } from '@/lib/animations/authoredAnimation';
import { SVFI_BASE_IDLE_ID } from '@/lib/animations/idleFidget';

/** Matches LYRA's rest-pose foot level (-1.5545m) so feet sit on y = 0. */
const CHARACTER_GROUND_Y = 1.5545;
const ROOM_HALF_EXTENT = 3.1;
const WALK_SPEED = 1.4;
const RUN_SPEED = 3.4;
/** Distance (room units, same as ROOM_HALF_EXTENT) within which "Press E to
 *  Customize" shows and E actually opens the Hub. */
const INTERACT_RADIUS = 1.5;

type LocomotionState = 'idle' | 'walk' | 'run';

function pickClipForCategory(
  clips: GlbAnimationMeta[],
  preferred: GlbAnimationCategory[],
): string | null {
  for (const cat of preferred) {
    if (cat === 'Idle') {
      const svfiBase = clips.find((c) => c.id === SVFI_BASE_IDLE_ID);
      if (svfiBase) return svfiBase.id;
    }
    const match = clips.find((c) => c.category === cat);
    if (match) return match.id;
  }
  return null;
}

export interface RoomCharacterControllerProps {
  /** Ref to the already-mounted character `<group>` so room mode never unmounts/reloads HeadModel. */
  characterGroupRef: React.RefObject<THREE.Group | null>;
  /** Shared world-space position ref updated every frame for RoomCameraRig. */
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  /** World Y offset for characterGroupRef so feet sit on the active room floor (0 for Studio/Gym). */
  groundY?: number;
  /** Walkable half-extent in meters from room center (default 4.7m for Studio). */
  halfExtent?: number;
}

export function RoomCharacterController({
  characterGroupRef,
  playerPosRef,
  groundY = 0,
  halfExtent = 4.7,
}: RoomCharacterControllerProps) {
  const { camera } = useThree();
  const keysRef = useRef({
    forward: false,
    backward: false,
    left: false,
    right: false,
    shift: false,
  });
  const yawRef = useRef(0);
  const locoRef = useRef<LocomotionState | null>(null);
  const forwardVec = useRef(new THREE.Vector3());
  const rightVec = useRef(new THREE.Vector3());
  const moveVec = useRef(new THREE.Vector3());
  const upVec = useRef(new THREE.Vector3(0, 1, 0));

  // Snapshot and restore the user's studio animation + character transform when entering/exiting room mode.
  useEffect(() => {
    const store = useCharacter.getState();
    const prevAnimId = store.animationId;
    const prevPlaying = store.animationPlaying;
    const group = characterGroupRef.current;
    if (group) {
      group.position.set(0, groundY, 0);
      group.rotation.set(0, 0, 0);
    }
    yawRef.current = 0;
    playerPosRef.current.set(0, groundY, 0);

    return () => {
      const g = characterGroupRef.current;
      if (g) {
        g.position.set(0, 0, 0);
        g.rotation.set(0, 0, 0);
      }
      const s = useCharacter.getState();
      s.setAnimationId(prevAnimId);
      s.setAnimationPlaying(prevPlaying);
      sceneTransient.nearInteractable = false;
      useInteractPrompt.getState().setNear(false);
    };
  }, [characterGroupRef, playerPosRef, groundY]);

  const dialogueActive = useDialogueStore((s) => s.active);

  useEffect(() => {
    if (dialogueActive && useStudioRigStore.getState().focusActive) {
      useStudioRigStore.getState().setFocusActive(false);
    }
  }, [dialogueActive]);

  // Keyboard listener for WASD / Arrow keys + Shift + Hold F (Focus Mode passive)
  useEffect(() => {
    const setKey = (code: string, down: boolean) => {
      const k = keysRef.current;
      if (code === 'KeyW' || code === 'ArrowUp') k.forward = down;
      else if (code === 'KeyS' || code === 'ArrowDown') k.backward = down;
      else if (code === 'KeyA' || code === 'ArrowLeft') k.left = down;
      else if (code === 'KeyD' || code === 'ArrowRight') k.right = down;
      else if (code === 'ShiftLeft' || code === 'ShiftRight') k.shift = down;
    };

    const clearFocus = () => {
      if (useStudioRigStore.getState().focusActive) {
        useStudioRigStore.getState().setFocusActive(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.code === 'KeyF' && !e.repeat) {
        if (!useDialogueStore.getState().active) {
          e.preventDefault();
          useStudioRigStore.getState().setFocusActive(true);
        }
        return;
      }
      // Press E near an interactable (e.g. the Studio Backdrop) to open the Customize Hub.
      if (e.code === 'KeyE' && sceneTransient.nearInteractable) {
        clearFocus();
        useGymStore.getState().setWalkMode(false);
        return;
      }
      setKey(e.code, true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyF') {
        clearFocus();
        return;
      }
      setKey(e.code, false);
    };
    const onBlur = () => {
      keysRef.current = { forward: false, backward: false, left: false, right: false, shift: false };
      clearFocus();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      clearFocus();
    };
  }, []);

  useFrame((_, rawDt) => {
    const group = characterGroupRef.current;
    if (!group) return;
    const dt = Math.min(rawDt, 0.05);
    const k = keysRef.current;

    const inputZ = (k.forward ? 1 : 0) - (k.backward ? 1 : 0);
    const inputX = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    const moving = inputX !== 0 || inputZ !== 0;

    if (moving) {
      // Project camera forward onto XZ plane for intuitive third-person movement.
      camera.getWorldDirection(forwardVec.current);
      forwardVec.current.y = 0;
      if (forwardVec.current.lengthSq() < 1e-6) {
        forwardVec.current.set(0, 0, -1);
      } else {
        forwardVec.current.normalize();
      }
      rightVec.current.crossVectors(forwardVec.current, upVec.current).normalize();

      moveVec.current
        .set(0, 0, 0)
        .addScaledVector(forwardVec.current, inputZ)
        .addScaledVector(rightVec.current, inputX)
        .normalize();

      const speed = k.shift ? RUN_SPEED : WALK_SPEED;
      const bounds = sceneTransient.walkBounds;
      let nextX = THREE.MathUtils.clamp(
        group.position.x + moveVec.current.x * speed * dt,
        bounds ? bounds.minX : -halfExtent,
        bounds ? bounds.maxX : halfExtent,
      );
      let nextZ = THREE.MathUtils.clamp(
        group.position.z + moveVec.current.z * speed * dt,
        bounds ? bounds.minZ : -halfExtent,
        bounds ? bounds.maxZ : halfExtent,
      );

      // Push out of curtain / prop collision boxes along shortest XZ axis (respecting floor level)
      const curElev = group.position.y - groundY;
      for (const obs of sceneTransient.walkObstacles) {
        if (obs.minY !== undefined && obs.maxY !== undefined) {
          if (curElev < obs.minY - 0.5 || curElev > obs.maxY) continue;
        }
        if (nextX > obs.minX && nextX < obs.maxX && nextZ > obs.minZ && nextZ < obs.maxZ) {
          const penLeft = nextX - obs.minX;
          const penRight = obs.maxX - nextX;
          const penFront = nextZ - obs.minZ;
          const penBack = obs.maxZ - nextZ;
          const minPen = Math.min(penLeft, penRight, penFront, penBack);
          if (minPen === penLeft) nextX = obs.minX;
          else if (minPen === penRight) nextX = obs.maxX;
          else if (minPen === penFront) nextZ = obs.minZ;
          else nextZ = obs.maxZ;
        }
      }

      group.position.x = nextX;
      group.position.z = nextZ;

      // Multi-level staircase & mezzanine vertical elevation
      const surfaces = sceneTransient.walkSurfaces;
      if (surfaces) {
        let targetElev = surfaces.groundFloorY;
        let matched = false;
        for (const st of surfaces.staircases) {
          if (nextX >= st.minX && nextX <= st.maxX && nextZ >= st.minZ && nextZ <= st.maxZ) {
            const coord = st.axis === 'x' ? nextX : nextZ;
            const span = st.endCoord - st.startCoord;
            const t = span !== 0 ? THREE.MathUtils.clamp((coord - st.startCoord) / span, 0, 1) : 0;
            const rampY = THREE.MathUtils.lerp(st.startY, st.endY, t);
            if (Math.abs(rampY - curElev) <= 1.25) {
              targetElev = rampY;
              matched = true;
              break;
            }
          }
        }
        if (!matched) {
          for (const deck of surfaces.elevatedDecks) {
            if (
              nextX >= deck.minX &&
              nextX <= deck.maxX &&
              nextZ >= deck.minZ &&
              nextZ <= deck.maxZ &&
              curElev >= deck.y - 0.85
            ) {
              targetElev = deck.y;
              matched = true;
              break;
            }
          }
        }
        group.position.y = THREE.MathUtils.damp(group.position.y, groundY + targetElev, 14, dt);
      }

      // Shortest-angle damped turn toward movement direction.
      const targetYaw = Math.atan2(moveVec.current.x, moveVec.current.z);
      let diff = targetYaw - yawRef.current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      yawRef.current += diff * (1 - Math.exp(-12 * dt));
      group.rotation.y = yawRef.current;
    }

    playerPosRef.current.set(group.position.x, group.position.y - groundY, group.position.z);

    // Proximity check against the active room's Customize interact point
    // (e.g. Studio Backdrop). Null when the room has none (e.g. Gym today).
    const point = sceneTransient.interactPoint;
    let near = false;
    if (point) {
      const dx = group.position.x - point[0];
      const dz = group.position.z - point[1];
      near = dx * dx + dz * dz <= INTERACT_RADIUS * INTERACT_RADIUS;
    }
    if (sceneTransient.nearInteractable !== near) {
      sceneTransient.nearInteractable = near;
      useInteractPrompt.getState().setNear(near);
    }

    // Transition animation clip only when locomotion state changes.
    const nextLoco: LocomotionState = !moving ? 'idle' : k.shift ? 'run' : 'walk';
    if (nextLoco !== locoRef.current) {
      locoRef.current = nextLoco;
      const store = useCharacter.getState();
      const clips = store.availableAnimations;
      if (clips.length > 0) {
        const chosen =
          nextLoco === 'run'
            ? pickClipForCategory(clips, ['Run', 'Walk'])
            : nextLoco === 'walk'
              ? pickClipForCategory(clips, ['Walk', 'Run'])
              : pickClipForCategory(clips, ['Idle']);
        if (chosen && store.animationId !== chosen) {
          store.setAnimationId(chosen);
          store.setAnimationPlaying(true);
        } else if (!chosen && nextLoco === 'idle' && store.animationId !== 'rest') {
          store.setAnimationId('rest');
        }
      }
    }
  });

  return null;
}
