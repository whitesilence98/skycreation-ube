'use client';

import { useEffect, useRef, useState } from 'react';
import { PresetIO } from '@/components/hud/PresetIO';
import { useGlbExport } from '@/components/hud/useGlbExport';
import { BottomBarUtilityActions } from '@/components/hud/common/BottomBarUtilityActions';
import { EQUIP_SLOTS, type EquipSlot } from '@/lib/equipment';
import { listOutfitRecords, saveOutfitRecord } from '@/lib/outfits/library';
import {
  findOutfitLabelCollision,
  isOutfitLibraryFull,
  makeOutfitRecord,
  OUTFIT_SET_JSON_MAX_CHARS,
  parseOutfitSetFile,
  sameOutfit,
} from '@/lib/outfits/records';
import { exitWardrobe } from '@/lib/editorNav';
import { SmartFooter } from '@/components/hud/smart/SmartFooter';
import { notifyOutfitsChanged, requestOutfitSave } from '@/lib/outfits/saveRequest';
import { useCharacter } from '@/lib/store';
import { usePresetUiStore } from '@/lib/presets/presetUiStore';
import { useBodySlideStore } from '@/lib/bodyslide/store';
import { BatchBuildModal } from '@/components/hud/bodyslide/BatchBuildModal';
import {
  beginPhysiqueCompare,
  endPhysiqueCompare,
  redoPhysique,
  resetPhysiqueToDefault,
  revertPhysiqueToSaved,
  saveAndBatchBuildPhysique,
  undoPhysique,
  usePhysiqueDirty,
} from '@/lib/bodyslide/physiqueHistory';
import type { Mo2Manifest } from '@/lib/head/faceTexture';

function Key({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="flex h-[18px] items-center justify-center rounded-[2px] border border-white/20 bg-[#5f5a5e]/70 px-1 font-mono text-[10px] font-medium text-[#eae5dc]"
      aria-hidden
    >
      {children}
    </span>
  );
}

