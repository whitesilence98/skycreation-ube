'use client';

import { useEffect, useState } from 'react';
import {
  PER_LIGHT_PRESETS,
  STUDIO_RIG_PRESETS,
  useStudioRigStore,
} from '@/lib/studioRigStore';
import { cn } from '@/lib/cn';

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current stroke-[1.7]" aria-hidden>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current stroke-[1.7]" aria-hidden>
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-6.5 0-10-8-10-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19" />
      <path d="M1 1l22 22" strokeLinecap="round" />
    </svg>
  );
}

export function StudioRigInspector() {
  const editMode = useStudioRigStore((s) => s.editMode);
  const focusActive = useStudioRigStore((s) => s.focusActive);
  const setEditMode = useStudioRigStore((s) => s.setEditMode);
  const setFocusActive = useStudioRigStore((s) => s.setFocusActive);
  const items = useStudioRigStore((s) => s.items);
  const itemOrder = useStudioRigStore((s) => s.itemOrder);
  const selectedId = useStudioRigStore((s) => s.selectedId);
  const activeRigPreset = useStudioRigStore((s) => s.activeRigPreset);
  const selectItem = useStudioRigStore((s) => s.selectItem);
  const toggleVisible = useStudioRigStore((s) => s.toggleVisible);
  const updateItem = useStudioRigStore((s) => s.updateItem);
  const resetItem = useStudioRigStore((s) => s.resetItem);
  const applyLightPreset = useStudioRigStore((s) => s.applyLightPreset);
  const applyRigPreset = useStudioRigStore((s) => s.applyRigPreset);

  const [showAllList, setShowAllList] = useState(false);

  const selected = selectedId ? items[selectedId] : null;
  const hiddenCount = itemOrder.filter((id) => items[id] && !items[id].visible).length;

  useEffect(() => {
    if (!editMode) return;
    const isTypingTarget = (el: EventTarget | null) => {
      const target = el as HTMLElement | null;
      return Boolean(
        target &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable),
      );
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if ((e.key === 'f' || e.key === 'F') && !e.repeat) {
        e.preventDefault();
        setFocusActive(true);
        return;
      }
      if (e.key === 'Escape') {
        setFocusActive(false);
        setEditMode(false);
        setShowAllList(false);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        setFocusActive(false);
      }
    };
    const onBlur = () => setFocusActive(false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [editMode, setEditMode, setFocusActive]);

  if (itemOrder.length === 0 || !editMode) return null;

  return (
    <>
      {/* Standalone Top-Center Mode Pill */}
      <div className="pointer-events-auto fixed top-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2.5 h-[40px] px-3.5 rounded-md bg-surface-container-low/85 backdrop-blur-[18px] border border-primary/50 shadow-lg">
        <span className="w-2 h-2 rounded-full bg-primary" />
        <span className="font-mono text-[11px] font-medium tracking-wider text-on-surface uppercase">
          Studio Props Mode
        </span>
        <span className="h-3.5 w-px bg-outline-variant" />
        <span className="font-mono text-[10px] text-on-surface-variant">
          Click any 3D prop or light
        </span>
        <button
          type="button"
          onClick={() => {
            setEditMode(false);
            setShowAllList(false);
          }}
          className="ml-1 inline-flex items-center gap-1 min-h-[26px] px-2 rounded-sm bg-surface-container border border-outline-variant font-mono text-[10px] text-on-surface hover:border-primary transition-colors"
        >
          <span>Exit</span>
          <kbd className="text-on-surface-variant">Esc</kbd>
        </button>
      </div>

      <aside
        aria-label="Studio Item Inspector"
        className="pointer-events-auto fixed top-[68px] right-[60px] z-30 flex max-h-[calc(100vh-148px)] w-[280px] flex-col gap-2.5 overflow-y-auto scrollbar-none rounded-md border border-[#f2dcae]/30 bg-[#121216]/88 p-3 font-mono backdrop-blur-[18px] shadow-xl"
      >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#f2dcae]/18 pb-1.5">
        <span className="truncate text-[10px] font-medium tracking-[0.12em] text-[#fffdfa] uppercase">
          {selected ? selected.label : 'STUDIO PROPS & LIGHTS'}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowAllList((v) => !v)}
            className={cn(
              'min-h-[24px] rounded-[2px] border px-1.5 text-[10px] tracking-wider transition-colors',
              showAllList
                ? 'border-[#eac87f]/70 bg-[#eac87f]/18 text-[#fffdfa]'
                : 'border-[#f2dcae]/20 text-[#cfc5b2] hover:text-white',
            )}
          >
            ALL ({itemOrder.length})
          </button>
          <button
            type="button"
            aria-label="Close studio inspector"
            onClick={() => {
              setEditMode(false);
              setShowAllList(false);
            }}
            className="flex h-6 w-6 items-center justify-center rounded-[2px] border border-[#f2dcae]/20 text-[12px] text-[#cfc5b2] hover:border-[#f2dcae]/50 hover:text-white"
          >
            ×
          </button>
        </div>
      </div>

      {/* Selected Item Controls */}
      {selected && (
        <div className="flex flex-col gap-2 rounded-xs border border-[#eac87f]/35 bg-black/50 p-2.5">
          <div className="flex items-center justify-end gap-2 border-b border-[#f2dcae]/15 pb-1.5">
            <button
              type="button"
              onClick={() => resetItem(selected.id)}
              className="min-h-[24px] rounded-[2px] border border-[#f2dcae]/25 px-1.5 text-[10px] text-[#d8c39c] hover:border-[#f2dcae]/55 hover:text-white"
            >
              RESET
            </button>
          </div>

          {!selected.visible ? (
            <p className="text-[10px] text-[#bdb5a6]">
              Hidden &amp; disabled. Hold F and click the eye icon to re-enable.
            </p>
          ) : selected.interactType === 'light' ? (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-1">
                {PER_LIGHT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyLightPreset(selected.id, p.id)}
                    className="min-h-[24px] rounded-[2px] border border-[#f2dcae]/20 bg-black/40 px-1.5 text-[10px] text-[#d8c39c] hover:border-[#eac87f]/60 hover:text-white"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <label className="flex flex-col gap-1">
                <span className="flex items-center justify-between text-[10px] text-[#cfc5b2]">
                  <span>INTENSITY</span>
                  <span className="text-[#fff8ea]">{Math.round(selected.intensity * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.05}
                  value={selected.intensity}
                  onChange={(e) =>
                    updateItem(selected.id, { intensity: parseFloat(e.target.value) })
                  }
                  className="h-2 w-full accent-[#eac87f]"
                />
              </label>

              <label className="flex items-center justify-between text-[10px] text-[#cfc5b2]">
                <span>COLOR</span>
                <input
                  type="color"
                  value={selected.color}
                  onChange={(e) => updateItem(selected.id, { color: e.target.value })}
                  className="h-6 w-12 cursor-pointer rounded-[2px] border border-[#f2dcae]/30 bg-transparent"
                />
              </label>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <label className="flex items-center justify-between text-[10px] text-[#cfc5b2]">
                <span>COLOR / TINT</span>
                <input
                  type="color"
                  value={selected.color}
                  onChange={(e) => updateItem(selected.id, { color: e.target.value })}
                  className="h-6 w-12 cursor-pointer rounded-[2px] border border-[#f2dcae]/30 bg-transparent"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="flex items-center justify-between text-[10px] text-[#cfc5b2]">
                  <span>ROUGHNESS</span>
                  <span className="text-[#fff8ea]">{Math.round(selected.roughness * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.02}
                  value={selected.roughness}
                  onChange={(e) =>
                    updateItem(selected.id, { roughness: parseFloat(e.target.value) })
                  }
                  className="h-2 w-full accent-[#eac87f]"
                />
              </label>

              {selected.supportsImage && (
                <div className="flex flex-col gap-1.5 border-t border-[#f2dcae]/15 pt-1.5">
                  <span className="text-[10px] text-[#cfc5b2]">CUSTOM BACKDROP IMAGE</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const url = URL.createObjectURL(file);
                      updateItem(selected.id, { imageUrl: url });
                    }}
                    className="block w-full text-[10px] text-[#bdb5a6] file:mr-2 file:min-h-[24px] file:rounded-[2px] file:border file:border-[#f2dcae]/30 file:bg-black/50 file:px-2 file:text-[10px] file:text-[#fff8ea]"
                  />
                  {selected.imageUrl && (
                    <button
                      type="button"
                      onClick={() => updateItem(selected.id, { imageUrl: null })}
                      className="min-h-[24px] self-start rounded-[2px] border border-[#f2dcae]/25 px-2 text-[10px] text-[#d8c39c] hover:text-white"
                    >
                      CLEAR IMAGE
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Full-Studio Presets + All Lights & Props List */}
      {showAllList && (
        <div className="flex flex-col gap-2 border-t border-[#f2dcae]/16 pt-2">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-medium tracking-wide text-[#d8c39c]">
              STUDIO RIG PRESETS
            </span>
            <div className="flex flex-wrap gap-1">
              {STUDIO_RIG_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyRigPreset(p.id)}
                  className={cn(
                    'min-h-[24px] rounded-[2px] border px-2 py-0.5 text-[10px] tracking-wider transition-colors',
                    activeRigPreset === p.id
                      ? 'border-[#f7e6c4]/70 bg-[#f7e6c4]/18 text-[#fffdfa]'
                      : 'border-[#f2dcae]/20 bg-black/40 text-[#c9bfa9] hover:border-[#f2dcae]/40 hover:text-white',
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex max-h-44 flex-col gap-1 overflow-y-auto scrollbar-none">
            {itemOrder.map((id) => {
              const item = items[id];
              if (!item) return null;
              const isSel = selectedId === id;
              return (
                <div
                  key={id}
                  className={cn(
                    'flex min-h-[28px] items-center justify-between gap-1.5 rounded-[2px] border px-2 py-1 transition-colors',
                    isSel
                      ? 'border-[#eac87f]/70 bg-[#eac87f]/14 text-[#fffdfa]'
                      : 'border-[#f2dcae]/12 bg-black/35 text-[#cfc5b2] hover:border-[#f2dcae]/30',
                    !item.visible && 'opacity-55',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => selectItem(isSel ? null : id)}
                    className="flex min-h-[24px] min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                      style={{ backgroundColor: item.visible ? item.color : '#222' }}
                      aria-hidden
                    />
                    <span className="truncate text-[10px] tracking-wide">{item.label}</span>
                  </button>
                  <button
                    type="button"
                    title={item.visible ? 'Hide & disable' : 'Show & enable'}
                    aria-label={item.visible ? `Hide ${item.label}` : `Show ${item.label}`}
                    onClick={() => toggleVisible(id)}
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border transition-colors',
                      item.visible
                        ? 'border-[#f2dcae]/20 text-[#e8c98e] hover:border-[#f2dcae]/50'
                        : 'border-white/10 text-[#7d7569] hover:text-white',
                    )}
                  >
                    <EyeIcon visible={item.visible} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
      </aside>
    </>
  );
}
