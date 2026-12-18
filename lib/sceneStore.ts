'use client';

/**
 * World/scene state for the hub game: which room is active and its
 * room-local object state (lights on/off, NPC positions, etc).
 *
 * Deliberately separate from `useCharacter` (lib/store.ts) — the character
 * store is "the player's avatar," this store is "the world around them."
 * Keeping them split from day one avoids re-threading every `useCharacter`
 * selector later when room/NPC state would otherwise get bolted onto it.
 *
 * ponytail: empty shell for now, no rooms exist yet. Fill in `RoomId`/
 * `RoomState` and actions when the first room is actually built.
 */
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type * as THREE from 'three';
import type { BackgroundMode } from '@/lib/backgrounds';

export type RoomId = BackgroundMode | (string & {});

/**
 * High-frequency per-frame values read/written directly inside R3F `useFrame`
 * loops without triggering React re-renders.
 */
export interface WalkBox2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
}

export interface StairRamp {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis: 'x' | 'z';
  startCoord: number;
  endCoord: number;
  startY: number;
  endY: number;
}

export interface ElevatedDeck {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface WalkSurfaces {
  groundFloorY: number;
  mezzanineFloorY: number;
  staircases: StairRamp[];
  elevatedDecks: ElevatedDeck[];
}

export interface SceneTransient {
  cameraBlend: number;
  doorAngleRad: number;
  walkYaw: number;
  locomotion: 'idle' | 'walk' | 'run';
  stageOffset: [number, number, number];
  /** World-space XZ position of the active room's Customize interact point
   *  (e.g. the Studio Backdrop prop), or null when the room has none.
   *  Written once by the room (BackgroundStage), read every frame by
   *  RoomCharacterController's proximity check. */
  interactPoint: [number, number] | null;
  /** True while the player is within E-interact range of `interactPoint`.
   *  Drives the "Press E to Customize" prompt and the E-key handler. */
  nearInteractable: boolean;
  /** Active room's mesh root (Studio rig / Gym stage group), for
   *  RoomCameraRig's `colliderMeshes` wall-clip avoidance. Written once by
   *  the room, read every frame by the camera rig. */
  roomColliderRoot: THREE.Object3D | null;
  /** Full floor walkable XZ bounds measured from the active room's floor mesh. */
  walkBounds: WalkBox2D | null;
  /** Obstacle XZ AABBs (e.g. Studio curtains) that push the player out cleanly. */
  walkObstacles: WalkBox2D[];
  /** Multi-level staircase ramps & elevated mezzanine decks for vertical walking. */
  walkSurfaces: WalkSurfaces | null;
}

export const sceneTransient: SceneTransient = {
  cameraBlend: 0,
  doorAngleRad: 0,
  walkYaw: 0,
  locomotion: 'idle',
  stageOffset: [0, 0, 0],
  interactPoint: null,
  nearInteractable: false,
  roomColliderRoot: null,
  walkBounds: null,
  walkObstacles: [],
  walkSurfaces: null,
};

export function resetSceneTransient(): void {
  sceneTransient.cameraBlend = 0;
  sceneTransient.doorAngleRad = 0;
  sceneTransient.walkYaw = 0;
  sceneTransient.locomotion = 'idle';
  sceneTransient.stageOffset[0] = 0;
  sceneTransient.stageOffset[1] = 0;
  sceneTransient.stageOffset[2] = 0;
  sceneTransient.interactPoint = null;
  sceneTransient.nearInteractable = false;
  sceneTransient.roomColliderRoot = null;
  sceneTransient.walkBounds = null;
  sceneTransient.walkObstacles = [];
  sceneTransient.walkSurfaces = null;
}

export interface SceneState {
  activeRoomId: RoomId | null;
  setActiveRoom: (id: RoomId | null) => void;
}

export const useScene = create<SceneState>()(
  subscribeWithSelector((set) => ({
    activeRoomId: null,
    setActiveRoom: (id) => set({ activeRoomId: id }),
  })),
);

/**
 * Reactive mirror of `sceneTransient.nearInteractable`, updated only on
 * change (not every frame) so the "Press E to Customize" prompt can
 * subscribe cheaply without the whole HUD re-rendering per frame.
 */
interface InteractPromptState {
  near: boolean;
  setNear: (near: boolean) => void;
}

export const useInteractPrompt = create<InteractPromptState>((set) => ({
  near: false,
  setNear: (near) => set((s) => (s.near === near ? s : { near })),
}));
