'use client';

import React from 'react';
import { useCharacter } from '@/lib/store';
import { BracketSlider } from '@/components/hud/common/BracketSlider';
import type { SculptBrushMode } from '@/lib/head/sculptBrush';
import { cn } from '@/lib/cn';

const BRUSH_MODES: ReadonlyArray<{ id: SculptBrushMode; label: string }> = [
  { id: 'move', label: 'Grab' },
  { id: 'smooth', label: 'Smooth' },
  { id: 'inflate', label: 'Inflate' },
  { id: 'deflate', label: 'Pinch' },
];

export function WuxiaSculptBrushPanel() {
  const mode = useCharacter((s) => s.sculptBrushMode);
  const setMode = useCharacter((s) => s.setSculptBrushMode);
  const radius = useCharacter((s) => s.sculptBrushRadius);
  const setRadius = useCharacter((s) => s.setSculptBrushRadius);
  const strength = useCharacter((s) => s.sculptBrushStrength);
  const setStrength = useCharacter((s) => s.setSculptBrushStrength);
  const symmetry = useCharacter((s) => s.sculptBrushSymmetry);
  const setSymmetry = useCharacter((s) => s.setSculptBrushSymmetry);
  const resetBrush = useCharacter((s) => s.resetSculptBrush);
  const showMesh = useCharacter((s) => s.showMesh);
  const setShowMesh = useCharacter((s) => s.setShowMesh);

  return (
    <div className="flex flex-col w-full space-y-4 select-none text-on-surface pointer-events-auto">
      {/* Header (matches Stitch 02f) */}
      <div className="flex items-baseline justify-between border-b border-outline-variant pb-2">
        <h1 className="font-headline text-[16px] font-medium text-on-surface">
          3D Mesh Sculpt
        </h1>
        <span className="font-mono text-[10px] text-primary">
          {symmetry ? 'MIRROR X' : 'SINGLE'}
        </span>
      </div>

      {/* 4-Column Brush Mode Segmented Selector */}
      <div className="space-y-1.5">
        <span className="block font-label text-[12px] text-on-surface-variant">
          Brush Mode
        </span>
        <div className="grid grid-cols-4 gap-1 p-1 rounded bg-surface border border-outline-variant">
          {BRUSH_MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={cn(
                  'min-h-8 rounded-sm flex flex-col items-center justify-center gap-0.5 transition-colors',
                  active
                    ? 'bg-surface-container-high text-on-surface border border-primary'
                    : 'text-on-surface-variant hover:text-on-surface',
                )}
              >
                <svg
                  viewBox="0 0 24 24"
                  className={cn('w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]', active && 'text-primary')}
                  aria-hidden="true"
                >
                  {m.id === 'move' && (
                    <path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20" strokeLinecap="round" strokeLinejoin="round" />
                  )}
                  {m.id === 'smooth' && (
                    <path d="M2 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0" strokeLinecap="round" />
                  )}
                  {m.id === 'inflate' && (
                    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" strokeLinecap="round" strokeLinejoin="round" />
                  )}
                  {m.id === 'deflate' && (
                    <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" strokeLinecap="round" strokeLinejoin="round" />
                  )}
                </svg>
                <span className="font-mono text-[10px]">{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Brush Radius & Strength Sliders */}
      <div className="space-y-3">
        <BracketSlider
          label="Brush Radius"
          value={radius * 1000}
          min={5}
          max={80}
          step={1}
          display={`${Math.round(radius * 1000)} px`}
          onChange={(mm) => setRadius(mm / 1000)}
        />
        <BracketSlider
          label="Brush Strength"
          value={strength}
          min={0.05}
          max={1}
          step={0.05}
          display={`${Math.round(strength * 100)}%`}
          onChange={setStrength}
        />
      </div>

      <div className="border-t border-outline-variant" />

      {/* X-Axis Symmetry Toggle Switch */}
      <button
        type="button"
        role="switch"
        aria-checked={symmetry}
        onClick={() => setSymmetry(!symmetry)}
        className="w-full min-h-10 px-2.5 rounded bg-surface-container border border-outline-variant flex items-center justify-between hover:bg-surface-container-high transition-colors"
      >
        <span className="inline-flex items-center gap-2">
          <svg viewBox="0 0 24 24" className="w-4 h-4 text-primary fill-none stroke-current stroke-[1.5]" aria-hidden="true">
            <path d="M12 3v18M8 7l-5 5 5 5V7zM16 7l5 5-5 5V7z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="font-label text-[12px] text-on-surface">X-Axis Symmetry</span>
        </span>
        <span
          className={cn(
            'w-8 h-4 rounded-full p-0.5 flex items-center transition-colors',
            symmetry ? 'bg-primary justify-end' : 'bg-surface-container-high justify-start border border-outline-variant',
          )}
        >
          <span className={cn('w-3 h-3 rounded-full', symmetry ? 'bg-on-primary' : 'bg-on-surface-variant')} />
        </span>
      </button>

      {/* Undo / Wireframe & Reset Sculpt */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setShowMesh(!showMesh)}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 min-h-9 px-2.5 rounded border font-label text-[12px] transition-colors',
            showMesh
              ? 'bg-surface-container-high text-primary border-primary'
              : 'bg-surface-container text-on-surface border-outline-variant hover:bg-surface-container-high',
          )}
        >
          <span>Wireframe</span>
        </button>
        <button
          type="button"
          onClick={() => {
            resetBrush();
            useCharacter.getState().showToast('Cleared brush sculpt deltas');
          }}
          className="inline-flex items-center justify-center gap-1.5 min-h-9 px-2.5 rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high font-label text-[12px] transition-colors"
        >
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-on-surface-variant fill-none stroke-current stroke-[1.5]" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M3 3v5h5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>Reset Sculpt</span>
        </button>
      </div>
    </div>
  );
}
