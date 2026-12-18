'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { captureViewport } from '@/lib/presets/capture';
import { requestPortraitCapture } from '@/lib/portrait/captureRegistry';
import { useCharacter } from '@/lib/store';
import { parsePreset } from '@/lib/presetIO';

export interface PresetSlot {
  id: string;
  presetId?: string;
  presetUrl?: string;
  label: string;
  customName?: string;
  thumb?: string | null;
  isEmpty: boolean;
  isBuiltIn?: boolean;
  presetData?: any;
}

export const HIDDEN_DEFAULT_PRESET: Readonly<{
  presetId: 'lyra';
  presetUrl: string;
  label: string;
}> = {
  presetId: 'lyra',
  presetUrl: '/assets/preset-pack/presets/default.json',
  label: 'Default (Lyra)',
};

export const DEFAULT_SLOT_0: PresetSlot = {
  id: 'preset-slot-default',
  presetId: 'lyra',
  presetUrl: '/assets/preset-pack/presets/default.json',
  label: 'Default (Lyra)',
  thumb: null,
  isEmpty: false,
  isBuiltIn: true,
};

export const DEFAULT_SLOT_1: PresetSlot = {
  id: 'preset-slot-default2',
  presetId: 'lyra',
  presetUrl: '/assets/preset-pack/presets/default2.json',
  label: 'Ice Coffee',
  thumb: null,
  isEmpty: false,
  isBuiltIn: true,
};

export const DEFAULT_SLOT_2: PresetSlot = {
  id: 'preset-slot-default3',
  presetId: 'lyra',
  presetUrl: '/assets/preset-pack/presets/default3.json',
  label: 'Default 3',
  thumb: null,
  isEmpty: false,
  isBuiltIn: true,
};

export const INITIAL_PRESET_SLOTS: PresetSlot[] = [
  { ...DEFAULT_SLOT_0 },
  { ...DEFAULT_SLOT_1 },
  { ...DEFAULT_SLOT_2 },
  {
    id: 'preset-slot-4',
    label: 'Preset 4',
    thumb: null,
    isEmpty: true,
  },
  {
    id: 'preset-slot-5',
    label: 'Preset 5',
    thumb: null,
    isEmpty: true,
  },
  {
    id: 'preset-slot-6',
    label: 'Preset 6',
    thumb: null,
    isEmpty: true,
  },
  {
    id: 'preset-slot-7',
    label: 'Preset 7',
    thumb: null,
    isEmpty: true,
  },
  {
    id: 'preset-slot-8',
    label: 'Preset 8',
    thumb: null,
    isEmpty: true,
  },
];

interface PresetUiStore {
  selectedIndex: number;
  slots: PresetSlot[];
  isRenaming: boolean;
  renameValue: string;
  statusMessage: string | null;

  selectSlot: (index: number) => void;
  startRename: () => void;
  cancelRename: () => void;
  setRenameValue: (val: string) => void;
  confirmRename: () => void;
  deleteSelectedSlot: () => void;
  retakeCoverImage: () => Promise<void>;
  applySelectedSlot: () => void;
  applyHiddenDefaultPreset: () => Promise<void>;
  createNewBasePreset: (customName?: string) => Promise<number>;
  saveActivePreset: () => Promise<void>;
  resetDefaultSlot: () => Promise<void>;
  saveCurrentToSlot: (index: number) => Promise<void>;
  flashStatus: (msg: string) => void;
}

