import { create } from 'zustand';
import { useCharacter } from '@/lib/store';

export type StudioInteractType = 'light' | 'backdrop' | 'floor' | 'curtains' | 'prop';

export interface StudioItemState {
  id: string;
  label: string;
  interactType: StudioInteractType;
  visible: boolean;
  /** Light-specific fields */
  lightRole?: string;
  intensity: number;
  defaultIntensity: number;
  color: string;
  defaultColor: string;
  /** Surface-specific fields */
  roughness: number;
  defaultRoughness: number;
  supportsImage?: boolean;
  imageUrl?: string | null;
}

export type PerLightPresetId = 'default' | 'warm' | 'daylight' | 'cool' | 'neon' | 'off';
export type StudioRigPresetId = 'default' | 'editorial' | 'dramatic' | 'cyber' | 'highkey';

export const PER_LIGHT_PRESETS: ReadonlyArray<{ id: PerLightPresetId; label: string }> = [
  { id: 'default', label: 'DEFAULT' },
  { id: 'warm', label: 'WARM' },
  { id: 'daylight', label: 'DAY' },
  { id: 'cool', label: 'COOL' },
  { id: 'neon', label: 'NEON' },
  { id: 'off', label: 'OFF' },
];

export const STUDIO_RIG_PRESETS: ReadonlyArray<{ id: StudioRigPresetId; label: string }> = [
  { id: 'default', label: 'DEFAULT' },
  { id: 'editorial', label: 'EDITORIAL' },
  { id: 'dramatic', label: 'DRAMATIC' },
  { id: 'cyber', label: 'CYBER' },
  { id: 'highkey', label: 'HIGH-KEY' },
];

interface StudioRigStore {
  editMode: boolean;
  focusActive: boolean;
  savedCameraFov: number | null;
  selectedId: string | null;
  items: Record<string, StudioItemState>;
  itemOrder: string[];
  activeRigPreset: StudioRigPresetId;
  setEditMode: (on: boolean) => void;
  toggleEditMode: () => void;
  registerItems: (discovered: StudioItemState[]) => void;
  selectItem: (id: string | null) => void;
  toggleVisible: (id: string) => void;
  updateItem: (id: string, patch: Partial<StudioItemState>) => void;
  resetItem: (id: string) => void;
  applyLightPreset: (id: string, preset: PerLightPresetId) => void;
  applyRigPreset: (preset: StudioRigPresetId) => void;
  setFocusActive: (on: boolean) => void;
}

export const useStudioRigStore = create<StudioRigStore>((set, get) => ({
  editMode: false,
  focusActive: false,
  savedCameraFov: null,
  selectedId: null,
  items: {},
  itemOrder: [],
  activeRigPreset: 'default',

  setEditMode: (on) => {
    const cur = get();
    if (cur.editMode === on) return;
    const charStore = useCharacter.getState();
    if (on) {
      const prevFov = charStore.cameraFov;
      charStore.setCameraFov(Math.max(prevFov, 64));
      set({ editMode: true, savedCameraFov: prevFov });
    } else {
      if (cur.savedCameraFov !== null) {
        charStore.setCameraFov(cur.savedCameraFov);
      }
      set({ editMode: false, focusActive: false, savedCameraFov: null, selectedId: null });
    }
  },

  setFocusActive: (on) => set({ focusActive: on }),

  toggleEditMode: () => get().setEditMode(!get().editMode),

  registerItems: (discovered) =>
    set((state) => {
      const nextItems: Record<string, StudioItemState> = {};
      const order: string[] = [];
      for (const item of discovered) {
        // Preserve user edits if already registered
        nextItems[item.id] = state.items[item.id] ? { ...item, ...state.items[item.id] } : item;
        order.push(item.id);
      }
      return { items: nextItems, itemOrder: order };
    }),

  selectItem: (id) => set({ selectedId: id }),

  toggleVisible: (id) =>
    set((state) => {
      const cur = state.items[id];
      if (!cur) return state;
      return {
        items: {
          ...state.items,
          [id]: { ...cur, visible: !cur.visible },
        },
      };
    }),

  updateItem: (id, patch) =>
    set((state) => {
      const cur = state.items[id];
      if (!cur) return state;
      return {
        items: {
          ...state.items,
          [id]: { ...cur, ...patch },
        },
      };
    }),

  resetItem: (id) =>
    set((state) => {
      const cur = state.items[id];
      if (!cur) return state;
      return {
        items: {
          ...state.items,
          [id]: {
            ...cur,
            visible: true,
            intensity: cur.defaultIntensity,
            color: cur.defaultColor,
            roughness: cur.defaultRoughness,
            imageUrl: null,
          },
        },
      };
    }),

  applyLightPreset: (id, preset) =>
    set((state) => {
      const cur = state.items[id];
      if (!cur || cur.interactType !== 'light') return state;
      let patch: Partial<StudioItemState> = {};
      switch (preset) {
        case 'default':
          patch = { intensity: cur.defaultIntensity, color: cur.defaultColor, visible: true };
          break;
        case 'warm':
          patch = { intensity: 1.4, color: '#ffd9a8', visible: true };
          break;
        case 'daylight':
          patch = { intensity: 1.2, color: '#ffffff', visible: true };
          break;
        case 'cool':
          patch = { intensity: 1.1, color: '#b8dcff', visible: true };
          break;
        case 'neon':
          patch = { intensity: 1.8, color: '#ff4fd8', visible: true };
          break;
        case 'off':
          patch = { intensity: 0 };
          break;
      }
      return {
        items: {
          ...state.items,
          [id]: { ...cur, ...patch },
        },
      };
    }),

  applyRigPreset: (preset) =>
    set((state) => {
      const next: Record<string, StudioItemState> = {};
      for (const [id, item] of Object.entries(state.items)) {
        if (preset === 'default') {
          next[id] = {
            ...item,
            visible: true,
            intensity: item.defaultIntensity,
            color: item.defaultColor,
            roughness: item.defaultRoughness,
          };
          continue;
        }
        if (item.interactType === 'light') {
          const role = item.lightRole ?? 'top';
          if (preset === 'editorial') {
            next[id] = {
              ...item,
              visible: true,
              intensity: role === 'key' ? 1.6 : role === 'fill' ? 0.5 : role === 'rim' ? 1.0 : 0.3,
              color: role === 'key' ? '#ffebd2' : role === 'fill' ? '#d4e4ff' : '#fff5e6',
            };
          } else if (preset === 'dramatic') {
            next[id] = {
              ...item,
              visible: true,
              intensity: role === 'key' ? 2.0 : role === 'rim' ? 1.5 : 0.1,
              color: role === 'rim' ? '#ff9d5c' : '#fff0db',
            };
          } else if (preset === 'cyber') {
            next[id] = {
              ...item,
              visible: true,
              intensity: role === 'key' ? 1.7 : role === 'fill' ? 1.4 : role === 'rim' ? 1.8 : 0.4,
              color: role === 'key' ? '#00e5ff' : role === 'fill' ? '#ff2a85' : '#9d4edd',
            };
          } else if (preset === 'highkey') {
            next[id] = {
              ...item,
              visible: true,
              intensity: 1.6,
              color: '#ffffff',
            };
          }
        } else if (item.interactType === 'backdrop') {
          const bgColor =
            preset === 'highkey' ? '#f5f5f5' : preset === 'cyber' ? '#121024' : preset === 'dramatic' ? '#18181b' : '#2a2a30';
          next[id] = { ...item, visible: true, color: bgColor };
        } else {
          next[id] = item;
        }
      }
      return { items: next, activeRigPreset: preset };
    }),
}));
