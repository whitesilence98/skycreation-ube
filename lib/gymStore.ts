import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { useCharacter } from '@/lib/store';
import { audioManager } from '@/lib/audio/audioManager';

export interface GymStation {
  id: string;
  label: string;
  /** World-space position in Three.js stage coordinates (Y relative to floor) */
  position: [number, number, number];
  /** Character facing yaw (radians around Y) */
  rotationY: number;
}

interface GymStore {
  stations: GymStation[];
  activeStationId: string;
  doorOpen: boolean;
  walkMode: boolean;
  pointerLocked: boolean;
  savedCameraFov: number | null;
  registerStations: (stations: GymStation[]) => void;
  setActiveStation: (id: string) => void;
  setDoorOpen: (open: boolean) => void;
  toggleDoor: () => void;
  setWalkMode: (on: boolean) => void;
  toggleWalkMode: () => void;
  setPointerLocked: (locked: boolean) => void;
}

export const useGymStore = create<GymStore>()(
  subscribeWithSelector((set, get) => ({
    stations: [],
    activeStationId: 'door_spawn',
    doorOpen: false,
    // Free Walk is the default gameplay mode (HUB_GAME_MIGRATION_PLAN): the
    // creator HUD is now reached via the Backdrop E-interact, not shown on load.
    walkMode: true,
    pointerLocked: false,
    savedCameraFov: null,

    registerStations: (stations) =>
      set((state) => ({
        stations,
        activeStationId: stations.some((s) => s.id === state.activeStationId)
          ? state.activeStationId
          : stations[0]?.id ?? 'door_spawn',
      })),

    setActiveStation: (id) => {
      const { walkMode, savedCameraFov } = get();
      if (walkMode && savedCameraFov !== null) {
        useCharacter.getState().setCameraFov(savedCameraFov);
      }
      set({ activeStationId: id, walkMode: false, pointerLocked: false, savedCameraFov: null });
    },
    setDoorOpen: (open) => set({ doorOpen: open }),
    toggleDoor: () => set((s) => ({ doorOpen: !s.doorOpen })),
    setWalkMode: (on) => {
      const cur = get();
      if (cur.walkMode === on) return;
      const charStore = useCharacter.getState();
      audioManager.playSfx('ui_click');
      if (on) {
        const prevFov = charStore.cameraFov;
        charStore.setCameraFov(Math.max(prevFov, 56));
        set({ walkMode: true, savedCameraFov: prevFov });
      } else {
        if (cur.savedCameraFov !== null) {
          charStore.setCameraFov(cur.savedCameraFov);
        }
        set({ walkMode: false, pointerLocked: false, savedCameraFov: null });
      }
    },
    toggleWalkMode: () => get().setWalkMode(!get().walkMode),
    setPointerLocked: (locked) =>
      set((s) => (s.pointerLocked === locked ? s : { pointerLocked: locked })),
  })),
);