export const usePresetUiStore = create<PresetUiStore>()(
  persist(
    (set, get) => ({
      selectedIndex: 0,
      slots: INITIAL_PRESET_SLOTS,
      isRenaming: false,
      renameValue: '',
      statusMessage: null,

      flashStatus: (msg: string) => {
        set({ statusMessage: msg });
        window.setTimeout(() => {
          if (get().statusMessage === msg) {
            set({ statusMessage: null });
          }
        }, 3000);
      },

      selectSlot: (index: number) => {
        if (index < 0 || index >= get().slots.length) return;
        set({ selectedIndex: index, isRenaming: false });
      },

      startRename: () => {
        const { selectedIndex, slots } = get();
        const currentSlot = slots[selectedIndex];
        if (!currentSlot) return;
        set({
          isRenaming: true,
          renameValue: currentSlot.customName || currentSlot.label,
        });
      },

      cancelRename: () => {
        set({ isRenaming: false, renameValue: '' });
      },

      setRenameValue: (renameValue: string) => {
        set({ renameValue });
      },

      confirmRename: () => {
        const { selectedIndex, slots, renameValue, flashStatus } = get();
        const trimmed = renameValue.trim();
        if (!trimmed) {
          set({ isRenaming: false });
          return;
        }
        const updated = [...slots];
        updated[selectedIndex] = {
          ...updated[selectedIndex],
          label: trimmed,
          customName: trimmed,
        };
        set({ slots: updated, isRenaming: false, renameValue: '' });
        flashStatus(`Renamed to "${trimmed}"`);
      },

      deleteSelectedSlot: () => {
        const { selectedIndex, slots, flashStatus } = get();
        const currentSlot = slots[selectedIndex];
        if (!currentSlot) return;

        if (currentSlot.isBuiltIn || selectedIndex === 0) {
          void get().resetDefaultSlot();
          return;
        }

        if (currentSlot.isEmpty) {
          flashStatus('Slot is already empty');
          return;
        }

        const confirmMsg = `Delete preset "${currentSlot.label}"?`;
        if (typeof window !== 'undefined' && !window.confirm(confirmMsg)) {
          return;
        }

        const updated = [...slots];
        updated[selectedIndex] = {
          id: currentSlot.id,
          label: `Face Preset ${selectedIndex + 1}`,
          thumb: null,
          isEmpty: true,
          presetId: undefined,
          customName: undefined,
          presetData: undefined,
        };
        set({ slots: updated });
        flashStatus(`Deleted Face Preset ${selectedIndex + 1}`);
      },

      retakeCoverImage: async () => {
        const { selectedIndex, slots, flashStatus } = get();
        const currentSlot = slots[selectedIndex];
        if (!currentSlot) return;

        try {
          const snapshotUrl =
            (await requestPortraitCapture({ size: 256, transparent: true, mode: 'portrait' })) ??
            (await captureViewport());
          if (!snapshotUrl) {
            flashStatus('Failed to capture viewport');
            return;
          }

          const characterStore = useCharacter.getState();
          const presetData = characterStore.snapshotPreset();

          const updated = [...slots];
          updated[selectedIndex] = {
            ...currentSlot,
            thumb: snapshotUrl,
            isEmpty: false,
            presetData,
          };
          set({ slots: updated });
          flashStatus(`Cover image updated for ${currentSlot.label}`);
        } catch {
          flashStatus('Could not retake cover image');
        }
      },

      applySelectedSlot: () => {
        const { selectedIndex, slots, flashStatus } = get();
        const currentSlot = slots[selectedIndex];
        if (!currentSlot) return;

        const characterStore = useCharacter.getState();

        if (currentSlot.isEmpty) {
          // If empty, save the current face into this slot
          void get().saveCurrentToSlot(selectedIndex);
          return;
        }

        if (currentSlot.presetData) {
          try {
            const payload = parsePreset(JSON.stringify(currentSlot.presetData));
            characterStore.loadPreset(payload);
            flashStatus(`Applied ${currentSlot.label}`);
          } catch {
            flashStatus(`Failed to apply ${currentSlot.label}`);
          }
          return;
        }

        if (currentSlot.presetUrl) {
          void fetch(currentSlot.presetUrl)
            .then((res) => {
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              return res.text();
            })
            .then((text) => {
              const payload = parsePreset(text, 'default.json');
              characterStore.loadPreset(payload);
              flashStatus(`Applied ${currentSlot.label}`);
            })
            .catch(() => {
              if (currentSlot.presetId) {
                characterStore.applyPreset(currentSlot.presetId as any);
              }
              flashStatus(`Failed to load ${currentSlot.label}`);
            });
          return;
        }

        try {
          if (currentSlot.presetId) {
            characterStore.applyPreset(currentSlot.presetId as any);
            characterStore.setName((currentSlot.customName || currentSlot.label).toUpperCase());
            characterStore.setAssets({ preset: undefined });
          }
          flashStatus(`Applied ${currentSlot.label}`);
        } catch {
          flashStatus(`Failed to apply ${currentSlot.label}`);
        }
      },

      applyHiddenDefaultPreset: async () => {
        const { flashStatus } = get();
        const characterStore = useCharacter.getState();
        set({ selectedIndex: -1, isRenaming: false });

        try {
          const res = await fetch(HIDDEN_DEFAULT_PRESET.presetUrl);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const text = await res.text();
          const payload = parsePreset(text, 'default.json');
          characterStore.loadPreset(payload);
          flashStatus('Started new preset from Default');
        } catch {
          characterStore.applyPreset(HIDDEN_DEFAULT_PRESET.presetId);
          flashStatus('Started new preset from Default');
        }
      },

      createNewBasePreset: async (customName?: string) => {
        const { flashStatus } = get();
        const label = customName || 'New Preset';
        const characterStore = useCharacter.getState();
        characterStore.resetToBaseHead(label);
        set({ selectedIndex: -1, isRenaming: false });
        flashStatus('Started new unsaved preset (press Save to keep)');
        return -1;
      },

      saveActivePreset: async () => {
        const { selectedIndex, slots } = get();
        if (selectedIndex >= 0 && selectedIndex < slots.length) {
          await get().saveCurrentToSlot(selectedIndex);
          return;
        }
        // Unsaved new preset: allocate the first empty user slot (Slot 02+) or append
        let targetIdx = slots.findIndex((s, i) => i > 0 && s.isEmpty);
        if (targetIdx === -1) {
          targetIdx = slots.length;
          const nextSlots = [
            ...slots,
            {
              id: `preset-slot-${targetIdx + 1}`,
              label: `Preset ${targetIdx + 1}`,
              thumb: null,
              isEmpty: true,
            },
          ];
          set({ slots: nextSlots });
        }
        await get().saveCurrentToSlot(targetIdx);
      },

      resetDefaultSlot: async () => {
        const { slots, flashStatus } = get();
        const updated = [...slots];
        updated[0] = { ...DEFAULT_SLOT_0 };
        set({ slots: updated, selectedIndex: 0, isRenaming: false });
        try {
          const res = await fetch(DEFAULT_SLOT_0.presetUrl!);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const text = await res.text();
          const payload = parsePreset(text, 'default.json');
          useCharacter.getState().loadPreset(payload);
          flashStatus('Restored Slot 01 to default.json');
        } catch {
          useCharacter.getState().applyPreset(HIDDEN_DEFAULT_PRESET.presetId);
          flashStatus('Restored Slot 01 to default');
        }
      },

      saveCurrentToSlot: async (index: number) => {
        const { slots, flashStatus } = get();
        const currentSlot = slots[index];
        if (!currentSlot) return;

        try {
          const characterStore = useCharacter.getState();
          const presetData = characterStore.snapshotPreset();
          const snapshotUrl =
            (await requestPortraitCapture({ size: 256, transparent: true, mode: 'portrait' })) ??
            (await captureViewport());

          const updated = [...slots];
          updated[index] = {
            ...currentSlot,
            thumb: snapshotUrl ?? currentSlot.thumb,
            isEmpty: false,
            presetData,
          };
          set({ slots: updated, selectedIndex: index });
          flashStatus(`Saved character to ${currentSlot.label}`);
        } catch {
          flashStatus('Could not save to slot');
        }
      },
    }),
    {
      name: 'wuxia-preset-slots-v4',
      partialize: (state) => ({
        selectedIndex: state.selectedIndex,
        slots: state.slots,
      }),
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<PresetUiStore> | undefined;
        const incoming = Array.isArray(persisted?.slots) && persisted.slots.length > 0
          ? [...persisted.slots]
          : [...INITIAL_PRESET_SLOTS];
        incoming[0] = {
          ...DEFAULT_SLOT_0,
          ...incoming[0],
          id: DEFAULT_SLOT_0.id,
          presetUrl: DEFAULT_SLOT_0.presetUrl,
          isBuiltIn: true,
          isEmpty: false,
        };
        if (!incoming[2] || incoming[2].isEmpty || incoming[2].id === DEFAULT_SLOT_2.id) {
          incoming[2] = {
            ...DEFAULT_SLOT_2,
            ...(incoming[2]?.id === DEFAULT_SLOT_2.id ? incoming[2] : {}),
            id: DEFAULT_SLOT_2.id,
            presetUrl: DEFAULT_SLOT_2.presetUrl,
            isBuiltIn: true,
            isEmpty: false,
          };
        }
        return {
          ...currentState,
          ...persisted,
          slots: incoming,
        };
      },
    }
  )
);
