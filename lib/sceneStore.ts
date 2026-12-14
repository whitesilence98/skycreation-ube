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

export type RoomId = string;

export interface SceneState {
  activeRoomId: RoomId | null;
  setActiveRoom: (id: RoomId | null) => void;
}

export const useScene = create<SceneState>((set) => ({
  activeRoomId: null,
  setActiveRoom: (id) => set({ activeRoomId: id }),
}));
