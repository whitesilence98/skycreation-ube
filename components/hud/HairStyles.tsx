'use client';

import React, { useEffect, useMemo } from 'react';
import { useCharacter } from '@/lib/store';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { findHairGroupForPartId, type HairGroup } from '@/lib/hair';
import { getCuratedHairGroups } from '@/lib/hairGlbRegistry';
import { WuxiaColorPicker2D } from '@/components/hud/hair/WuxiaColorPicker2D';
import { BracketSlider } from '@/components/hud/common/BracketSlider';
import { DEFAULT_HAIR, HAIR_LIMITS, HAIR_OFFSET_METRES, type HairSettings } from '@/lib/hair/settings';
import { HAIR_PALETTE_SWATCHES } from '@/components/hud/HairProperties';
import { cn } from '@/lib/cn';

type TuningField = keyof typeof HAIR_LIMITS;

const TUNING_GROUPS: ReadonlyArray<{
  id: string;
  label: string;
  rows: ReadonlyArray<{ key: TuningField & keyof HairSettings; label: string; scale?: number; unit?: string }>;
}> = [
  {
    id: 'material',
    label: 'MATERIAL & MASK',
    rows: [
      { key: 'matCutoff', label: 'HAIR CUTOUT', scale: 100, unit: '%' },
      { key: 'matCutoffFaded', label: 'FADED CUTOUT', scale: 100, unit: '%' },
      { key: 'matBlendThreshold', label: 'BLEND THRESHOLD', scale: 100, unit: '%' },
      { key: 'matSheenFloor', label: 'SHEEN FLOOR', scale: 100, unit: '%' },
      { key: 'matSheenBase', label: 'SHEEN BASE', scale: 100, unit: '%' },
      { key: 'matSheenSlope', label: 'SHEEN SLOPE', scale: 100, unit: '%' },
      { key: 'matNormalFade', label: 'FADED NORMAL DEPTH', scale: 100, unit: '%' },
    ],
  },
  {
    id: 'sway',
    label: 'SWAY SHADER',
    rows: [
      { key: 'swayAmpX', label: 'AMPLITUDE · SIDE', scale: 1000, unit: 'mm' },
      { key: 'swayAmpZ', label: 'AMPLITUDE · DEPTH', scale: 1000, unit: 'mm' },
      { key: 'swaySpeedX', label: 'SPEED · SIDE', unit: '×' },
      { key: 'swaySpeedZ', label: 'SPEED · DEPTH', unit: '×' },
      { key: 'swayFreqX', label: 'STRAND FREQ · SIDE', unit: '' },
      { key: 'swayFreqZ', label: 'STRAND FREQ · DEPTH', unit: '' },
      { key: 'swayPhaseZ', label: 'DEPTH PHASE', unit: '×' },
      { key: 'swayCrownY', label: 'FALLOFF ORIGIN Y', unit: 'm' },
      { key: 'swayFalloff', label: 'FALLOFF SLOPE', unit: '×' },
      { key: 'swayBase', label: 'IDLE SWAY', scale: 100, unit: '%' },
      { key: 'swayStiffGain', label: 'BOUNCE RESPONSE', unit: '×' },
      { key: 'swayWindGain', label: 'WIND RESPONSE', unit: '×' },
      { key: 'swayImpulseGain', label: 'IMPULSE RESPONSE', unit: '×' },
      { key: 'swayImpulseDecay', label: 'IMPULSE DECAY', unit: '×' },
    ],
  },
  {
    id: 'scalp',
    label: 'SCALP FILLER',
    rows: [
      { key: 'scalpCutoff', label: 'SCALP CUTOUT', scale: 100, unit: '%' },
      { key: 'scalpRoughness', label: 'SCALP ROUGHNESS', scale: 100, unit: '%' },
      { key: 'scalpMetalness', label: 'SCALP METALNESS', scale: 100, unit: '%' },
      { key: 'scalpPolyFactor', label: 'POLYGON OFFSET · FACTOR', unit: '' },
      { key: 'scalpPolyUnits', label: 'POLYGON OFFSET · UNITS', unit: '' },
    ],
  },
];

const TUNING_COUNT = TUNING_GROUPS.reduce((n, g) => n + g.rows.length, 0);

