'use client';

import { useRef, useState } from 'react';
import { useCharacter, type ToneMappingId } from '@/lib/store';
import { useHdr } from '@/lib/hdrState';
import { hdrFormat, inspectHdrHeader } from '@/lib/hdr';
import { ENV_MODES, type EnvMode } from '@/lib/envModes';
import { HudSlider } from '@/components/hud/HudSlider';
import { cn } from '@/lib/cn';

const PRESET_GRID: Array<{ id: EnvMode; label: string }> = [
  { id: 'studio', label: 'Studio Key' },
  { id: 'dawn', label: 'Soft Rim' },
  { id: 'sunset', label: 'Warm Editorial' },
  { id: 'off', label: 'Neutral' },
];

const ENV_LABELS: Record<EnvMode, string> = {
  off: 'Neutral',
  studio: 'Studio Key',
  sunset: 'Warm Editorial',
  forest: 'Forest',
  tavern: 'Hearth',
  dawn: 'Soft Rim',
};

export function HdrPanel({ onClose: _onClose }: { onClose: () => void }) {
  const source = useHdr((s) => s.source);
  const status = useHdr((s) => s.status);
  const error = useHdr((s) => s.error);
  const intensity = useCharacter((s) => s.envIntensity);
  const rotation = useCharacter((s) => s.envRotation);
  const exposure = useCharacter((s) => s.exposure);
  const toneMapping = useCharacter((s) => s.toneMapping);
  const envMode = useCharacter((s) => s.envMode);
  const [reading, setReading] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const request = useRef(0);
  const s = useCharacter.getState;

  const studio = () => {
    request.current++;
    setReading(false);
    setInputError(null);
    useHdr.getState().setSource(null);
  };

  return (
    <div className="space-y-3 select-none">
      {/* 2x2 Lighting Preset Grid (matches Stitch 02g) */}
      <div className="grid grid-cols-2 gap-1.5">
        {PRESET_GRID.map((preset) => {
          const active = envMode === preset.id && !source;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                studio();
                s().setEnvMode(preset.id);
              }}
              className={cn(
                'min-h-9 px-2.5 rounded bg-surface-container text-left font-label text-[12px] transition-colors',
                active
                  ? 'border-2 border-primary text-on-surface'
                  : 'border border-outline-variant hover:bg-surface-container-high text-on-surface-variant',
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* 3 Sliders */}
      <div className="space-y-2.5">
        <HudSlider
          label="Key Intensity"
          min={0}
          max={2}
          step={0.01}
          value={intensity}
          display={`${Math.round(intensity * 100)}%`}
          onChange={(v) => s().setEnvIntensity(v)}
        />
        <HudSlider
          label="Env Rotation"
          min={0}
          max={359}
          step={1}
          value={rotation}
          display={`${Math.round(rotation)}°`}
          onChange={(v) => s().setEnvRotation(v)}
        />
        <HudSlider
          label="Exposure (EV)"
          min={0.1}
          max={4}
          step={0.01}
          value={exposure}
          display={exposure >= 1 ? `+${(exposure - 1).toFixed(1)}` : `${(exposure - 1).toFixed(1)}`}
          onChange={(v) => s().setExposure(v)}
        />
      </div>

      {/* Tone Mapping Row */}
      <div className="flex items-center justify-between pt-2 border-t border-outline-variant">
        <span className="font-body text-[12px] text-on-surface-variant">Tone Mapping</span>
        <select
          aria-label="HDR tone mapping"
          value={toneMapping}
          onChange={(e) => s().setToneMapping(e.target.value as ToneMappingId)}
          className="font-mono text-[10px] text-primary px-2 py-1 rounded bg-surface border border-outline-variant uppercase focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
        >
          <option value="aces">ACES FILMIC</option>
          <option value="neutral">PBR NEUTRAL</option>
          <option value="agx">AGX</option>
          <option value="cineon">CINEON</option>
        </select>
      </div>

      {/* Collapsible Custom HDRI & Extra Presets */}
      <details className="group border-t border-outline-variant pt-2">
        <summary className="flex cursor-pointer list-none items-center justify-between font-mono text-[10px] uppercase text-on-surface-variant hover:text-on-surface">
          <span>Custom HDRI (.hdr / .exr)</span>
          <span className="transition-transform group-open:rotate-90">›</span>
        </summary>
        <div className="mt-2.5 space-y-2.5 text-[11px] text-on-surface-variant">
          <label className="block space-y-1">
            <span className="block text-on-surface">Import HDRI (.hdr / .exr)</span>
            <input
              type="file"
              accept=".hdr,.exr"
              aria-label="Import HDR environment panorama"
              className="block w-full min-w-0 text-[10px] text-on-surface-variant file:mr-2 file:rounded file:border file:border-outline-variant file:bg-surface-container file:px-2 file:py-1 file:text-on-surface"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                const id = ++request.current;
                setInputError(null);
                setReading(true);
                try {
                  const format = hdrFormat(file.name, file.size);
                  const buffer = await file.arrayBuffer();
                  inspectHdrHeader(buffer, format);
                  if (id !== request.current) return;
                  useHdr.getState().setSource({ name: file.name, format, buffer });
                } catch (err) {
                  if (id === request.current) {
                    setInputError(err instanceof Error ? err.message : 'Could not read this HDRI.');
                  }
                } finally {
                  if (id === request.current) setReading(false);
                }
              }}
            />
          </label>
          <div role="status" aria-live="polite" className="break-words rounded border border-outline-variant bg-surface p-2 font-mono text-[10px]">
            {reading
              ? 'Reading file…'
              : status === 'loading'
                ? 'Preparing environment…'
                : status === 'ready'
                  ? `Active: ${source?.name}`
                  : status === 'error'
                    ? 'HDRI failed; procedural lighting is active.'
                    : 'Procedural studio lighting is active.'}
          </div>
          {(inputError || error) && (
            <p role="alert" className="text-red-400 text-[10px]">{inputError || error}</p>
          )}
          <label className="block space-y-1">
            <span className="font-mono text-[10px] uppercase">Procedural fallback</span>
            <select
              aria-label="Procedural HDR fallback"
              className="w-full rounded border border-outline-variant bg-surface p-1.5 text-[11px] text-on-surface"
              value={envMode}
              onChange={(e) => {
                studio();
                s().setEnvMode(e.target.value as EnvMode);
              }}
            >
              {ENV_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {ENV_LABELS[mode]}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className="rounded border border-outline-variant bg-surface-container px-2 py-1 font-label text-[11px] text-on-surface hover:bg-surface-container-high"
              onClick={studio}
            >
              Remove HDRI
            </button>
            <button
              type="button"
              className="rounded border border-outline-variant bg-surface-container px-2 py-1 font-label text-[11px] text-on-surface hover:bg-surface-container-high"
              onClick={() => {
                studio();
                s().setEnvMode('studio');
                s().setEnvIntensity(1);
                s().setEnvRotation(0);
                s().setExposure(1);
                s().setToneMapping('neutral');
              }}
            >
              Reset HDR
            </button>
          </div>
        </div>
      </details>
    </div>
  );
}
