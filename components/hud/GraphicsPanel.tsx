'use client';

import { useCharacter, type EnbPreset, type FilterPreset, type ToneMappingId } from '@/lib/store';
import { FILTER_PRESETS } from '@/lib/graphics';
import { useRenderStats } from '@/lib/perf';
import { HudSlider } from '@/components/hud/HudSlider';
import { cn } from '@/lib/cn';

const ENB_OPTIONS: Array<{ id: EnbPreset; label: string }> = [
  { id: 'enb', label: 'ENB' },
  { id: 'pure', label: 'Pure' },
  { id: 'all', label: 'Both' },
];

const TONE_MAPPING_OPTIONS: Array<{ id: ToneMappingId; label: string }> = [
  { id: 'aces', label: 'ACES FILMIC' },
  { id: 'neutral', label: 'PBR NEUTRAL' },
  { id: 'agx', label: 'AGX' },
  { id: 'cineon', label: 'CINEON' },
];

const FX_CHIPS: Array<{ key: 'smaa' | 'bloom' | 'dof' | 'vignette' | 'grain'; label: string }> = [
  { key: 'smaa', label: 'Anti-Aliasing (SMAA)' },
  { key: 'bloom', label: 'Bloom' },
  { key: 'dof', label: 'DOF (Depth of Field)' },
  { key: 'vignette', label: 'Vignette' },
  { key: 'grain', label: 'Film Grain' },
];

export interface GraphicsPanelProps {
  onClose?: () => void;
}

