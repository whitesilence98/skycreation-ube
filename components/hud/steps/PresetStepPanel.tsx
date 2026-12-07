'use client';

import { useState } from 'react';
import { usePresetUiStore } from '@/lib/presets/presetUiStore';
import { useBodySlideStore } from '@/lib/bodyslide/store';
import { useCharacter } from '@/lib/store';
import { usePresetImport } from '@/components/hud/usePresetImport';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { cn } from '@/lib/cn';

import type { PresetTab } from '@/components/hud/TopBar';

const BODY_PRESET_CARDS = [
  { id: 'default-slim', label: 'Slim _0 Base', meta: 'Neutral · 0 Morphs', desc: 'Authentic slim Skyrim _0 mesh' },
  { id: 'necoco-v1', label: 'UBE Necoco V1', meta: 'Base Curves', desc: 'Classic Necoco Body v1' },
  { id: 'necoco-v2', label: 'UBE Necoco V2', meta: 'Bom39 Boost', desc: 'Enhanced Necoco Body v2' },
  { id: 'necoco-converting-outfits', label: 'Converting Outfits', meta: '150+ Morphs', desc: 'Full outfit conversion preset' },
  { id: 'ube-slim-curvy2', label: 'UBE Slim Curvy 2', meta: '94 Morphs', desc: 'Balanced slim curvy silhouette' },
];

