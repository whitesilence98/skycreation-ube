'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useCharacter } from '@/lib/store';
import { ANATOMY_PARAMS, type AnatomyParamId } from '@/lib/anatomy/params';
import { BracketSlider } from '@/components/hud/common/BracketSlider';
import { cn } from '@/lib/cn';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { BodySlidePanel } from '@/components/hud/bodyslide/BodySlidePanel';
import { HandsPanel } from '@/components/hud/bodyslide/HandsPanel';
import { FeetPanel } from '@/components/hud/bodyslide/FeetPanel';
import { useBodySlideStore } from '@/lib/bodyslide/store';
import {
  beginPhysiqueEdit,
  endPhysiqueEdit,
  recordPhysiqueStep,
  revertPhysiqueToSaved,
  saveAndBatchBuildPhysique,
  usePhysiqueDirty,
} from '@/lib/bodyslide/physiqueHistory';

const PROPORTION_SLIDERS: { id: AnatomyParamId; customLabel: string }[] = [
  { id: 'body.heightCm', customLabel: 'Height' },
  { id: 'body.shoulderWidth', customLabel: 'Shoulder Width' },
  { id: 'body.waistSize', customLabel: 'Waist' },
  { id: 'body.hipWidth', customLabel: 'Hip Width' },
  { id: 'body.headScale', customLabel: 'Head Scale' },
  { id: 'body.armLength', customLabel: 'Arm Length' },
  { id: 'body.legLength', customLabel: 'Leg Length' },
  { id: 'body.handSize', customLabel: 'Hand Size' },
  { id: 'body.fingerLength', customLabel: 'Finger Length' },
  { id: 'body.footSize', customLabel: 'Foot Size' },
];

const CONTOUR_SLIDERS: { id: AnatomyParamId; customLabel: string }[] = [
  { id: 'body.chestSize', customLabel: 'Chest' },
  { id: 'body.thighWidth', customLabel: 'Thighs' },
  { id: 'body.buttSize', customLabel: 'Butt Volume' },
  { id: 'body.belly', customLabel: 'Belly Softness' },
  { id: 'body.fat', customLabel: 'Body Fat' },
];

function BodyShapeSlider({ id, customLabel }: { id: AnatomyParamId; customLabel?: string }) {
  const value = useCharacter((s) => s.anatomy[id]);
  const p = ANATOMY_PARAMS.find((entry) => entry.id === id)!;
  const s = useCharacter.getState;
  const isHeight = id === 'body.heightCm';
  return (
    <div
      onDoubleClick={() => recordPhysiqueStep(() => s().setAnatomy(id, p.default))}
      title={`Double-click to reset ${customLabel ?? p.label}`}
    >
      <BracketSlider
        label={customLabel ?? p.label}
        min={p.min}
        max={p.max}
        step={p.step}
        value={value}
        display={isHeight ? `${value.toFixed(1)} cm` : `${Math.round(value)}%`}
        onChangeStart={beginPhysiqueEdit}
        onChange={(v) => s().setAnatomy(id, v)}
        onChangeEnd={endPhysiqueEdit}
      />
    </div>
  );
}

export type PhysiqueSectionId =
  | 'boobs_breasts'
  | 'nipples'
  | 'upper_torso'
  | 'lower_torso'
  | 'hips_glutes'
  | 'legs_calves'
  | 'back_shoulders'
  | 'necoco_specials'
  | 'hands_arms'
  | 'feet';

const PHYSIQUE_SECTIONS: { id: PhysiqueSectionId; label: string; count: string }[] = [
  { id: 'boobs_breasts', label: 'Breasts & Boobs (UBE)', count: '21' },
  { id: 'nipples', label: 'Nipples & Areolae (UBE)', count: '26' },
  { id: 'upper_torso', label: 'Upper Torso & Chest (UBE)', count: '12' },
  { id: 'lower_torso', label: 'Lower Torso & Belly (UBE)', count: '26' },
  { id: 'hips_glutes', label: 'Hips & Glutes (UBE)', count: '30' },
  { id: 'legs_calves', label: 'Legs & Calves (UBE)', count: '30' },
  { id: 'back_shoulders', label: 'Back & Shoulders (UBE)', count: '23' },
  { id: 'necoco_specials', label: 'Necoco & Lewd Specials', count: '47' },
  { id: 'hands_arms', label: 'Hands & Fingers (UBE)', count: '43' },
  { id: 'feet', label: 'Feet & Toes (UBE)', count: '69' },
];

interface BodyPanelProps {
  manifest?: Mo2Manifest | null;
}

