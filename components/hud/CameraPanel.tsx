'use client';

import { useCharacter } from '@/lib/store';
import {
  CAMERA_FOV_MIN,
  CAMERA_FOV_MAX,
  PITCH_PRESETS,
  CAMERA_ROTATE_SPEED_MIN,
  CAMERA_ROTATE_SPEED_MAX,
  YAW_PRESETS,
  type CameraFraming,
} from '@/lib/camera';
import { LIGHTING_DEFAULTS, LIGHT_RIGS } from '@/lib/lighting';
import { useViewState } from '@/lib/viewState';
import { HudSlider } from '@/components/hud/HudSlider';
import { cn } from '@/lib/cn';

const signedDeg = (n: number) => `${n > 0 ? '+' : ''}${n}°`;

function ViewReadout() {
  const yawDeg = useViewState((s) => s.yawDeg);
  const pitchDeg = useViewState((s) => s.pitchDeg);
  const distance = useViewState((s) => s.distance);
  return (
    <p
      className="flex items-center justify-between font-mono text-[10px] text-on-surface-variant tabular-nums"
      aria-label="Live camera angle and distance"
    >
      <span>YAW <span className="text-on-surface">{signedDeg(Math.round(yawDeg))}</span></span>
      <span>PITCH <span className="text-on-surface">{signedDeg(Math.round(pitchDeg))}</span></span>
      <span>DIST <span className="text-on-surface">{distance > 0 ? `${distance.toFixed(2)}m` : '—'}</span></span>
    </p>
  );
}

export interface CameraPanelProps {
  onClose?: () => void;
}