export function Footer({
  manifest,
  onToggleCustomizationDrawer: _onToggleCustomizationDrawer,
}: {
  manifest: Mo2Manifest | null;
  onToggleCustomizationDrawer?: () => void;
}) {
  const isBody = useCharacter(s => s.primaryTab === 'BODY');
  const isFace = useCharacter(s => s.primaryTab === 'FACE SHAPE');
  const studioStep = useCharacter(s => s.studioStep);
  const setStudioStep = useCharacter(s => s.setStudioStep);
  const cameraLockMode = useCharacter(s => s.cameraLockMode);
  const setCameraLockMode = useCharacter(s => s.setCameraLockMode);
  const past = useCharacter(s => s.facePast.length);
  const future = useCharacter(s => s.faceFuture.length);
  const bodyPast = useBodySlideStore(s => s.bodyPast.length);
  const bodyFuture = useBodySlideStore(s => s.bodyFuture.length);
  const { exporting, exportGlb } = useGlbExport(manifest);
  const selectedSlotIndex = usePresetUiStore((s) => s.selectedIndex);
  const presetSlots = usePresetUiStore((s) => s.slots);
  const saveActivePreset = usePresetUiStore((s) => s.saveActivePreset);
  const activeSlot = selectedSlotIndex >= 0 ? presetSlots[selectedSlotIndex] : null;
  const activeSlotLabel = activeSlot
    ? activeSlot.customName || activeSlot.label
    : 'New Preset';
  const state = useCharacter.getState;

  const canUndo = isBody ? bodyPast > 0 : past > 0;
  const canRedo = isBody ? bodyFuture > 0 : future > 0;

  return (
    <footer className="fixed bottom-3 left-3 right-3 z-30 flex items-center justify-between pointer-events-none">
      <div className="pointer-events-auto inline-flex items-center gap-1 p-1 rounded-md bg-surface-container-low/80 backdrop-blur-[18px] border border-outline-variant">
        <button
          type="button"
          disabled={!canUndo}
          onClick={() => (isBody ? undoPhysique() : state().undoFace())}
          className="inline-flex items-center justify-center gap-1.5 min-h-[32px] px-2.5 rounded-sm bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high active:scale-[0.98] transition-all disabled:opacity-40"
        >
          <span className="font-label text-[12px] font-medium">Undo</span>
          <kbd className="font-mono text-[10px] text-on-surface-variant px-1 rounded-sm bg-surface border border-outline-variant">
            Ctrl+Z
          </kbd>
        </button>

        <button
          type="button"
          disabled={!canRedo}
          onClick={() => (isBody ? redoPhysique() : state().redoFace())}
          className="inline-flex items-center justify-center gap-1.5 min-h-[32px] px-2.5 rounded-sm bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high active:scale-[0.98] transition-all disabled:opacity-40"
        >
          <span className="font-label text-[12px] font-medium">Redo</span>
          <kbd className="font-mono text-[10px] text-on-surface-variant px-1 rounded-sm bg-surface border border-outline-variant">
            Ctrl+Y
          </kbd>
        </button>

        <button
          type="button"
          onClick={() => (isBody ? resetPhysiqueToDefault() : state().setBodyPose('rest'))}
          className="inline-flex items-center justify-center gap-1.5 min-h-[32px] px-2.5 rounded-sm bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high active:scale-[0.98] transition-all"
        >
          <span className="font-label text-[12px] font-medium">Default</span>
          <kbd className="font-mono text-[10px] text-on-surface-variant px-1 rounded-sm bg-surface border border-outline-variant">
            T
          </kbd>
        </button>

        <div className="hidden md:flex items-center pl-1 border-l border-outline-variant">
          <BottomBarUtilityActions manifest={manifest} />
        </div>
      </div>

      <div className="pointer-events-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => void saveActivePreset()}
          title={`Save current character to ${activeSlotLabel}`}
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded bg-surface-container text-on-surface border border-primary/45 hover:border-primary hover:bg-surface-container-high active:scale-[0.98] transition-all font-label text-[12px] font-medium"
        >
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-primary fill-none stroke-current stroke-[1.75]" aria-hidden="true">
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" strokeLinejoin="round" />
            <polyline points="17 21 17 13 7 13 7 21" strokeLinejoin="round" />
            <polyline points="7 3 7 8 15 8" strokeLinejoin="round" />
          </svg>
          <span className="truncate max-w-[120px]">Save · {activeSlotLabel}</span>
        </button>

        <button
          type="button"
          onClick={() =>
            setStudioStep(
              studioStep === 'export'
                ? 'customize'
                : studioStep === 'customize'
                  ? 'body'
                  : 'preset',
            )
          }
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high active:scale-[0.98] transition-all font-label text-[13px] font-medium"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 text-on-surface-variant fill-none stroke-current stroke-[1.5]" aria-hidden="true">
            <path d="M19 12H5M11 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>
            {studioStep === 'export'
              ? 'Customize'
              : studioStep === 'customize'
                ? 'Body'
                : 'Preset'}
          </span>
        </button>

        {studioStep === 'export' ? (
          <button
            type="button"
            disabled={exporting}
            onClick={() => void exportGlb()}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded bg-primary text-on-primary font-label text-[13px] font-medium hover:opacity-90 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
          >
            <span>{exporting ? 'Exporting...' : 'Export Character'}</span>
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[1.5]" aria-hidden="true">
              <path d="M5 12h14M13 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setStudioStep(studioStep === 'body' ? 'customize' : 'export')}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded bg-primary text-on-primary font-label text-[13px] font-medium hover:opacity-90 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>{studioStep === 'body' ? 'Next: Customize' : 'Next: Pose Studio'}</span>
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[1.5]" aria-hidden="true">
              <path d="M5 12h14M13 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </div>
    </footer>
  );

  return (
    <footer className="creator-footer">
      <div className="creator-footer-context">
        <button type="button" onClick={() => state().setWorkspace('edit')}>
          <Key>Esc</Key>
          <span>Return</span>
        </button>
        <BottomBarUtilityActions manifest={manifest} />
        {isFace && (
          <>
            <button type="button" disabled={!past || comparing} onClick={() => state().undoFace()}>
              <Key>Ctrl+Z</Key>
              <span>Undo</span>
            </button>
            <button type="button" disabled={!future || comparing} onClick={() => state().redoFace()}>
              <Key>Ctrl+Y</Key>
              <span>Redo</span>
            </button>
            <button
              type="button"
              aria-pressed={comparing}
              onPointerDown={e => {
                e.currentTarget.setPointerCapture(e.pointerId);
                state().beginFaceCompare();
              }}
              onPointerUp={() => state().endFaceCompare()}
              onPointerCancel={() => state().endFaceCompare()}
              onLostPointerCapture={() => state().endFaceCompare()}
              onBlur={() => state().endFaceCompare()}
              onKeyDown={e => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  state().beginFaceCompare();
                }
              }}
              onKeyUp={e => {
                if (e.key === ' ' || e.key === 'Enter') state().endFaceCompare();
              }}
            >
              <Key>C</Key>
              <span>{comparing ? 'Showing last saved point' : 'Hold to compare'}</span>
            </button>
            <button type="button" disabled={comparing} onClick={() => state().resetFaceRegion()}>
              <Key>R</Key>
              <span>Reset region</span>
            </button>
          </>
        )}
      </div>
      <div className="creator-footer-actions">
        <PresetIO manifest={manifest} />
        {!preview && (
          <button
            type="button"
            className="creator-primary-action"
            disabled={comparing}
            onClick={() => {
              state().applyFaceBaseline();
              state().setPreviewMode(true);
              state().showToast('Preview on · compare now returns to this point');
            }}
          >
            <Key>Space</Key>
            <span>Complete</span>
          </button>
        )}
      </div>
    </footer>
  );
}

