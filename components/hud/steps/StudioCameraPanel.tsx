'use client';

import { useState } from 'react';
import { useCharacter } from '@/lib/store';
import {
  CAMERA_FOV_MIN,
  CAMERA_FOV_MAX,
  YAW_PRESETS,
  PITCH_PRESETS,
  type CameraFraming,
} from '@/lib/camera';
import { HudSlider } from '@/components/hud/HudSlider';
import { requestPortraitCapture } from '@/lib/portrait/captureRegistry';
import { cn } from '@/lib/cn';

const FRAMING_OPTIONS: Array<{ id: CameraFraming; label: string }> = [
  { id: 'body', label: 'Full' },
  { id: 'bust', label: 'Upper' },
  { id: 'face', label: 'Face' },
  { id: 'mid', label: '3/4' },
  { id: 'macro', label: 'Macro' },
];

const FOCUS_MODES: Array<{ id: 'auto' | 'face' | 'manual'; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'face', label: 'Face' },
  { id: 'manual', label: 'Manual' },
];

export function StudioCameraPanel() {
  const cameraFov = useCharacter((s) => s.cameraFov);
  const setCameraFov = useCharacter((s) => s.setCameraFov);
  const cameraFraming = useCharacter((s) => s.cameraFraming);
  const setCameraFraming = useCharacter((s) => s.setCameraFraming);
  const triggerCameraPose = useCharacter((s) => s.triggerCameraPose);
  const resetCameraView = useCharacter((s) => s.resetCameraView);

  const fx = useCharacter((s) => s.fx);
  const setFx = useCharacter((s) => s.setFx);
  const cameraFocusMode = useCharacter((s) => s.cameraFocusMode);
  const setCameraFocusMode = useCharacter((s) => s.setCameraFocusMode);
  const cameraFocusDistance = useCharacter((s) => s.cameraFocusDistance);
  const setCameraFocusDistance = useCharacter((s) => s.setCameraFocusDistance);
  const cameraBokehScale = useCharacter((s) => s.cameraBokehScale);
  const setCameraBokehScale = useCharacter((s) => s.setCameraBokehScale);
  const showToast = useCharacter((s) => s.showToast);

  const [transparentBg, setTransparentBg] = useState(true);
  const [capturing, setCapturing] = useState(false);

  const runCapture = async (mode: 'current' | 'portrait') => {
    setCapturing(true);
    try {
      const dataUrl = await requestPortraitCapture({
        size: 1024,
        transparent: transparentBg,
        mode,
      });
      if (!dataUrl) {
        showToast('Photo capture failed');
        return;
      }
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${mode === 'portrait' ? 'portrait' : 'studio-photo'}-${Date.now()}.png`;
      a.click();
      showToast(mode === 'portrait' ? 'Saved Quick Portrait (.png)' : 'Saved Studio Photo (.png)');
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className="space-y-4 select-none px-1 py-2">
      <div className="flex items-baseline justify-between">
        <h2 className="font-headline text-[16px] font-medium text-on-surface tracking-[-0.015em]">
          Studio Camera
        </h2>
        <span className="font-mono text-[10px] text-primary">PHOTO MODE</span>
      </div>

      {/* Framing Presets */}
      <div className="space-y-1.5">
        <span className="block font-mono text-[10px] uppercase text-on-surface-variant">Framing</span>
        <div className="grid grid-cols-5 gap-1">
          {FRAMING_OPTIONS.map((opt) => {
            const active = cameraFraming === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCameraFraming(opt.id)}
                className={cn(
                  'min-h-8 rounded bg-surface-container font-mono text-[10px] transition-colors',
                  active
                    ? 'border-2 border-primary text-on-surface'
                    : 'border border-outline-variant text-on-surface-variant hover:text-on-surface',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Lens FOV */}
      <HudSlider
        label="Lens FOV"
        min={CAMERA_FOV_MIN}
        max={CAMERA_FOV_MAX}
        step={1}
        value={cameraFov}
        display={`${Math.round(cameraFov)}°`}
        onChange={setCameraFov}
      />

      {/* Angles */}
      <div className="space-y-2 border-t border-outline-variant pt-3">
        <span className="block font-mono text-[10px] uppercase text-on-surface-variant">Camera Angle</span>
        <div className="grid grid-cols-3 gap-1">
          {YAW_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => triggerCameraPose({ yaw: p.yaw })}
              className="min-h-7 rounded-sm border border-outline-variant bg-surface-container font-mono text-[10px] text-on-surface-variant hover:text-on-surface"
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {PITCH_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => triggerCameraPose({ pitch: p.pitch })}
              className="min-h-7 rounded-sm border border-outline-variant bg-surface-container font-mono text-[10px] text-on-surface-variant hover:text-on-surface"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Focus & Depth of Field */}
      <div className="space-y-2.5 border-t border-outline-variant pt-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase text-on-surface-variant">Focus &amp; Depth of Field</span>
          <button
            type="button"
            role="switch"
            aria-checked={fx.dof}
            aria-label="Depth of Field"
            onClick={() => setFx({ dof: !fx.dof })}
            className={cn(
              'w-9 h-5 rounded-full p-0.5 flex items-center transition-colors',
              fx.dof
                ? 'bg-primary justify-end'
                : 'bg-surface-container-high justify-start border border-outline-variant',
            )}
          >
            <span
              className={cn(
                'w-4 h-4 rounded-full',
                fx.dof ? 'bg-on-primary' : 'bg-on-surface-variant',
              )}
            />
          </button>
        </div>

        {fx.dof && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-1">
              {FOCUS_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCameraFocusMode(m.id)}
                  className={cn(
                    'min-h-7 rounded-sm border font-mono text-[10px] transition-colors',
                    cameraFocusMode === m.id
                      ? 'border-primary bg-surface-container-high text-on-surface'
                      : 'border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {cameraFocusMode === 'manual' && (
              <HudSlider
                label="Focus Distance"
                min={0.25}
                max={4.0}
                step={0.05}
                value={cameraFocusDistance}
                display={`${cameraFocusDistance.toFixed(2)}m`}
                onChange={setCameraFocusDistance}
              />
            )}

            <HudSlider
              label="Bokeh Strength"
              min={0}
              max={3}
              step={0.05}
              value={cameraBokehScale}
              display={`${cameraBokehScale.toFixed(2)}`}
              onChange={setCameraBokehScale}
            />
          </div>
        )}
      </div>

      {/* Shutter / Capture */}
      <div className="space-y-2 border-t border-outline-variant pt-3">
        <div className="flex items-center justify-between">
          <span className="font-body text-[12px] text-on-surface">Transparent Background</span>
          <button
            type="button"
            role="switch"
            aria-checked={transparentBg}
            aria-label="Transparent Background"
            onClick={() => setTransparentBg((v) => !v)}
            className={cn(
              'w-9 h-5 rounded-full p-0.5 flex items-center transition-colors',
              transparentBg
                ? 'bg-primary justify-end'
                : 'bg-surface-container-high justify-start border border-outline-variant',
            )}
          >
            <span
              className={cn(
                'w-4 h-4 rounded-full',
                transparentBg ? 'bg-on-primary' : 'bg-on-surface-variant',
              )}
            />
          </button>
        </div>

        <button
          type="button"
          disabled={capturing}
          onClick={() => runCapture('current')}
          className="w-full min-h-10 rounded bg-[#e8cf97] hover:bg-[#f2dca8] text-[#141418] font-label text-[12px] font-semibold tracking-wide transition-colors disabled:opacity-50"
        >
          {capturing ? 'Capturing...' : 'Capture Photo (Current View)'}
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={capturing}
            onClick={() => runCapture('portrait')}
            className="min-h-8 rounded bg-surface-container border border-outline-variant text-on-surface hover:bg-surface-container-high font-label text-[11px] transition-colors disabled:opacity-50"
          >
            Quick Portrait
          </button>
          <button
            type="button"
            onClick={resetCameraView}
            className="min-h-8 rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface font-label text-[11px] transition-colors"
          >
            Reset View
          </button>
        </div>
      </div>
    </div>
  );
}