export function CameraPanel({ onClose: _onClose }: CameraPanelProps = {}) {
  const cameraFov = useCharacter((s) => s.cameraFov);
  const setCameraFov = useCharacter((s) => s.setCameraFov);
  const cameraFraming = useCharacter((s) => s.cameraFraming);
  const setCameraFraming = useCharacter((s) => s.setCameraFraming);
  const cameraLockMode = useCharacter((s) => s.cameraLockMode);
  const setCameraLockMode = useCharacter((s) => s.setCameraLockMode);
  const triggerCameraPose = useCharacter((s) => s.triggerCameraPose);
  const resetCameraView = useCharacter((s) => s.resetCameraView);
  const cameraRotateSpeed = useCharacter((s) => s.cameraRotateSpeed);
  const setCameraRotateSpeed = useCharacter((s) => s.setCameraRotateSpeed);

  const lighting = useCharacter((s) => s.lighting);
  const setLighting = useCharacter((s) => s.setLighting);

  const PRIMARY_FRAMING: Array<{ id: CameraFraming; label: string }> = [
    { id: 'body', label: 'Full' },
    { id: 'bust', label: 'Upper' },
    { id: 'face', label: 'Face' },
    { id: 'mid', label: '3/4' },
  ];

  const EXTRA_FRAMING: Array<{ id: CameraFraming; label: string }> = [
    { id: 'auto', label: 'AUTO' },
    { id: 'macro', label: 'MACRO' },
    { id: 'hair', label: 'HAIR' },
  ];

  const isRigActive = (preset: (typeof LIGHT_RIGS)[number]['preset']) =>
    preset.intensity === lighting.intensity &&
    preset.fill === lighting.fill &&
    preset.rim === lighting.rim &&
    preset.azimuth === lighting.azimuth &&
    preset.elevation === lighting.elevation &&
    preset.keyColor === lighting.keyColor;

  return (
    <div className="space-y-3 select-none">
      {/* 4-Column Framing Preset Grid (matches Stitch 02g) */}
      <div className="grid grid-cols-4 gap-1">
        {PRIMARY_FRAMING.map((opt) => {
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

      {/* 2 Sliders: Field of View & Orbit Speed */}
      <div className="space-y-2.5">
        <HudSlider
          label="Field of View"
          min={CAMERA_FOV_MIN}
          max={CAMERA_FOV_MAX}
          step={1}
          value={cameraFov}
          display={`${Math.round(cameraFov)}°`}
          onChange={setCameraFov}
        />
        <HudSlider
          label="Orbit Speed"
          min={CAMERA_ROTATE_SPEED_MIN}
          max={CAMERA_ROTATE_SPEED_MAX}
          step={0.05}
          value={cameraRotateSpeed}
          display={`${cameraRotateSpeed.toFixed(1)}×`}
          onChange={setCameraRotateSpeed}
        />
      </div>

      {/* Cam Lock Switch Row */}
      <div className="flex items-center justify-between pt-2 border-t border-outline-variant">
        <span className="font-body text-[12px] text-on-surface">Cam Lock</span>
        <button
          type="button"
          role="switch"
          aria-checked={cameraLockMode === 'locked'}
          aria-label="Cam Lock"
          onClick={() => setCameraLockMode(cameraLockMode === 'locked' ? 'free' : 'locked')}
          className={cn(
            'w-9 h-5 rounded-full p-0.5 flex items-center transition-colors',
            cameraLockMode === 'locked'
              ? 'bg-primary justify-end'
              : 'bg-surface-container-high justify-start border border-outline-variant',
          )}
        >
          <span
            className={cn(
              'w-4 h-4 rounded-full',
              cameraLockMode === 'locked' ? 'bg-on-primary' : 'bg-on-surface-variant',
            )}
          />
        </button>
      </div>

      {/* Reset View Button */}
      <button
        type="button"
        onClick={resetCameraView}
        className="w-full min-h-9 rounded bg-surface-container border border-outline-variant text-on-surface hover:bg-surface-container-high font-label text-[12px] transition-colors"
      >
        Reset View
      </button>

      {/* Collapsible Telemetry, Angles & 3-Point Light Rigs */}
      <details className="group border-t border-outline-variant pt-2">
        <summary className="flex cursor-pointer list-none items-center justify-between font-mono text-[10px] uppercase text-on-surface-variant hover:text-on-surface">
          <span>Angles &amp; Light Rigs</span>
          <span className="transition-transform group-open:rotate-90">›</span>
        </summary>
        <div className="mt-2.5 space-y-3">
          <ViewReadout />

          <div className="grid grid-cols-3 gap-1">
            {EXTRA_FRAMING.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCameraFraming(opt.id)}
                className={cn(
                  'min-h-7 rounded-sm border font-mono text-[10px]',
                  cameraFraming === opt.id
                    ? 'border-primary bg-surface-container-high text-on-surface'
                    : 'border-outline-variant bg-surface-container text-on-surface-variant',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <span className="block font-mono text-[10px] uppercase text-on-surface-variant">
              View Angle (Yaw)
            </span>
            <div className="grid grid-cols-3 gap-1">
              {YAW_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => triggerCameraPose({ yaw: preset.yaw })}
                  className="min-h-7 rounded-sm border border-outline-variant bg-surface-container font-mono text-[10px] text-on-surface-variant hover:text-on-surface"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block font-mono text-[10px] uppercase text-on-surface-variant">
              Elevation (Pitch)
            </span>
            <div className="grid grid-cols-3 gap-1">
              {PITCH_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => triggerCameraPose({ pitch: preset.pitch })}
                  className="min-h-7 rounded-sm border border-outline-variant bg-surface-container font-mono text-[10px] text-on-surface-variant hover:text-on-surface"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-on-surface-variant">
                Studio Light Rigs
              </span>
              <button
                type="button"
                onClick={() => setLighting(LIGHTING_DEFAULTS)}
                className="font-mono text-[10px] text-primary hover:underline"
              >
                Reset
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {LIGHT_RIGS.map((rig) => (
                <button
                  key={rig.id}
                  type="button"
                  onClick={() => setLighting(rig.preset)}
                  className={cn(
                    'min-h-7 rounded-sm border px-1 font-mono text-[10px]',
                    isRigActive(rig.preset)
                      ? 'border-primary bg-surface-container-high text-on-surface'
                      : 'border-outline-variant bg-surface-container text-on-surface-variant',
                  )}
                >
                  {rig.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}