function OutfitFooter({ manifest }: { manifest: Mo2Manifest | null }) {
  const hydrated = useCharacter(s => s.hydrated);
  const unrestricted = useCharacter(s => s.unrestrictedSlots);
  const garmentsVisible = useCharacter(s => s.garmentVisible);
  const input = useRef<HTMLInputElement>(null);
  const more = useRef<HTMLDetailsElement>(null);
  const busy = useRef(false);
  const [importing, setImporting] = useState(false);
  const { exportGlb, exportingGlb } = useGlbExport();
  const state = useCharacter.getState;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest('button, summary, a, input, textarea, select, [role="button"], [role="slider"], [contenteditable="true"]')
      )
        return;

      if (event.key.toLowerCase() === 't') {
        event.preventDefault();
        input.current?.click();
      } else if (event.key.toLowerCase() === 'v') {
        event.preventDefault();
        if (more.current) more.current.open = !more.current.open;
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        if (!requestOutfitSave()) state().showToast('Ready to upload current outfit to gallery.');
      } else if (event.key.toLowerCase() === 'f') {
        event.preventDefault();
        const ws = state().workspace;
        state().setWorkspace(ws === 'wardrobe' ? 'edit' : 'wardrobe');
      } else if (event.key === ' ' && !document.querySelector('dialog[open], details[open], [role="menu"]')) {
        event.preventDefault();
        state().setPreviewMode(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const importOutfit = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || busy.current) return;
    if (!state().hydrated) {
      state().showToast('Wait for your character to finish loading.');
      return;
    }
    busy.current = true;
    setImporting(true);
    try {
      if (!/\.json$/i.test(file.name))
        throw Error('Choose a .json outfit file. Character presets and .jslot files belong on the Presets page.');
      if (file.size > OUTFIT_SET_JSON_MAX_CHARS) throw Error('Outfit file is too large (32 KB maximum).');
      const recordFile = parseOutfitSetFile(await file.text());
      if (!recordFile) throw Error('Not a valid lyra-outfit file. Character presets must be loaded from the Presets page.');
      const listed = await listOutfitRecords();
      if (!listed.ok) throw Error(listed.message);
      const collision = findOutfitLabelCollision(listed.value, recordFile.label);
      if (collision && !window.confirm(`Replace saved outfit "${collision.label}"?`)) return;
      if (isOutfitLibraryFull(listed.value, collision?.id))
        throw Error('Outfit library is full. Delete a set before importing another.');
      const before = state();
      if (
        !sameOutfit(before.equipment, recordFile.equipment, before.assetSelection.clothingMesh, recordFile.clothingMesh) &&
        !window.confirm(`Import and apply "${recordFile.label}"? This replaces all worn gear.`)
      )
        return;
      const record = makeOutfitRecord({ ...recordFile, id: collision?.id });
      if (collision) record.createdAt = collision.createdAt;
      const saved = await saveOutfitRecord(record);
      if (!saved.ok)
        throw Error(
          saved.reason === 'quota'
            ? 'Storage is full. Outfit was not imported; worn gear is unchanged.'
            : saved.message
        );
      notifyOutfitsChanged();
      const current = state();
      if (
        !sameOutfit(before.equipment, current.equipment, before.assetSelection.clothingMesh, current.assetSelection.clothingMesh) &&
        !window.confirm('Your worn gear changed during import. Apply the saved outfit now?')
      ) {
        state().showToast(`SAVED ${saved.value.label}; worn gear unchanged`);
        return;
      }
      state().setEquip(
        Object.fromEntries(EQUIP_SLOTS.map(slot => [slot, saved.value.equipment[slot] ?? null])) as Record<
          EquipSlot,
          string | null
        >
      );
      state().setAssets({ clothingMesh: saved.value.clothingMesh ?? null });
      state().showToast(`IMPORTED ${saved.value.label}`);
    } catch (error) {
      state().showToast(error instanceof Error ? error.message : 'Outfit import failed. Worn gear is unchanged.');
    } finally {
      busy.current = false;
      setImporting(false);
    }
  };

  const clearGear = () => {
    if (!state().hydrated || !window.confirm('Clear all worn garments and accessories?')) return;
    state().setEquip(Object.fromEntries(EQUIP_SLOTS.map(slot => [slot, null])) as Record<EquipSlot, null>);
    state().setAssets({ clothingMesh: null });
    if (more.current) more.current.open = false;
  };

  return (
    <footer className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex min-h-[54px] flex-wrap md:flex-nowrap items-center justify-between gap-3 px-4 sm:px-8 py-2 md:py-0 select-none bg-gradient-to-t from-black/80 to-transparent">
      {/* ─────────────────────────────────────────────────────────────────────────────
          LEFT ACTIONS (Callouts 5 & 6 + Return + Watermark)
          ───────────────────────────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-3 sm:gap-5 text-xs text-[#cfcacf] flex-wrap">
          {/* Return button */}
          <button
            type="button"
            onClick={exitWardrobe}
            className="flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <span className="flex h-4 w-4 items-center justify-center rounded-[2px] border border-white/20 bg-[#5f5a5e]/70 font-mono text-[10px] font-medium text-[#eae5dc]">
              ↵
            </span>
            <span>Return</span>
          </button>

          {/* Cam Lock | Import | Export (moved from top bar) */}
          <BottomBarUtilityActions manifest={manifest} />

          {/* CALLOUT 5: [T] Import Outfit */}
          <input
            ref={input}
            type="file"
            accept=".json"
            aria-label="Import outfit JSON"
            hidden
            onChange={importOutfit}
          />
          <button
            type="button"
            disabled={!hydrated || importing}
            onClick={() => input.current?.click()}
            className="flex items-center gap-1.5 transition-colors hover:text-white disabled:opacity-40"
          >
            <Key>T</Key>
            <span>{importing ? 'Importing outfit…' : 'Import Outfit'}</span>
          </button>

          {/* CALLOUT 6: [V] More Options */}
          <details
            ref={more}
            className="relative"
            onKeyDown={event => {
              if (event.key === 'Escape' && !event.defaultPrevented && event.currentTarget.open) {
                event.stopPropagation();
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary')?.focus();
              }
            }}
          >
            <summary className="flex cursor-pointer list-none items-center gap-1.5 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#fff8ea]">
              <Key>V</Key>
              <span>More Options</span>
            </summary>
            <div
              role="group"
              aria-label="Outfit options"
              className="absolute bottom-7 left-0 z-30 flex min-w-[170px] flex-col gap-1 rounded-[2px] border border-white/10 bg-[#1e1e23]/95 p-1.5 shadow-2xl backdrop-blur-md"
            >
              <button
                type="button"
                disabled={!hydrated}
                onClick={clearGear}
                className="rounded-[1px] px-2 py-1.5 text-left text-xs text-[#e6e1d8] hover:bg-white/10"
              >
                Clear all gear
              </button>
              <button
                type="button"
                aria-pressed={unrestricted}
                onClick={() => state().toggleUnrestrictedSlots()}
                className="rounded-[1px] px-2 py-1.5 text-left text-xs text-[#e6e1d8] hover:bg-white/10"
              >
                Unrestricted slots
              </button>
              <button
                type="button"
                aria-pressed={!garmentsVisible}
                onClick={() => state().setGarmentVisible(!state().garmentVisible)}
                className="rounded-[1px] px-2 py-1.5 text-left text-xs text-[#e6e1d8] hover:bg-white/10"
              >
                Hide garments
              </button>
              <button
                type="button"
                disabled={!hydrated}
                onClick={() => {
                  if (!requestOutfitSave()) state().showToast('Saved current outfit');
                  if (more.current) more.current.open = false;
                }}
                className="rounded-[1px] px-2 py-1.5 text-left text-xs text-[#e6e1d8] hover:bg-white/10"
              >
                Save outfit set
              </button>
              <button
                type="button"
                disabled={exportingGlb}
                onClick={() => {
                  exportGlb();
                  if (more.current) more.current.open = false;
                }}
                className="rounded-[1px] px-2 py-1.5 text-left text-xs text-[#e6e1d8] hover:bg-white/10"
              >
                {exportingGlb ? 'Exporting GLB…' : 'Export GLB'}
              </button>
            </div>
          </details>
        </div>

        {/* Early Access Watermark */}
        <span className="font-mono text-[10px] tracking-wide text-[#7a7882]/80 select-none">
          ID: 0507582430
        </span>
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────────
          RIGHT ACTIONS (Callouts 10 & 11 + Gold Primary CTA)
          ───────────────────────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-4 sm:gap-6 text-xs text-[#cfcacf]">
        {/* CALLOUT 10: [R] Upload to the Gallery */}
        <button
          type="button"
          onClick={() => {
            if (!requestOutfitSave()) state().showToast('Uploading current outfit to the gallery…');
          }}
          className="flex items-center gap-1.5 transition-colors hover:text-white"
        >
          <Key>R</Key>
          <span>Upload to the Gallery</span>
        </button>

        {/* CALLOUT 11: [F] Outfit Plan */}
        <button
          type="button"
          onClick={() => {
            const ws = state().workspace;
            state().setWorkspace(ws === 'wardrobe' ? 'edit' : 'wardrobe');
          }}
          className="flex items-center gap-1.5 transition-colors hover:text-white"
        >
          <Key>F</Key>
          <span>Outfit Plan</span>
        </button>

        {/* Select */}
        <span className="hidden sm:inline-flex items-center gap-1 text-[#8f8d97]">
          <span className="text-[11px] font-mono">✕</span>
          <span>Select</span>
        </span>

        {/* Gold Preview Button */}
        <button
          type="button"
          onClick={() => {
            const cur = state().previewMode;
            state().setPreviewMode(!cur);
          }}
          className="flex items-center gap-2 rounded-sm bg-[#f7e6c4] px-3.5 py-1.5 text-xs font-semibold text-black shadow-md transition-all hover:bg-[#fff8ea] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          <span className="font-mono text-[10px] bg-black/20 px-1 rounded-[2px] text-black">Space</span>
          <span>Preview</span>
        </button>
      </div>
    </footer>
  );
}

function HairFooter({ manifest, onToggleImport }: { manifest: Mo2Manifest | null; onToggleImport?: () => void }) {
  const state = useCharacter.getState;
  const setPreviewMode = useCharacter(s => s.setPreviewMode);
  const preview = useCharacter(s => s.previewMode);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest('button, summary, a, input, textarea, select, [role="button"], [role="slider"], [contenteditable="true"]')
      )
        return;

      if (event.key.toLowerCase() === 'v') {
        event.preventDefault();
        onToggleImport?.();
      } else if (event.key.toLowerCase() === 't') {
        event.preventDefault();
        randomize();
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        state().showToast('Uploading customization data to the gallery…');
      } else if (event.code === 'Space') {
        event.preventDefault();
        setPreviewMode(!preview);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onToggleImport, preview, setPreviewMode]);

  const randomize = () => {
    const s = state();
    const meshes = s.assetCatalogues.hairMesh ?? [];
    if (meshes.length > 0) {
      const pick = meshes[Math.floor(Math.random() * meshes.length)];
      s.setAssets({ hairMesh: pick.id, ...(pick.pairedTextureId ? { hair: pick.pairedTextureId } : {}) });
      s.showToast(`Randomized hair: ${pick.label || pick.id}`);
    }
  };

  return (
    <footer className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex min-h-[54px] flex-wrap md:flex-nowrap items-center justify-between gap-3 px-4 sm:px-8 py-2 md:py-0 select-none bg-gradient-to-t from-black/80 to-transparent">
      {/* Left Actions */}
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-3 sm:gap-5 text-xs text-[#cfcacf] flex-wrap">
          {/* Return */}
          <button
            type="button"
            onClick={() => state().setWorkspace('edit')}
            className="flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <span className="flex h-4 w-4 items-center justify-center rounded-[2px] border border-white/20 bg-[#5f5a5e]/70 font-mono text-[10px] font-medium text-[#eae5dc]">
              ↵
            </span>
            <span>Return</span>
          </button>

          {/* Cam Lock | Import | Export (moved from top bar) */}
          <BottomBarUtilityActions manifest={manifest} />

          {/* [V] Import Customization Data */}
          <button
            type="button"
            onClick={onToggleImport}
            className="flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <Key>V</Key>
            <span>Import Customization Data</span>
          </button>

          {/* [T] Random */}
          <button
            type="button"
            onClick={randomize}
            className="flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <Key>T</Key>
            <span>Random</span>
          </button>
        </div>

        {/* Watermark */}
        <span className="font-mono text-[10px] tracking-wide text-[#7a7882]/80 select-none">
          ID: 0507582430
        </span>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-4 sm:gap-6 text-xs text-[#cfcacf]">
        {/* [R] Upload to the Gallery */}
        <button
          type="button"
          onClick={() => state().showToast('Uploading customization data to the gallery…')}
          className="flex items-center gap-1.5 transition-colors hover:text-white"
        >
          <Key>R</Key>
          <span>Upload to the Gallery</span>
        </button>

        {/* Select */}
        <span className="hidden sm:inline-flex items-center gap-1 text-[#8f8d97]">
          <span className="text-[11px] font-mono">✕</span>
          <span>Select</span>
        </span>

        {/* Gold Preview Button */}
        <button
          type="button"
          onClick={() => setPreviewMode(!preview)}
          className="flex items-center gap-2 rounded-sm bg-[#f7e6c4] px-3.5 py-1.5 text-xs font-semibold text-black shadow-md transition-all hover:bg-[#fff8ea] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          <span className="font-mono text-[10px] bg-black/20 px-1 rounded-[2px] text-black">Space</span>
          <span>Preview</span>
        </button>
      </div>
    </footer>
  );
}

function PhysiqueFooter({ manifest, onToggleImport }: { manifest: Mo2Manifest | null; onToggleImport?: () => void }) {
  const state = useCharacter.getState;
  const setPreviewMode = useCharacter(s => s.setPreviewMode);
  const preview = useCharacter(s => s.previewMode);
  const canUndo = useBodySlideStore(s => s.bodyPast.length > 0);
  const canRedo = useBodySlideStore(s => s.bodyFuture.length > 0);
  const comparing = useBodySlideStore(s => s.compareStartSnapshot !== null);
  const batchModalOpen = useBodySlideStore(s => s.batchModalOpen);
  const batchProgress = useBodySlideStore(s => s.batchProgress);
  const isBatchBuilding = useBodySlideStore(s => s.isBatchBuilding);
  const setBatchModalOpen = useBodySlideStore(s => s.setBatchModalOpen);
  const isDirty = usePhysiqueDirty();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest('button, summary, a, input, textarea, select, [role="button"], [role="slider"], [contenteditable="true"]')
      )
        return;

      const k = event.key.toLowerCase();
      if (k === 'v') {
        event.preventDefault();
        onToggleImport?.();
      } else if (k === 't') {
        event.preventDefault();
        resetPhysiqueToDefault();
      } else if (k === 'c') {
        event.preventDefault();
        beginPhysiqueCompare();
      } else if (event.code === 'Space') {
        event.preventDefault();
        setPreviewMode(!preview);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'c') endPhysiqueCompare();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      endPhysiqueCompare();
    };
  }, [onToggleImport, preview, setPreviewMode]);

  return (
    <>
      <BatchBuildModal
        isOpen={batchModalOpen}
        progress={batchProgress}
        onClose={() => setBatchModalOpen(false)}
      />
      <footer className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex min-h-[54px] flex-wrap md:flex-nowrap items-center justify-between gap-3 px-4 sm:px-8 py-2 md:py-0 select-none bg-gradient-to-t from-black/80 to-transparent">
        {/* Left Actions */}
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-3 sm:gap-4 text-xs text-[#cfcacf] flex-wrap">
            {/* Return */}
            <button
              type="button"
              onClick={() => state().setWorkspace('edit')}
              className="flex items-center gap-1.5 transition-colors hover:text-white"
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-[2px] border border-white/20 bg-[#5f5a5e]/70 font-mono text-[10px] font-medium text-[#eae5dc]">
                ↵
              </span>
              <span>Return</span>
            </button>

            {/* [Ctrl+Z] Undo */}
            <button
              type="button"
              disabled={!canUndo || comparing}
              onClick={() => undoPhysique()}
              className="flex items-center gap-1.5 transition-colors hover:text-white disabled:opacity-35 disabled:pointer-events-none"
              title="Undo previous Physique edit"
            >
              <Key>Ctrl+Z</Key>
              <span>Undo</span>
            </button>

            {/* [Ctrl+Y] Redo */}
            <button
              type="button"
              disabled={!canRedo || comparing}
              onClick={() => redoPhysique()}
              className="flex items-center gap-1.5 transition-colors hover:text-white disabled:opacity-35 disabled:pointer-events-none"
              title="Redo Physique edit"
            >
              <Key>Ctrl+Y</Key>
              <span>Redo</span>
            </button>

            {/* Revert to Recent Save */}
            <button
              type="button"
              disabled={!isDirty || comparing}
              onClick={() => revertPhysiqueToSaved()}
              className="flex items-center gap-1.5 transition-colors hover:text-[#e0a898] disabled:opacity-35 disabled:pointer-events-none"
              title="Discard unsaved tweaks and return to your last saved Physique"
            >
              <span>Revert to Save</span>
            </button>

            {/* [T] Reset Default */}
            <button
              type="button"
              disabled={comparing}
              onClick={() => resetPhysiqueToDefault()}
              className="flex items-center gap-1.5 transition-colors hover:text-white disabled:opacity-35 disabled:pointer-events-none"
              title="Reset all Physique sliders to clean _0 default (Ctrl+Z to undo)"
            >
              <Key>T</Key>
              <span>Default</span>
            </button>

            {/* [V] Import Customization Data */}
            <button
              type="button"
              onClick={onToggleImport}
              className="hidden lg:flex items-center gap-1.5 transition-colors hover:text-white"
            >
              <Key>V</Key>
              <span>Import</span>
            </button>

            {/* Cam Lock | Import | Export (moved from top bar) */}
            <BottomBarUtilityActions manifest={manifest} />
          </div>

          {/* Watermark */}
          <span className="font-mono text-[10px] tracking-wide text-[#7a7882]/80 select-none">
            ID: 0507582430
          </span>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-3 sm:gap-5 text-xs text-[#cfcacf]">
          {/* [C] Hold to Compare vs Saved */}
          <button
            type="button"
            aria-pressed={comparing}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              beginPhysiqueCompare();
            }}
            onPointerUp={() => endPhysiqueCompare()}
            onPointerCancel={() => endPhysiqueCompare()}
            onLostPointerCapture={() => endPhysiqueCompare()}
            onBlur={() => endPhysiqueCompare()}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                beginPhysiqueCompare();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') endPhysiqueCompare();
            }}
            className="hidden sm:flex items-center gap-1.5 transition-colors hover:text-white"
            title="Hold to compare current draft with your last saved Physique"
          >
            <Key>C</Key>
            <span>{comparing ? 'Showing saved' : 'Hold to compare'}</span>
          </button>

          {/* Save Physique & Fit All Outfits */}
          <button
            type="button"
            disabled={isBatchBuilding}
            onClick={() => void saveAndBatchBuildPhysique()}
            title="Save Physique checkpoint & conform all 51 wardrobe outfits"
            className={
              isDirty
                ? 'flex items-center gap-1.5 rounded-sm border border-[#fff8ea] bg-[#f2dcae]/25 px-3 py-1.5 text-xs font-semibold text-[#f5e6c8] shadow-[0_0_12px_rgba(255,248,234,0.3)] transition-all hover:bg-[#f2dcae]/35 disabled:opacity-50'
                : 'flex items-center gap-1.5 rounded-sm border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#d4d3d9] transition-all hover:border-[#f7e6c4]/50 hover:text-white disabled:opacity-50'
            }
          >
            <span className="text-[#fff8ea]">✦</span>
            <span>{isDirty ? 'Save Physique' : 'Save & Fit Outfits'}</span>
          </button>

          {/* Gold Preview Button */}
          <button
            type="button"
            onClick={() => setPreviewMode(!preview)}
            className="flex items-center gap-2 rounded-sm bg-[#f7e6c4] px-3.5 py-1.5 text-xs font-semibold text-black shadow-md transition-all hover:bg-[#fff8ea] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
          >
            <span className="font-mono text-[10px] bg-black/20 px-1 rounded-[2px] text-black">Space</span>
            <span>Preview</span>
          </button>
        </div>
      </footer>
    </>
  );
}