export function HairStyles({ manifest: _manifest }: { manifest: Mo2Manifest | null }) {
  const selection = useCharacter((s) => s.assetSelection);
  const setAssets = useCharacter((s) => s.setAssets);
  const hair = useCharacter((s) => s.hair);
  const setHair = useCharacter((s) => s.setHair);
  const linkBrowToHair = useCharacter((s) => s.linkBrowToHair);
  const setLinkBrowToHair = useCharacter((s) => s.setLinkBrowToHair);
  const showScalp = useCharacter((s) => s.showScalp);
  const setShowScalp = useCharacter((s) => s.setShowScalp);
  const showToast = useCharacter((s) => s.showToast);
  const hairPhysicsEnabled = useCharacter((s) => s.hairPhysicsEnabled);
  const setHairPhysicsEnabled = useCharacter((s) => s.setHairPhysicsEnabled);
  const secondaryStiffness = useCharacter((s) => s.secondaryStiffness);
  const setSecondaryStiffness = useCharacter((s) => s.setSecondaryStiffness);
  const secondaryWindIntensity = useCharacter((s) => s.secondaryWindIntensity);
  const setSecondaryWindIntensity = useCharacter((s) => s.setSecondaryWindIntensity);
  const triggerSecondaryImpulse = useCharacter((s) => s.triggerSecondaryImpulse);

  const hairGroups: HairGroup[] = useMemo(() => getCuratedHairGroups(), []);

  useEffect(() => {
    if (!selection.hairMesh && hairGroups.length > 0) {
      setAssets({ hairMesh: hairGroups[0].id });
    }
  }, [selection.hairMesh, hairGroups, setAssets]);

  const isNoneSelected = selection.hairMesh === 'none';
  const activeGroup = useMemo(() => {
    if (isNoneSelected) return null;
    return findHairGroupForPartId(hairGroups, selection.hairMesh) ?? hairGroups[0] ?? null;
  }, [hairGroups, selection.hairMesh, isNoneSelected]);

  const selectedGroupId = activeGroup?.id ?? null;

  const hairTone = hair.tone ?? '#ffffff';
  const hairOffset = hair.hairOffset ?? 0;
  const hairAlpha = hair.alpha ?? 1.0;
  const hairGloss = hair.gloss ?? 0.5;
  const offsetMm = (hairOffset / HAIR_OFFSET_METRES) * 1000;

  return (
    <div className="flex flex-col space-y-3 select-none text-on-surface">
      {/* ── 3x3 Square Item Tile Grid (matches Stitch 02c) ──────────────── */}
      <div className="grid grid-cols-3 gap-1.5" role="listbox" aria-label="Hairstyles">
        {/* Tile #1: None ⊘ */}
        <button
          type="button"
          role="option"
          aria-selected={isNoneSelected}
          aria-label="None"
          onClick={() => {
            setAssets({ hairMesh: 'none' });
            showToast?.('Hairstyle cleared');
          }}
          className={cn(
            'aspect-square rounded bg-surface-container flex flex-col items-center justify-center gap-1 transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
            isNoneSelected
              ? 'border-2 border-primary text-on-surface'
              : 'border border-outline-variant text-on-surface-variant hover:bg-surface-container-high',
          )}
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5 fill-none stroke-current"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="m4.9 4.9 14.2 14.2" />
          </svg>
          <span className="font-mono text-mono-xs">None</span>
        </button>

        {/* Curated Hairstyle Tiles */}
        {hairGroups.map((g) => {
          const isSelected = !isNoneSelected && selectedGroupId === g.id;
          const thumb = (g.representative as { thumbnailUrl?: string })?.thumbnailUrl;

          return (
            <button
              key={g.id}
              type="button"
              role="option"
              aria-selected={isSelected}
              aria-label={g.label}
              title={g.label}
              onClick={() => {
                setAssets({
                  hairMesh: g.id,
                  ...(g.pairedTextureId ? { hair: g.pairedTextureId } : {}),
                });
                showToast?.(`Selected ${g.label}`);
              }}
              className={cn(
                'aspect-square rounded bg-surface-container overflow-hidden transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
                isSelected
                  ? 'border-2 border-primary'
                  : 'border border-outline-variant hover:bg-surface-container-high',
              )}
            >
              {thumb ? (
                <img
                  src={thumb}
                  alt={g.label}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-1.5 text-center">
                  <span className="font-mono text-mono-xs text-on-surface-variant line-clamp-2 leading-tight">
                    {g.label}
                  </span>
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="border-t border-outline-variant" />

      {/* ── Compact 2D Color Studio (matches Stitch 02c) ────────────────── */}
      <WuxiaColorPicker2D
        color={hairTone}
        onChange={(hex) => setHair({ tone: hex })}
        onReset={() => {
          setHair({ tone: '#ffffff' });
          showToast?.('Reset to original hair tone');
        }}
        extraAction={
          <button
            type="button"
            role="switch"
            aria-checked={linkBrowToHair}
            onClick={() => {
              const next = !linkBrowToHair;
              setLinkBrowToHair(next);
              showToast?.(next ? 'Eyebrows linked to hair' : 'Eyebrows unlinked');
            }}
            className="inline-flex min-h-[28px] items-center gap-1.5 rounded-sm border border-outline-variant bg-surface-container px-2 transition-colors hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
          >
            <span
              className={cn(
                'h-2 w-2 rounded-full transition-colors',
                linkBrowToHair ? 'bg-primary' : 'bg-on-surface-variant/40',
              )}
            />
            <span className="font-mono text-mono-xs text-on-surface whitespace-nowrap">
              Link Brow Color
            </span>
          </button>
        }
      />

      {/* ── Collapsible Secondary Controls (below fold, 100% features kept) ─ */}
      <div className="space-y-2 border-t border-outline-variant pt-3">
        {/* 1. Salon Color Swatches */}
        <details className="group rounded border border-outline-variant bg-surface-container/60">
          <summary className="flex min-h-[34px] cursor-pointer list-none items-center justify-between px-2.5 text-label-md text-on-surface-variant transition-colors hover:text-on-surface">
            <span>Salon Swatches</span>
            <span className="font-mono text-mono-xs transition-transform group-open:rotate-90">›</span>
          </summary>
          <div className="grid grid-cols-4 gap-1.5 border-t border-outline-variant p-2">
            {HAIR_PALETTE_SWATCHES.filter((s) => s.hex !== 'chromatic').map((s) => {
              const isSelected = hairTone.toLowerCase() === s.hex.toLowerCase();
              return (
                <button
                  key={s.hex}
                  type="button"
                  onClick={() => {
                    setHair({ tone: s.hex });
                    showToast?.(`Hair dye: ${s.name}`);
                  }}
                  className={cn(
                    'flex flex-col items-center gap-1 rounded-sm border p-1.5 text-center transition-colors',
                    isSelected
                      ? 'border-primary bg-surface-container-high'
                      : 'border-outline-variant bg-surface-container hover:bg-surface-container-high',
                  )}
                >
                  <span
                    className={cn(
                      'h-5 w-5 rounded-full border',
                      isSelected ? 'border-primary ring-1 ring-primary' : 'border-outline-variant',
                    )}
                    style={{ backgroundColor: s.hex }}
                  />
                  <span className="w-full truncate font-mono text-mono-xs text-on-surface-variant">
                    {s.name}
                  </span>
                </button>
              );
            })}
          </div>
        </details>

        {/* 2. Fit & Secondary Physics */}
        <details className="group rounded border border-outline-variant bg-surface-container/60">
          <summary className="flex min-h-[34px] cursor-pointer list-none items-center justify-between px-2.5 text-label-md text-on-surface-variant transition-colors hover:text-on-surface">
            <span>Fit &amp; Secondary Physics</span>
            <span className="font-mono text-mono-xs transition-transform group-open:rotate-90">›</span>
          </summary>
          <div className="flex flex-col gap-2.5 border-t border-outline-variant p-2.5">
            <BracketSlider
              label="HAIR HEIGHT / OFFSET"
              value={hairOffset}
              min={HAIR_LIMITS.hairOffset[0]}
              max={HAIR_LIMITS.hairOffset[1]}
              step={1}
              display={
                offsetMm === 0 ? 'NEUTRAL' : `${offsetMm > 0 ? '+' : ''}${offsetMm.toFixed(1)}mm`
              }
              onChange={(v) => setHair({ hairOffset: v })}
            />

            <BracketSlider
              label="HAIR OPACITY (ALPHA)"
              value={hairAlpha}
              min={0.05}
              max={1.0}
              step={0.01}
              display={`${Math.round(hairAlpha * 100)}%`}
              onChange={(v) => setHair({ alpha: v })}
            />

            <BracketSlider
              label="HAIR GLOSS (SPECULAR)"
              value={hairGloss}
              min={0.0}
              max={1.0}
              step={0.01}
              display={`${Math.round(hairGloss * 100)}%`}
              onChange={(v) => setHair({ gloss: v })}
            />

            <button
              type="button"
              onClick={() => {
                const next = !showScalp;
                setShowScalp(next);
                showToast?.(next ? 'Hairline & scalp cap visible' : 'Hairline & scalp cap hidden');
              }}
              className={cn(
                'flex min-h-[32px] w-full items-center justify-between rounded-sm border px-2.5 font-mono text-mono-xs transition-colors',
                showScalp
                  ? 'border-primary bg-surface-container-high text-on-surface'
                  : 'border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface',
              )}
            >
              <span>HAIRLINE &amp; SCALP CAP</span>
              <span className="text-primary">{showScalp ? 'VISIBLE' : 'HIDDEN'}</span>
            </button>

            <div className="flex items-center justify-between border-t border-outline-variant pt-2">
              <span className="font-mono text-mono-xs text-on-surface-variant uppercase">
                Secondary Dynamics (SMP)
              </span>
              <button
                type="button"
                onClick={triggerSecondaryImpulse}
                disabled={!hairPhysicsEnabled}
                title="Trigger test impulse to preview hair swing"
                className={cn(
                  'rounded-sm border px-2 py-0.5 font-mono text-mono-xs transition-colors',
                  hairPhysicsEnabled
                    ? 'border-primary/50 bg-surface-container-high text-primary hover:border-primary'
                    : 'cursor-not-allowed border-outline-variant text-on-surface-variant/40',
                )}
              >
                TEST SWAY
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !hairPhysicsEnabled;
                setHairPhysicsEnabled(next);
                showToast?.(next ? 'Hair physics enabled' : 'Hair physics disabled');
              }}
              className={cn(
                'flex min-h-[32px] w-full items-center justify-between rounded-sm border px-2.5 font-mono text-mono-xs transition-colors',
                hairPhysicsEnabled
                  ? 'border-primary bg-surface-container-high text-on-surface'
                  : 'border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface',
              )}
            >
              <span>HAIR SECONDARY DYNAMICS</span>
              <span className="text-primary">{hairPhysicsEnabled ? 'ACTIVE' : 'OFF'}</span>
            </button>

            {hairPhysicsEnabled && (
              <div className="flex flex-col gap-2">
                <BracketSlider
                  label="FLEXIBILITY / BOUNCE"
                  value={Math.round((1 - secondaryStiffness) * 100)}
                  min={10}
                  max={90}
                  step={1}
                  display={`${Math.round((1 - secondaryStiffness) * 100)}%`}
                  onChange={(v) => setSecondaryStiffness(1 - v / 100)}
                />

                <BracketSlider
                  label="WIND SWAY (BREEZE)"
                  value={Math.round(secondaryWindIntensity * 100)}
                  min={0}
                  max={100}
                  step={5}
                  display={
                    secondaryWindIntensity === 0
                      ? 'CALM'
                      : `${Math.round(secondaryWindIntensity * 100)}%`
                  }
                  onChange={(v) => setSecondaryWindIntensity(v / 100)}
                />
              </div>
            )}
          </div>
        </details>

        {/* 3. Advanced Tuning (all 26 renderer constants) */}
        <details className="group rounded border border-outline-variant bg-surface-container/60">
          <summary className="flex min-h-[34px] cursor-pointer list-none items-center justify-between px-2.5 text-label-md text-on-surface-variant transition-colors hover:text-on-surface">
            <span>Advanced Tuning ({TUNING_COUNT})</span>
            <span className="font-mono text-mono-xs transition-transform group-open:rotate-90">›</span>
          </summary>
          <div className="flex flex-col gap-2 border-t border-outline-variant p-2">
            {TUNING_GROUPS.map((group) => (
              <details
                key={group.id}
                className="group/sub rounded-sm border border-outline-variant bg-surface/50 px-2 py-1.5"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between font-mono text-mono-xs text-on-surface-variant transition-colors hover:text-on-surface">
                  <span>{group.label}</span>
                  <span className="transition-transform group-open/sub:rotate-90">›</span>
                </summary>
                <div className="flex flex-col gap-2 pt-2">
                  {group.rows.map(({ key, label, scale, unit }) => {
                    const [min, max] = HAIR_LIMITS[key];
                    const raw = (hair[key] as number | undefined) ?? (DEFAULT_HAIR[key] as number);
                    const k = scale ?? 1;
                    const shown = Math.round(raw * k * 100) / 100;
                    return (
                      <BracketSlider
                        key={key}
                        label={label}
                        value={shown}
                        min={Math.round(min * k * 100) / 100}
                        max={Math.round(max * k * 100) / 100}
                        step={k === 1 ? 0.01 : k === 100 ? 1 : 0.5}
                        display={`${shown}${unit ?? ''}`}
                        onChange={(v) => setHair({ [key]: v / k })}
                      />
                    );
                  })}
                </div>
              </details>
            ))}
          </div>
        </details>
      </div>
    </div>
  );
}