export function GraphicsPanel({ onClose: _onClose }: GraphicsPanelProps = {}) {
  const enbEnabled = useCharacter((s) => s.enbEnabled);
  const enbPreset = useCharacter((s) => s.enbPreset);
  const setEnbEnabled = useCharacter((s) => s.setEnbEnabled);
  const setEnbPreset = useCharacter((s) => s.setEnbPreset);

  const fx = useCharacter((s) => s.fx);
  const toggleFx = useCharacter((s) => s.toggleFx);

  const grade = useCharacter((s) => s.grade);
  const setGrade = useCharacter((s) => s.setGrade);
  const setOverlay = useCharacter((s) => s.setOverlay);

  const skinSss = useCharacter((s) => s.skinSss);
  const setSkinSss = useCharacter((s) => s.setSkinSss);
  const skinGloss = useCharacter((s) => s.skinGloss);
  const setSkinGloss = useCharacter((s) => s.setSkinGloss);
  const skinDetail = useCharacter((s) => s.skinDetail);
  const setSkinDetail = useCharacter((s) => s.setSkinDetail);
  const skinSheen = useCharacter((s) => s.skinSheen);
  const setSkinSheen = useCharacter((s) => s.setSkinSheen);
  const skinNormalStrength = useCharacter((s) => s.skinNormalStrength ?? 1.0);
  const setSkinNormalStrength = useCharacter((s) => s.setSkinNormalStrength);
  const toneMapping = useCharacter((s) => s.toneMapping);
  const setToneMapping = useCharacter((s) => s.setToneMapping);

  const perf = useRenderStats();

  return (
    <div className="space-y-3 select-none">
      {/* 3-Column ENB Segmented Control (matches Stitch 02g) */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded bg-surface border border-outline-variant">
        {ENB_OPTIONS.map((o) => {
          const active = enbEnabled && enbPreset === o.id;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => {
                if (!enbEnabled) setEnbEnabled(true);
                setEnbPreset(o.id);
              }}
              className={cn(
                'min-h-7 rounded-sm font-mono text-[10px] transition-colors',
                active
                  ? 'bg-surface-container-high text-primary border border-outline-variant'
                  : 'text-on-surface-variant hover:text-on-surface',
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>

      {/* 3 Sliders: Bloom / Contrast / Saturation */}
      <div className="space-y-2.5">
        <HudSlider
          label="Ambient Light"
          value={grade.ambient}
          min={-10}
          max={10}
          step={1}
          display={`${grade.ambient > 0 ? '+' : ''}${grade.ambient}`}
          onChange={(ambient) => setGrade({ ambient })}
        />
        <HudSlider
          label="Contrast"
          value={grade.contrast}
          min={-100}
          max={100}
          step={1}
          display={`${grade.contrast > 0 ? '+' : ''}${grade.contrast}%`}
          onChange={(contrast) => setGrade({ contrast })}
        />
        <HudSlider
          label="Saturation"
          value={grade.saturation}
          min={-100}
          max={100}
          step={1}
          display={`${grade.saturation > 0 ? '+' : ''}${grade.saturation}%`}
          onChange={(saturation) => setGrade({ saturation })}
        />
      </div>

      {/* FPS Cap / Live Readout Row */}
      <div className="flex items-center justify-between pt-2 border-t border-outline-variant">
        <span className="font-body text-[12px] text-on-surface-variant">Frame Rate</span>
        <span className="font-mono text-[10px] text-primary px-2 py-1 rounded bg-surface border border-outline-variant tabular-nums">
          {perf.fps ? `${perf.fps} FPS` : '60 FPS'}
        </span>
      </div>

      {/* Collapsible Advanced Graphics, FX, Filter Presets & Skin PBR */}
      <details className="group border-t border-outline-variant pt-2">
        <summary className="flex cursor-pointer list-none items-center justify-between font-mono text-[10px] uppercase text-on-surface-variant hover:text-on-surface">
          <span>Post FX &amp; Skin PBR</span>
          <span className="transition-transform group-open:rotate-90">›</span>
        </summary>
        <div className="mt-2.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-body text-[12px] text-on-surface-variant">ENB Pass</span>
            <button
              type="button"
              role="switch"
              aria-checked={enbEnabled}
              onClick={() => setEnbEnabled(!enbEnabled)}
              className={cn(
                'w-9 h-5 rounded-full p-0.5 flex items-center transition-colors',
                enbEnabled ? 'bg-primary justify-end' : 'bg-surface-container-high justify-start border border-outline-variant',
              )}
            >
              <span className={cn('w-4 h-4 rounded-full', enbEnabled ? 'bg-on-primary' : 'bg-on-surface-variant')} />
            </button>
          </div>

          <label className="flex items-center justify-between gap-2">
            <span className="font-body text-[12px] text-on-surface-variant">Tone Mapping</span>
            <select
              value={toneMapping}
              onChange={(e) => setToneMapping(e.target.value as ToneMappingId)}
              aria-label="Tone mapping"
              className="font-mono text-[10px] text-primary px-2 py-1 rounded bg-surface border border-outline-variant uppercase"
            >
              {TONE_MAPPING_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1.5">
            <span className="block font-mono text-[10px] uppercase text-on-surface-variant">
              Post-Processing FX
            </span>
            <div className="flex flex-wrap gap-1.5">
              {FX_CHIPS.map((chip) => {
                const on = fx[chip.key];
                return (
                  <button
                    key={chip.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleFx(chip.key)}
                    className={cn(
                      'px-2 py-1 rounded-sm font-mono text-[10px] border transition-colors',
                      on
                        ? 'border-primary bg-surface-container-high text-on-surface'
                        : 'border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface',
                    )}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block font-mono text-[10px] uppercase text-on-surface-variant">
              Filter Presets
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {FILTER_PRESETS.map((preset) => {
                const active = grade.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setOverlay(preset.id as FilterPreset)}
                    className={cn(
                      'min-h-8 px-2 rounded-sm font-label text-[11px] border text-left transition-colors',
                      active
                        ? 'border-primary bg-surface-container-high text-on-surface'
                        : 'border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface',
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 border-t border-outline-variant pt-2">
            <span className="block font-mono text-[10px] uppercase text-on-surface-variant">
              Skin PBR Shader
            </span>
            <HudSlider
              label="Skin Gloss"
              value={skinGloss}
              min={0}
              max={1}
              step={0.01}
              display={skinGloss.toFixed(2)}
              onChange={setSkinGloss}
            />
            <HudSlider
              label="Skin Detail"
              value={skinDetail}
              min={0}
              max={1}
              step={0.01}
              display={skinDetail.toFixed(2)}
              onChange={setSkinDetail}
            />
            <HudSlider
              label="Skin Sheen"
              value={skinSheen}
              min={0}
              max={1}
              step={0.01}
              display={skinSheen.toFixed(2)}
              onChange={setSkinSheen}
            />
            <HudSlider
              label="Normal Depth"
              value={skinNormalStrength}
              min={0}
              max={2.5}
              step={0.05}
              display={skinNormalStrength.toFixed(2)}
              onChange={setSkinNormalStrength}
            />
            <div className="flex items-center justify-between pt-1">
              <span className="font-body text-[12px] text-on-surface-variant">
                Sub-Surface Scattering
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={skinSss > 0}
                onClick={() => setSkinSss(skinSss > 0 ? 0 : 1)}
                className={cn(
                  'w-9 h-5 rounded-full p-0.5 flex items-center transition-colors',
                  skinSss > 0 ? 'bg-primary justify-end' : 'bg-surface-container-high justify-start border border-outline-variant',
                )}
              >
                <span className={cn('w-4 h-4 rounded-full', skinSss > 0 ? 'bg-on-primary' : 'bg-on-surface-variant')} />
              </button>
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}