function FeaturesFooter({ manifest, onToggleImport }: { manifest: Mo2Manifest | null; onToggleImport?: () => void }) {
  const state = useCharacter.getState;
  const setPreviewMode = useCharacter(s => s.setPreviewMode);
  const preview = useCharacter(s => s.previewMode);
  const comparing = useCharacter(s => s.faceCompareStart !== null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest('button, summary, a, input, textarea, select, [role="button"], [role="slider"], [contenteditable="true"]')
      )
        return;

      if (event.key.toLowerCase() === 'v') {
        event.preventDefault();
        onToggleImport?.();
      } else if (event.key.toLowerCase() === 't') {
        event.preventDefault();
        randomize();
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        state().showToast('Uploading customization data to the gallery…');
      } else if (event.code === 'Space') {
        event.preventDefault();
        state().applyFaceBaseline();
        setPreviewMode(!preview);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onToggleImport, preview, setPreviewMode]);

  const randomize = () => {
    state().randomizeFaceSculpt();
    state().showToast('Randomized facial sculpt');
  };

  return (
    <footer className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex min-h-[54px] flex-wrap md:flex-nowrap items-center justify-between gap-3 px-4 sm:px-8 py-2 md:py-0 select-none bg-gradient-to-t from-black/80 to-transparent">
      {/* Left Actions */}
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-3 sm:gap-5 text-xs text-[#cfcacf] flex-wrap">
          {/* Return */}
          <button
            type="button"
            onClick={() => state().setWorkspace('edit')}
            className="flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <span className="flex h-4 w-4 items-center justify-center rounded-[2px] border border-white/20 bg-[#5f5a5e]/70 font-mono text-[10px] font-medium text-[#eae5dc]">
              ↵
            </span>
            <span>Return</span>
          </button>

          {/* Cam Lock | Import | Export (moved from top bar) */}
          <BottomBarUtilityActions manifest={manifest} />

          {/* [V] Import Customization Data */}
          <button
            type="button"
            onClick={onToggleImport}
            className="flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <Key>V</Key>
            <span>Import Customization Data</span>
          </button>

          {/* [T] Random */}
          <button
            type="button"
            onClick={randomize}
            className="flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <Key>T</Key>
            <span>Random</span>
          </button>

          {/* [C] Hold to Compare */}
          <button
            type="button"
            aria-pressed={comparing}
            onPointerDown={e => {
              e.currentTarget.setPointerCapture(e.pointerId);
              state().beginFaceCompare();
            }}
            onPointerUp={() => state().endFaceCompare()}
            onPointerCancel={() => state().endFaceCompare()}
            className="hidden lg:flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <Key>C</Key>
            <span>{comparing ? 'Comparing' : 'Compare'}</span>
          </button>
        </div>

        {/* Watermark */}
        <span className="font-mono text-[10px] tracking-wide text-[#7a7882]/80 select-none">
          ID: 0507582430
        </span>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-4 sm:gap-6 text-xs text-[#cfcacf]">
        {/* [R] Upload to the Gallery */}
        <button
          type="button"
          onClick={() => state().showToast('Uploading customization data to the gallery…')}
          className="flex items-center gap-1.5 transition-colors hover:text-white"
        >
          <Key>R</Key>
          <span>Upload to the Gallery</span>
        </button>

        {/* Select */}
        <span className="hidden sm:inline-flex items-center gap-1 text-[#8f8d97]">
          <span className="text-[11px] font-mono">✕</span>
          <span>Select</span>
        </span>

        {/* Gold Preview Button (Image 2 Match) */}
        <button
          type="button"
          onClick={() => {
            state().applyFaceBaseline();
            setPreviewMode(!preview);
          }}
          className="flex items-center gap-2 rounded-sm bg-[#f7e6c4] px-3.5 py-1.5 text-xs font-semibold text-black shadow-md transition-all hover:bg-[#fff8ea] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          <span className="font-mono text-[10px] bg-black/20 px-1 rounded-[2px] text-black">Space</span>
          <span>Preview</span>
        </button>
      </div>
    </footer>
  );
}

function MakeupFooter({ manifest, onToggleImport }: { manifest: Mo2Manifest | null; onToggleImport?: () => void }) {
  const state = useCharacter.getState;
  const setPreviewMode = useCharacter(s => s.setPreviewMode);
  const preview = useCharacter(s => s.previewMode);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest('button, summary, a, input, textarea, select, [role="button"], [role="slider"], [contenteditable="true"]')
      )
        return;

      if (event.key.toLowerCase() === 'v') {
        event.preventDefault();
        onToggleImport?.();
      } else if (event.key.toLowerCase() === 't') {
        event.preventDefault();
        randomize();
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        state().showToast('Uploading customization data to the gallery…');
      } else if (event.code === 'Space') {
        event.preventDefault();
        setPreviewMode(!preview);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onToggleImport, preview, setPreviewMode]);

  const randomize = () => {
    const s = state();
    const brows = s.assetCatalogues.brows ?? [];
    if (brows.length > 0) {
      const pick = brows[Math.floor(Math.random() * brows.length)];
      s.setAssets({ brows: pick.id });
      s.showToast(`Randomized eyebrows: ${pick.label || pick.file}`);
    }
  };

  return (
    <footer className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex min-h-[54px] flex-wrap md:flex-nowrap items-center justify-between gap-3 px-4 sm:px-8 py-2 md:py-0 select-none bg-gradient-to-t from-black/80 to-transparent">
      {/* Left Actions */}
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-3 sm:gap-5 text-xs text-[#cfcacf] flex-wrap">
          {/* Return */}
          <button
            type="button"
            onClick={() => state().setWorkspace('edit')}
            className="flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <span className="flex h-4 w-4 items-center justify-center rounded-[2px] border border-white/20 bg-[#5f5a5e]/70 font-mono text-[10px] font-medium text-[#eae5dc]">
              ↵
            </span>
            <span>Return</span>
          </button>

          {/* Cam Lock | Import | Export (moved from top bar) */}
          <BottomBarUtilityActions manifest={manifest} />

          {/* [V] Import Customization Data */}
          <button
            type="button"
            onClick={onToggleImport}
            className="flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <Key>V</Key>
            <span>Import Customization Data</span>
          </button>

          {/* [T] Random */}
          <button
            type="button"
            onClick={randomize}
            className="flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <Key>T</Key>
            <span>Random</span>
          </button>
        </div>

        {/* Watermark */}
        <span className="font-mono text-[10px] tracking-wide text-[#7a7882]/80 select-none">
          ID: 0507582430
        </span>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-4 sm:gap-6 text-xs text-[#cfcacf]">
        {/* [R] Upload to the Gallery */}
        <button
          type="button"
          onClick={() => state().showToast('Uploading customization data to the gallery…')}
          className="flex items-center gap-1.5 transition-colors hover:text-white"
        >
          <Key>R</Key>
          <span>Upload to the Gallery</span>
        </button>

        {/* Select */}
        <span className="hidden sm:inline-flex items-center gap-1 text-[#8f8d97]">
          <span className="text-[11px] font-mono">✕</span>
          <span>Select</span>
        </span>

        {/* Gold Preview Button (Image 2 & 3 Match) */}
        <button
          type="button"
          onClick={() => setPreviewMode(!preview)}
          className="flex items-center gap-2 rounded-sm bg-[#f7e6c4] px-3.5 py-1.5 text-xs font-semibold text-black shadow-md transition-all hover:bg-[#fff8ea] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          <span className="font-mono text-[10px] bg-black/20 px-1 rounded-[2px] text-black">Space</span>
          <span>Preview</span>
        </button>
      </div>
    </footer>
  );
}

function IconHelper({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2 C8 2 4.5 4.5 3 6.5 C2.5 7.2 3 8 4 8 L20 8 C21 8 21.5 7.2 21 6.5 C19.5 4.5 16 2 12 2 Z" />
      <circle cx="12" cy="13" r="5" />
      <circle cx="10" cy="12" r="1.2" fill="#15161b" />
      <circle cx="14" cy="12" r="1.2" fill="#15161b" />
      <path d="M10.5 15 C11.2 15.8 12.8 15.8 13.5 15" stroke="#15161b" strokeWidth="1.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function PresetFooter({ manifest }: { manifest: Mo2Manifest | null }) {
  const state = useCharacter.getState;
  const deleteSelectedSlot = usePresetUiStore((s) => s.deleteSelectedSlot);
  const startRename = usePresetUiStore((s) => s.startRename);
  const retakeCoverImage = usePresetUiStore((s) => s.retakeCoverImage);
  const applySelectedSlot = usePresetUiStore((s) => s.applySelectedSlot);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest('button, summary, a, input, textarea, select, [role="button"], [role="slider"], [contenteditable="true"]')
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === 'x') {
        event.preventDefault();
        deleteSelectedSlot();
      } else if (key === 'r') {
        event.preventDefault();
        startRename();
      } else if (key === 'f') {
        event.preventDefault();
        void retakeCoverImage();
      } else if (event.code === 'Space') {
        event.preventDefault();
        applySelectedSlot();
        state().setPrimaryTab('FACE SHAPE');
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteSelectedSlot, startRename, retakeCoverImage, applySelectedSlot, state]);

  const handleEditFace = () => {
    applySelectedSlot();
    state().setPrimaryTab('FACE SHAPE');
  };

  return (
    <footer className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex min-h-[54px] flex-wrap md:flex-nowrap items-center justify-between gap-3 px-4 sm:px-8 py-2 md:py-0 select-none bg-gradient-to-t from-black/80 to-transparent">
      {/* ── Left Actions (Helper + Return + Watermark ID: 1007029704) ── */}
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-3 sm:gap-5 text-xs text-[#cfcacf] flex-wrap">
          {/* Helper button */}
          <button
            type="button"
            onClick={() => state().showToast('Character Creator Guide & Assistant')}
            className="flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <IconHelper className="h-4 w-4 text-[#f7e6c4]" />
            <span>Helper</span>
          </button>

          {/* Cam Lock | Import | Export (moved from top bar) */}
          <BottomBarUtilityActions manifest={manifest} />

          {/* Return */}
          <button
            type="button"
            onClick={() => state().setWorkspace('edit')}
            className="flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <span className="flex h-4 w-4 items-center justify-center rounded-[2px] border border-white/20 bg-[#5f5a5e]/70 font-mono text-[10px] font-medium text-[#eae5dc]">
              ↵
            </span>
            <span>Return</span>
          </button>
        </div>

        {/* Watermark */}
        <span className="font-mono text-[10px] tracking-wide text-[#7a7882]/80 select-none">
          ID: 0507582430
        </span>
      </div>

      {/* ── Center-Right & Far-Right Actions ── */}
      <div className="flex items-center gap-4 sm:gap-6 text-xs text-[#cfcacf]">
        {/* [X] Delete */}
        <button
          type="button"
          onClick={() => deleteSelectedSlot()}
          className="flex items-center gap-1.5 transition-colors hover:text-white"
        >
          <Key>X</Key>
          <span>Delete</span>
        </button>

        {/* [R] Rename */}
        <button
          type="button"
          onClick={() => startRename()}
          className="flex items-center gap-1.5 transition-colors hover:text-white"
        >
          <Key>R</Key>
          <span>Rename</span>
        </button>

        {/* [F] Retake Cover Image */}
        <button
          type="button"
          onClick={() => void retakeCoverImage()}
          className="flex items-center gap-1.5 transition-colors hover:text-white"
        >
          <Key>F</Key>
          <span>Retake Cover Image</span>
        </button>

        {/* Far-Right Primary CTA: [Space] Edit Face */}
        <button
          type="button"
          onClick={handleEditFace}
          className="flex items-center gap-2 rounded-sm bg-[#f7e6c4] px-3.5 py-1.5 text-xs font-semibold text-black shadow-md transition-all hover:bg-[#fff8ea] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          <span className="font-mono text-[10px] bg-black/20 px-1 rounded-[2px] text-black">Space</span>
          <span>Edit Face</span>
        </button>
      </div>
    </footer>
  );
}