export function PresetStepPanel({
  manifest: _manifest,
  tab = 'face',
}: {
  manifest: Mo2Manifest | null;
  tab?: PresetTab;
}) {
  const slots = usePresetUiStore((s) => s.slots);
  const selectedIndex = usePresetUiStore((s) => s.selectedIndex);
  const selectSlot = usePresetUiStore((s) => s.selectSlot);
  const applySelectedSlot = usePresetUiStore((s) => s.applySelectedSlot);
  const createNewBasePreset = usePresetUiStore((s) => s.createNewBasePreset);
  const saveActivePreset = usePresetUiStore((s) => s.saveActivePreset);
  const resetDefaultSlot = usePresetUiStore((s) => s.resetDefaultSlot);
  const deleteSelectedSlot = usePresetUiStore((s) => s.deleteSelectedSlot);
  const presetStatusMessage = usePresetUiStore((s) => s.statusMessage);

  const activeBodyPresetId = useBodySlideStore((s) => s.activePresetId);
  const applyBodyPreset = useBodySlideStore((s) => s.applyPreset);

  const name = useCharacter((s) => s.name);
  const heightCm = useCharacter((s) => s.anatomy['body.heightCm'] ?? 170);
  const setStudioStep = useCharacter((s) => s.setStudioStep);
  const { fileRef, trigger, onChange, status } = usePresetImport();

  const populatedSlots = slots.map((slot, index) => ({ slot, index })).filter(({ slot }) => !slot.isEmpty);

  const handleCreateNewPreset = async () => {
    await createNewBasePreset();
    setStudioStep('body');
  };

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept=".json,.jslot,.nif,.glb,.gltf"
        onChange={onChange}
        className="hidden"
      />

      {/* Left Floating Smoked Glass Preset Rail (310px) */}
      <aside
        aria-label="Character Preset Gallery"
        className="fixed top-[68px] bottom-4 left-3 z-20 w-[310px] max-w-[calc(100vw-24px)] flex flex-col rounded-md bg-surface-container-low/80 backdrop-blur-[18px] border border-outline-variant overflow-hidden pointer-events-auto"
      >
        <div className="px-4 pt-4 pb-3 border-b border-outline-variant flex items-baseline justify-between">
          <h1 className="font-headline text-[16px] font-medium text-on-surface tracking-[-0.015em]">
            Starting Preset
          </h1>
          <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
            {tab === 'face' ? `${populatedSlots.length} SAVED` : `${BODY_PRESET_CARDS.length} BODIES`}
          </span>
        </div>

        {/* Scrollable Preset Cards (Zero Visible Scrollbar) */}
        <div className="flex-1 overflow-y-auto scrollbar-none p-3 space-y-2">
          {tab === 'face' ? (
            <>
              <button
                type="button"
                onClick={handleCreateNewPreset}
                className="w-full p-3 rounded bg-surface-container hover:bg-surface-container-high active:scale-[0.98] transition-all border border-dashed border-primary/50 hover:border-primary flex items-center gap-3 text-left"
              >
                <div className="w-10 h-10 rounded-sm bg-primary/15 border border-primary/40 shrink-0 flex items-center justify-center text-primary">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[1.75]" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block font-label text-[13px] font-medium text-on-surface">
                    Create New Preset
                  </span>
                  <span className="block font-body text-[11px] text-on-surface-variant truncate">
                    Empty Base Head · Saved when you press Save
                  </span>
                </div>
              </button>

              {populatedSlots.length > 0 ? (
                populatedSlots.map(({ slot, index }) => {
                  const active = selectedIndex === index;
                  const displayName = slot.customName || slot.label || `Preset ${index + 1}`;
                  return (
                    <button
                      key={slot.id ?? index}
                      type="button"
                      onClick={() => {
                        selectSlot(index);
                        applySelectedSlot();
                      }}
                      className={cn(
                        'w-full p-2 rounded bg-surface-container hover:bg-surface-container-high active:scale-[0.98] transition-all flex items-center gap-3 text-left',
                        active ? 'border-2 border-primary' : 'border border-outline-variant',
                      )}
                    >
                      <div className="w-14 h-14 rounded-sm bg-surface border border-outline-variant overflow-hidden shrink-0 flex items-center justify-center">
                        {slot.thumb ? (
                          <img src={slot.thumb} alt={displayName} className="w-full h-full object-cover" />
                        ) : (
                          <span className="font-mono text-[11px] text-on-surface-variant">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-label text-[13px] font-medium text-on-surface truncate">
                            {displayName}
                          </span>
                          <span
                            className={cn(
                              'font-mono text-[10px] shrink-0',
                              active ? 'text-primary' : 'text-on-surface-variant',
                            )}
                          >
                            {active ? 'ACTIVE' : slot.isBuiltIn ? 'DEFAULT' : `SLOT-${String(index + 1).padStart(2, '0')}`}
                          </span>
                        </div>
                        <p className="font-mono text-[10px] text-on-surface-variant tabular-nums">
                          {slot.isBuiltIn ? 'default.json · Slot 01' : `${Math.round(heightCm)} cm · XP32 UBE`}
                        </p>
                        <div className="flex items-center justify-between gap-1 pt-0.5">
                          <p className="font-body text-[11px] text-on-surface-variant truncate">
                            {slot.isBuiltIn && slot.presetData ? 'Modified locally' : 'BodySlide 0Necoco'}
                          </p>
                          {active && (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (slot.isBuiltIn) {
                                  void resetDefaultSlot();
                                } else {
                                  deleteSelectedSlot();
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (slot.isBuiltIn) void resetDefaultSlot();
                                  else deleteSelectedSlot();
                                }
                              }}
                              className="font-mono text-[10px] text-on-surface-variant hover:text-primary px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant"
                            >
                              {slot.isBuiltIn ? 'Reset' : 'Delete'}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="p-4 rounded bg-surface-container border border-outline-variant text-center space-y-1">
                  <p className="font-label text-[13px] text-on-surface">No Saved Presets</p>
                  <p className="font-body text-[12px] text-on-surface-variant">
                    Create a new preset above or import a .json / .jslot file below.
                  </p>
                </div>
              )}
            </>
          ) : (
            BODY_PRESET_CARDS.map((card) => {
              const active = activeBodyPresetId === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => applyBodyPreset?.(card.id)}
                  className={cn(
                    'w-full p-3 rounded bg-surface-container hover:bg-surface-container-high active:scale-[0.98] transition-all text-left space-y-1',
                    active ? 'border-2 border-primary' : 'border border-outline-variant',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-[13px] font-medium text-on-surface">
                      {card.label}
                    </span>
                    <span className={cn('font-mono text-[10px]', active ? 'text-primary' : 'text-on-surface-variant')}>
                      {active ? 'ACTIVE' : card.meta}
                    </span>
                  </div>
                  <p className="font-body text-[12px] text-on-surface-variant">{card.desc}</p>
                </button>
              );
            })
          )}
        </div>

        {/* Rail Footer: Save & Import Preset */}
        <div className="p-3 border-t border-outline-variant space-y-1.5">
          {(presetStatusMessage || status) && (
            <p className="font-mono text-[10px] text-primary truncate">{presetStatusMessage || status}</p>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => void saveActivePreset()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 rounded bg-surface-container text-on-surface border border-primary/45 hover:border-primary hover:bg-surface-container-high active:scale-[0.98] transition-all"
            >
              <span className="font-label text-[12px] font-medium">Save Slot</span>
            </button>
            <button
              type="button"
              onClick={trigger}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high active:scale-[0.98] transition-all"
            >
              <span className="font-label text-[12px] font-medium">Import File</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Bottom-Right Primary CTA */}
      <div className="fixed bottom-3 right-3 z-30 flex items-center gap-3 pointer-events-auto">
        <div className="hidden sm:flex px-3 py-2 rounded bg-surface-container-low/80 backdrop-blur-[18px] border border-outline-variant items-center gap-2">
          <span className="font-mono text-[10px] text-on-surface-variant">SELECTED</span>
          <span className="font-label text-[12px] font-medium text-on-surface tabular-nums">
            {name || 'Lyra'} · {Math.round(heightCm)} cm
          </span>
        </div>
        <button
          type="button"
          onClick={() => setStudioStep('body')}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded bg-primary text-on-primary font-label text-[13px] font-medium hover:opacity-90 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span>Next: Customize</span>
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[1.5]" aria-hidden="true">
            <path d="M5 12h14M13 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </>
  );
}