export function BodyPanel({ manifest: _manifest = null }: BodyPanelProps) {
  const garmentVisible = useCharacter((s) => s.garmentVisible);
  const setGarmentVisible = useCharacter((s) => s.setGarmentVisible);
  const skinGloss = useCharacter((s) => s.skinGloss);
  const setSkinGloss = useCharacter((s) => s.setSkinGloss);
  const skinSss = useCharacter((s) => s.skinSss);
  const setSkinSss = useCharacter((s) => s.setSkinSss);
  const bodyPhysicsEnabled = useCharacter((s) => s.bodyPhysicsEnabled);
  const triggerPhysicsImpulse = useCharacter((s) => s.triggerPhysicsImpulse);
  const setCameraFraming = useCharacter((s) => s.setCameraFraming);
  const cameraLockMode = useCharacter((s) => s.cameraLockMode);
  const activeSection = useCharacter((s) => s.physiqueSection) as PhysiqueSectionId | null;
  const setPhysiqueSection = useCharacter((s) => s.setPhysiqueSection);
  const isDirty = usePhysiqueDirty();
  const isBatchBuilding = useBodySlideStore((s) => s.isBatchBuilding);

  const [mode, setMode] = useState<'bodyslide' | 'skeleton'>('bodyslide');
  const [query, setQuery] = useState('');

  useEffect(() => {
    return () => {
      useCharacter.getState().setPhysiqueSection(null);
    };
  }, []);

  const handleSelectSection = (sectionId: PhysiqueSectionId) => {
    setPhysiqueSection(sectionId);
    if (cameraLockMode === 'locked') {
      setCameraFraming('auto');
      return;
    }
    if (['boobs_breasts', 'nipples', 'upper_torso'].includes(sectionId)) {
      setCameraFraming('bust');
    } else if (['lower_torso', 'hips_glutes', 'back_shoulders', 'necoco_specials', 'hands_arms'].includes(sectionId)) {
      setCameraFraming('mid');
    } else {
      setCameraFraming('body');
    }
  };

  const handleBack = () => {
    setPhysiqueSection(null);
    setCameraFraming(cameraLockMode === 'locked' ? 'auto' : 'mid');
  };

  const q = query.trim().toLowerCase();
  const filteredProportions = useMemo(() => {
    const base = mode === 'bodyslide' ? PROPORTION_SLIDERS.slice(0, 4) : PROPORTION_SLIDERS;
    if (!q) return base;
    return PROPORTION_SLIDERS.filter((s) => s.customLabel.toLowerCase().includes(q));
  }, [mode, q]);

  const filteredContour = useMemo(() => {
    const base = mode === 'bodyslide' ? CONTOUR_SLIDERS.slice(0, 2) : CONTOUR_SLIDERS;
    if (!q) return base;
    return CONTOUR_SLIDERS.filter((s) => s.customLabel.toLowerCase().includes(q));
  }, [mode, q]);

  if (activeSection !== null) {
    const secLabel = PHYSIQUE_SECTIONS.find((s) => s.id === activeSection)?.label ?? activeSection;
    return (
      <div className="flex flex-col space-y-3 select-none text-on-surface">
        <div className="flex items-center justify-between border-b border-outline-variant pb-2">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 font-label text-[12px] text-on-surface-variant hover:text-on-surface"
          >
            <span>‹</span>
            <span className="truncate">{secLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setGarmentVisible(!garmentVisible)}
            className={cn(
              'rounded-sm border px-2 py-0.5 font-mono text-[10px] transition-colors',
              garmentVisible
                ? 'border-primary bg-surface-container-high text-on-surface'
                : 'border-outline-variant bg-surface-container text-on-surface-variant',
            )}
          >
            {garmentVisible ? 'OUTFIT ON' : 'ANATOMY'}
          </button>
        </div>

        {activeSection === 'hands_arms' ? (
          <HandsPanel />
        ) : activeSection === 'feet' ? (
          <FeetPanel />
        ) : (
          <BodySlidePanel activeSection={activeSection} />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col space-y-4 select-none text-on-surface">
      {/* 50/50 Segmented Toggle: BODYSLIDE (0NECOCO) vs SKELETON SCALE (matches Stitch 02b) */}
      <div
        role="tablist"
        aria-label="Physique slider mode"
        className="grid grid-cols-2 p-1 rounded bg-surface border border-outline-variant gap-1"
      >
        <button
          role="tab"
          type="button"
          aria-selected={mode === 'bodyslide'}
          onClick={() => setMode('bodyslide')}
          className={cn(
            'min-h-[28px] px-1 rounded-sm font-mono text-[10px] uppercase transition-colors',
            mode === 'bodyslide'
              ? 'bg-surface-container-high text-on-surface border border-outline-variant'
              : 'text-on-surface-variant hover:text-on-surface',
          )}
        >
          BODYSLIDE (0NECOCO)
        </button>
        <button
          role="tab"
          type="button"
          aria-selected={mode === 'skeleton'}
          onClick={() => setMode('skeleton')}
          className={cn(
            'min-h-[28px] px-1 rounded-sm font-mono text-[10px] uppercase transition-colors',
            mode === 'skeleton'
              ? 'bg-surface-container-high text-on-surface border border-outline-variant'
              : 'text-on-surface-variant hover:text-on-surface',
          )}
        >
          SKELETON SCALE
        </button>
      </div>

      {/* Search Filter Input */}
      <label className="flex items-center gap-2 px-2.5 min-h-8 rounded bg-surface border border-outline-variant focus-within:border-primary transition-colors">
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-on-surface-variant shrink-0 fill-none stroke-current stroke-[1.5]" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter 0Necoco morphs..."
          aria-label="Filter physique morphs"
          className="w-full bg-transparent border-0 p-0 font-body text-[12px] text-on-surface placeholder:text-on-surface-variant focus:outline-none"
        />
      </label>

      {/* Group 1: Proportions */}
      {filteredProportions.length > 0 && (
        <div className="space-y-3">
          <span className="block font-mono text-[10px] text-on-surface-variant uppercase tracking-wider">
            Proportions
          </span>
          {filteredProportions.map((s) => (
            <BodyShapeSlider key={s.id} id={s.id} customLabel={s.customLabel} />
          ))}
        </div>
      )}

      {filteredProportions.length > 0 && filteredContour.length > 0 && (
        <div className="border-t border-outline-variant" />
      )}

      {/* Group 2: Contour */}
      {filteredContour.length > 0 && (
        <div className="space-y-3">
          <span className="block font-mono text-[10px] text-on-surface-variant uppercase tracking-wider">
            Contour
          </span>
          {filteredContour.map((s) => (
            <BodyShapeSlider key={s.id} id={s.id} customLabel={s.customLabel} />
          ))}
        </div>
      )}

      {/* Collapsible 0Necoco Categories, Skin/CBPC & Save Config */}
      <div className="space-y-2 border-t border-outline-variant pt-3">
        <details className="group rounded border border-outline-variant bg-surface-container/60">
          <summary className="flex min-h-[34px] cursor-pointer list-none items-center justify-between px-2.5 font-label text-[12px] text-on-surface-variant hover:text-on-surface">
            <span>0Necoco Regions ({PHYSIQUE_SECTIONS.length})</span>
            <span className="font-mono text-[10px] transition-transform group-open:rotate-90">›</span>
          </summary>
          <div className="space-y-1 border-t border-outline-variant p-2">
            {PHYSIQUE_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleSelectSection(sec.id)}
                className="flex min-h-[36px] w-full items-center justify-between rounded-sm border border-outline-variant bg-surface-container px-2.5 text-left hover:bg-surface-container-high"
              >
                <span className="font-label text-[11px] text-on-surface truncate">{sec.label}</span>
                <span className="font-mono text-[10px] text-on-surface-variant shrink-0">{sec.count} ›</span>
              </button>
            ))}
          </div>
        </details>

        <details className="group rounded border border-outline-variant bg-surface-container/60">
          <summary className="flex min-h-[34px] cursor-pointer list-none items-center justify-between px-2.5 font-label text-[12px] text-on-surface-variant hover:text-on-surface">
            <span>Anatomy, CBPC &amp; Save</span>
            <span className="font-mono text-[10px] transition-transform group-open:rotate-90">›</span>
          </summary>
          <div className="space-y-2.5 border-t border-outline-variant p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-body text-[12px] text-on-surface-variant">Garment Layer</span>
              <button
                type="button"
                onClick={() => setGarmentVisible(!garmentVisible)}
                className={cn(
                  'rounded-sm border px-2 py-1 font-mono text-[10px]',
                  garmentVisible
                    ? 'border-primary bg-surface-container-high text-on-surface'
                    : 'border-outline-variant bg-surface-container text-on-surface-variant',
                )}
              >
                {garmentVisible ? 'OUTFIT ON' : 'ANATOMY ONLY'}
              </button>
            </div>

            <BracketSlider
              label="Skin Gloss"
              min={0}
              max={1}
              step={0.01}
              value={skinGloss}
              display={`${Math.round(skinGloss * 100)}%`}
              onChange={setSkinGloss}
            />
            <BracketSlider
              label="Skin SSS"
              min={0}
              max={1}
              step={0.01}
              value={skinSss}
              display={`${Math.round(skinSss * 100)}%`}
              onChange={setSkinSss}
            />

            {bodyPhysicsEnabled && (
              <button
                type="button"
                onClick={triggerPhysicsImpulse}
                className="w-full min-h-8 rounded border border-outline-variant bg-surface-container font-mono text-[10px] text-primary hover:bg-surface-container-high"
              >
                TEST CBPC BOUNCE
              </button>
            )}

            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => void saveAndBatchBuildPhysique()}
                disabled={isBatchBuilding}
                className={cn(
                  'flex-1 min-h-9 rounded border px-2 font-mono text-[10px] font-semibold uppercase transition-colors disabled:opacity-50',
                  isDirty
                    ? 'border-primary bg-surface-container-high text-primary'
                    : 'border-outline-variant bg-surface-container text-on-surface hover:bg-surface-container-high',
                )}
              >
                {isDirty ? 'Save Body Config' : 'Fit & Save Body'}
              </button>
              {isDirty && (
                <button
                  type="button"
                  onClick={() => revertPhysiqueToSaved()}
                  className="min-h-9 rounded border border-outline-variant bg-surface-container px-2.5 font-mono text-[10px] text-on-surface-variant hover:text-on-surface"
                >
                  Revert
                </button>
              )}
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
