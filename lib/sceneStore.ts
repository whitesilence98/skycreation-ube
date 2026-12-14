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
import type { BackgroundMode } from '@/lib/backgrounds';

export type RoomId = BackgroundMode | (string & {});

/**
 * High-frequency per-frame values read/written directly inside R3F `useFrame`
 * loops without triggering React re-renders.
 */
export interface SceneTransient {
  cameraBlend: number;
  doorAngleRad: number;
  walkYaw: number;
  locomotion: 'idle' | 'walk' | 'run';
  stageOffset: [number, number, number];
}

export const sceneTransient: SceneTransient = {
  cameraBlend: 0,
  doorAngleRad: 0,
  walkYaw: 0,
  locomotion: 'idle',
  stageOffset: [0, 0, 0],
};

export function resetSceneTransient(): void {
  sceneTransient.cameraBlend = 0;
  sceneTransient.doorAngleRad = 0;
  sceneTransient.walkYaw = 0;
  sceneTransient.locomotion = 'idle';
  sceneTransient.stageOffset[0] = 0;
  sceneTransient.stageOffset[1] = 0;
  sceneTransient.stageOffset[2] = 0;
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
