'use client';

import { useState } from 'react';
import {
  useCharacter,
  type EnbPreset,
  type ToneMappingId,
  type Workspace,
} from '@/lib/store';
import {
  useGraphicsSettings,
  type AnisotropyOption,
  type GraphicsPreset,
  type MaxFpsOption,
  type RenderScaleOption,
  type RoomPostFxOption,
  type ShadowQualityOption,
} from '@/lib/graphicsSettings';
import { useRenderStats } from '@/lib/perf';
import { HdrPanel } from '@/components/hud/HdrPanel';
import { CameraPanel } from '@/components/hud/CameraPanel';
import { StudioCameraPanel } from '@/components/hud/steps/StudioCameraPanel';
import { HudSlider } from '@/components/hud/HudSlider';
import { DEFAULT_HAIR } from '@/lib/hair/settings';
import { RESHADE_PRESETS, type ReShadePresetId } from '@/lib/reshadePresets';
import { cn } from '@/lib/cn';

export type SettingsTabId = 'graphics' | 'lighting' | 'enb' | 'reshade' | 'camera' | 'hairs' | 'physic' | 'skin_physic' | 'viewport' | 'keybinds';

interface StudioSettingsModalProps {
  initialWorkspace: Workspace;
  onClose: () => void;
}

const NAV_TABS: ReadonlyArray<{ id: SettingsTabId; label: string }> = [
  { id: 'graphics', label: 'Graphics & Render' },
  { id: 'lighting', label: 'Studio Lighting' },
  { id: 'enb', label: 'ENB' },
  { id: 'reshade', label: 'ReShade' },
  { id: 'camera', label: 'Camera & Orbit' },
  { id: 'hairs', label: 'Hairs' },
  { id: 'physic', label: 'Physic' },
  { id: 'skin_physic', label: 'Skin Physic' },
  { id: 'viewport', label: 'Viewport & UI' },
  { id: 'keybinds', label: 'Keybinds' },
];

const PRESET_OPTIONS: ReadonlyArray<{ id: Exclude<GraphicsPreset, 'custom'>; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
];

const RENDER_SCALE_OPTIONS: ReadonlyArray<{ val: RenderScaleOption; label: string }> = [
  { val: 0.75, label: '75%' },
  { val: 0.85, label: '85%' },
  { val: 1.0, label: '100%' },
  { val: 1.25, label: '125%' },
  { val: 1.5, label: '150%' },
];

const SHADOW_OPTIONS: ReadonlyArray<{ val: ShadowQualityOption; label: string }> = [
  { val: 'off', label: 'Off' },
  { val: 'low', label: '512 px' },
  { val: 'medium', label: '1024 px' },
  { val: 'high', label: '2048 px' },
];

const ANISO_OPTIONS: ReadonlyArray<{ val: AnisotropyOption; label: string }> = [
  { val: 1, label: '1×' },
  { val: 4, label: '4×' },
  { val: 8, label: '8×' },
];

const FPS_OPTIONS: ReadonlyArray<{ val: MaxFpsOption; label: string }> = [
  { val: 30, label: '30 FPS' },
  { val: 60, label: '60 FPS' },
  { val: 0, label: 'UNLIM' },
];

const ROOM_FX_OPTIONS: ReadonlyArray<{ val: RoomPostFxOption; label: string }> = [
  { val: 'off', label: 'OFF' },
  { val: 'station', label: 'STATION' },
  { val: 'always', label: 'ALWAYS' },
];

const TONE_MAPPING_OPTIONS: ReadonlyArray<{ id: ToneMappingId; label: string }> = [
  { id: 'aces', label: 'ACES FILMIC' },
  { id: 'agx', label: 'AGX' },
  { id: 'neutral', label: 'NEUTRAL' },
  { id: 'cineon', label: 'CINEON' },
];

const ENB_OPTIONS: ReadonlyArray<{ id: EnbPreset; label: string }> = [
  { id: 'enb', label: 'ENB' },
  { id: 'pure', label: 'Pure' },
  { id: 'all', label: 'Both' },
];

const FX_CHIPS: ReadonlyArray<{ key: 'smaa' | 'bloom' | 'dof' | 'vignette' | 'grain'; label: string }> = [
  { key: 'smaa', label: 'SMAA' },
  { key: 'bloom', label: 'Bloom' },
  { key: 'dof', label: 'DOF' },
  { key: 'vignette', label: 'Vignette' },
  { key: 'grain', label: 'Film Grain' },
];

function ModalToggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'w-9 h-5 rounded-full p-0.5 flex items-center shrink-0 transition-colors',
        checked
          ? 'bg-primary justify-end'
          : 'bg-surface border border-outline-variant justify-start',
      )}
    >
      <span
        className={cn(
          'w-4 h-4 rounded-full',
          checked ? 'bg-on-primary' : 'bg-on-surface-variant',
        )}
      />
    </button>
  );
}

function initialTabFromWorkspace(workspace: Workspace): SettingsTabId {
  if (workspace === 'hdr') return 'lighting';
  if (workspace === 'camera') return 'camera';
  return 'graphics';
}

export function StudioSettingsModal({ initialWorkspace, onClose }: StudioSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(() =>
    initialTabFromWorkspace(initialWorkspace),
  );

  // Hair & Physics store bindings
  const hair = useCharacter((s) => s.hair);
  const setHair = useCharacter((s) => s.setHair);
  const bodyPhysicsEnabled = useCharacter((s) => s.bodyPhysicsEnabled);
  const setBodyPhysicsEnabled = useCharacter((s) => s.setBodyPhysicsEnabled);
  const bodyPhysicsBounciness = useCharacter((s) => s.bodyPhysicsBounciness);
  const setBodyPhysicsBounciness = useCharacter((s) => s.setBodyPhysicsBounciness);
  const bodyCollisionsEnabled = useCharacter((s) => s.bodyCollisionsEnabled);
  const setBodyCollisionsEnabled = useCharacter((s) => s.setBodyCollisionsEnabled);
  const triggerPhysicsImpulse = useCharacter((s) => s.triggerPhysicsImpulse);
  const secondaryPhysicsEnabled = useCharacter((s) => s.secondaryPhysicsEnabled);
  const setSecondaryPhysicsEnabled = useCharacter((s) => s.setSecondaryPhysicsEnabled);
  const hairPhysicsEnabled = useCharacter((s) => s.hairPhysicsEnabled);
  const setHairPhysicsEnabled = useCharacter((s) => s.setHairPhysicsEnabled);
  const clothPhysicsEnabled = useCharacter((s) => s.clothPhysicsEnabled);
  const setClothPhysicsEnabled = useCharacter((s) => s.setClothPhysicsEnabled);
  const secondaryStiffness = useCharacter((s) => s.secondaryStiffness);
  const setSecondaryStiffness = useCharacter((s) => s.setSecondaryStiffness);
  const secondaryWindIntensity = useCharacter((s) => s.secondaryWindIntensity);
  const setSecondaryWindIntensity = useCharacter((s) => s.setSecondaryWindIntensity);
  const triggerSecondaryImpulse = useCharacter((s) => s.triggerSecondaryImpulse);
  const skinPhysicsEnabled = useCharacter((s) => s.skinPhysicsEnabled);
  const setSkinPhysicsEnabled = useCharacter((s) => s.setSkinPhysicsEnabled);
  const skinRippleStrength = useCharacter((s) => s.skinRippleStrength);
  const setSkinRippleStrength = useCharacter((s) => s.setSkinRippleStrength);
  const skinTrailingStrength = useCharacter((s) => s.skinTrailingStrength);
  const setSkinTrailingStrength = useCharacter((s) => s.setSkinTrailingStrength);
  const skinWaveShape = useCharacter((s) => s.skinWaveShape);
  const setSkinWaveShape = useCharacter((s) => s.setSkinWaveShape);
  const skinWaveSpeed = useCharacter((s) => s.skinWaveSpeed);
  const setSkinWaveSpeed = useCharacter((s) => s.setSkinWaveSpeed);
  const skinWavelength = useCharacter((s) => s.skinWavelength);
  const setSkinWavelength = useCharacter((s) => s.setSkinWavelength);
  const skinDecay = useCharacter((s) => s.skinDecay);
  const setSkinDecay = useCharacter((s) => s.setSkinDecay);
  const skinHandTouchEnabled = useCharacter((s) => s.skinHandTouchEnabled);
  const setSkinHandTouchEnabled = useCharacter((s) => s.setSkinHandTouchEnabled);
  const skinHandTouchStrength = useCharacter((s) => s.skinHandTouchStrength);
  const setSkinHandTouchStrength = useCharacter((s) => s.setSkinHandTouchStrength);
  const skinRelightDents = useCharacter((s) => s.skinRelightDents);
  const setSkinRelightDents = useCharacter((s) => s.setSkinRelightDents);
  const triggerSkinRipple = useCharacter((s) => s.triggerSkinRipple);

  // Graphics settings store
  const preset = useGraphicsSettings((s) => s.preset);
  const renderScale = useGraphicsSettings((s) => s.renderScale);
  const shadowQuality = useGraphicsSettings((s) => s.shadowQuality);
  const anisotropy = useGraphicsSettings((s) => s.anisotropy);
  const roomPostFx = useGraphicsSettings((s) => s.roomPostFx);
  const maxFps = useGraphicsSettings((s) => s.maxFps);
  const glassBlur = useGraphicsSettings((s) => s.glassBlur);
  const bakedLighting = useGraphicsSettings((s) => s.bakedLighting);
  const applyPreset = useGraphicsSettings((s) => s.applyPreset);
  const updateGraphics = useGraphicsSettings((s) => s.updateGraphics);

  // Character / render store
  const enbEnabled = useCharacter((s) => s.enbEnabled);
  const enbParams = useCharacter((s) => s.enbParams);
  const postFxParams = useCharacter((s) => s.postFxParams);
  const setEnbEnabled = useCharacter((s) => s.setEnbEnabled);
  const setEnbParams = useCharacter((s) => s.setEnbParams);
  const setPostFxParams = useCharacter((s) => s.setPostFxParams);
  const reshadeEnabled = useCharacter((s) => s.reshadeEnabled);
  const reshadePresetId = useCharacter((s) => s.reshadePresetId);
  const reshade = useCharacter((s) => s.reshade);
  const setReshadeEnabled = useCharacter((s) => s.setReshadeEnabled);
  const applyReshadePreset = useCharacter((s) => s.applyReshadePreset);
  const updateReshadeTechnique = useCharacter((s) => s.updateReshadeTechnique);
  const fx = useCharacter((s) => s.fx);
  const toggleFx = useCharacter((s) => s.toggleFx);
  const grade = useCharacter((s) => s.grade);
  const setGrade = useCharacter((s) => s.setGrade);
  const skinSss = useCharacter((s) => s.skinSss);
  const setSkinSss = useCharacter((s) => s.setSkinSss);
  const toneMapping = useCharacter((s) => s.toneMapping);
  const setToneMapping = useCharacter((s) => s.setToneMapping);
  const unrestrictedSlots = useCharacter((s) => s.unrestrictedSlots);
  const setUnrestrictedSlots = useCharacter((s) => s.setUnrestrictedSlots);
  const nsfwEnabled = useCharacter((s) => s.nsfwEnabled);
  const setNsfwEnabled = useCharacter((s) => s.setNsfwEnabled);
  const autoBlink = useCharacter((s) => s.autoBlink);
  const setAutoBlink = useCharacter((s) => s.setAutoBlink);
  const showMesh = useCharacter((s) => s.showMesh);
  const setShowMesh = useCharacter((s) => s.setShowMesh);
  const previewMode = useCharacter((s) => s.previewMode);
  const setPreviewMode = useCharacter((s) => s.setPreviewMode);

  const perf = useRenderStats();

  const handleResetDefaults = () => {
    applyPreset('medium');
    const s = useCharacter.getState();
    s.setToneMapping('aces');
    s.setEnvMode('studio');
    s.setEnvIntensity(1);
    s.setEnvRotation(0);
    s.setExposure(1);
    s.setGrade({ ambient: 0, contrast: 0, saturation: 0 });
    s.resetCameraView();
    s.setShowMesh(false);
    s.setUnrestrictedSlots(false);
    s.setToast('Settings reset to defaults');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-surface/65 backdrop-blur-[6px] p-4 sm:p-6 pointer-events-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="w-[740px] max-w-full rounded-md bg-surface-container-low/95 backdrop-blur-[24px] border border-outline-variant overflow-hidden flex flex-col shadow-2xl">
        {/* Modal Header */}
        <header className="h-[54px] px-4 border-b border-outline-variant flex items-center justify-between shrink-0">
          <div className="flex items-baseline gap-3">
            <h1 id="settings-modal-title" className="font-headline text-[16px] font-medium text-on-surface">
              Studio Settings
            </h1>
            <span className="font-mono text-[10px] text-on-surface-variant tracking-wider">
              SYSTEM &amp; VIEWPORT
            </span>
          </div>
          <div className="flex items-center gap-2">
            <kbd className="font-mono text-[10px] text-on-surface-variant px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant">
              Esc
            </kbd>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="w-8 h-8 rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high flex items-center justify-center transition-colors"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[1.5]" aria-hidden>
                <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </header>

        {/* Modal Body: Left Category Nav + Right Settings Pane */}
        <div className="grid grid-cols-1 sm:grid-cols-[204px_1fr] h-[460px] max-h-[70vh]">
          {/* Left Category Sidebar */}
          <nav
            aria-label="Settings categories"
            className="bg-surface/60 border-b sm:border-b-0 sm:border-r border-outline-variant p-3 flex sm:flex-col gap-1 overflow-x-auto sm:overflow-x-visible scrollbar-none shrink-0"
          >
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'sm:w-full min-h-[40px] px-3 rounded border flex items-center gap-2 text-left shrink-0 transition-colors',
                    active
                      ? 'bg-surface-container border-primary text-on-surface'
                      : 'bg-transparent border-transparent text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
                  )}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className={cn(
                      'w-4 h-4 fill-none stroke-current stroke-[1.5] shrink-0',
                      active ? 'text-primary' : '',
                    )}
                    aria-hidden
                  >
                    {tab.id === 'graphics' && (
                      <>
                        <line x1="4" y1="6" x2="20" y2="6" />
                        <line x1="4" y1="12" x2="20" y2="12" />
                        <line x1="4" y1="18" x2="20" y2="18" />
                        <circle cx="9" cy="6" r="2" fill="currentColor" />
                        <circle cx="15" cy="12" r="2" fill="currentColor" />
                        <circle cx="11" cy="18" r="2" fill="currentColor" />
                      </>
                    )}
                    {tab.id === 'lighting' && (
                      <>
                        <circle cx="12" cy="12" r="4" />
                        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                      </>
                    )}
                    {tab.id === 'camera' && (
                      <>
                        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" strokeLinejoin="round" />
                        <circle cx="12" cy="13" r="4" />
                      </>
                    )}
                    {tab.id === 'skin_physic' && (
                      <>
                        <path d="M2 12c2.5-3 5-3 7.5 0s5 3 7.5 0 3.5-2.5 5-1" strokeLinecap="round" />
                        <path d="M2 17c2.5-3 5-3 7.5 0s5 3 7.5 0 3.5-2.5 5-1" strokeLinecap="round" opacity="0.6" />
                      </>
                    )}
                    {tab.id === 'viewport' && (
                      <>
                        <rect x="3" y="4" width="18" height="14" rx="2" />
                        <path d="M8 20h8M12 18v2" strokeLinecap="round" />
                      </>
                    )}
                    {tab.id === 'keybinds' && (
                      <>
                        <rect x="2" y="5" width="20" height="14" rx="2" />
                        <path d="M6 9h2M10 9h2M14 9h4M6 13h4M12 13h6" strokeLinecap="round" />
                      </>
                    )}
                  </svg>
                  <span className="font-label text-[12px] font-medium whitespace-nowrap">
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right Settings Content */}
          <div className="overflow-y-auto scrollbar-none p-4 space-y-4">
            {/* Tab 1: Graphics & Render */}
            {activeTab === 'graphics' && (
              <div className="space-y-4">
                <div>
                  <div className="flex items-baseline justify-between mb-2">
                    <span className="font-label text-[12px] text-on-surface">Render Quality Preset</span>
                    <span className="font-mono text-[10px] text-primary uppercase tabular-nums">
                      {preset} · {perf.fps ? `${perf.fps} FPS` : '60 FPS'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded bg-surface border border-outline-variant">
                    {PRESET_OPTIONS.map((opt) => {
                      const active = preset === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => applyPreset(opt.id)}
                          className={cn(
                            'min-h-8 rounded-sm font-label text-[12px] transition-colors',
                            active
                              ? 'bg-surface-container border border-primary text-on-surface'
                              : 'text-on-surface-variant hover:text-on-surface',
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Resolution Scale & Shadow Quality */}
                <div className="space-y-3 pt-3 border-t border-outline-variant">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-[12px] text-on-surface-variant">
                      Render Resolution Scale
                    </span>
                    <div className="inline-flex items-center gap-1">
                      {RENDER_SCALE_OPTIONS.map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => updateGraphics({ renderScale: opt.val })}
                          className={cn(
                            'min-h-7 px-2 rounded-sm font-mono text-[10px] transition-colors',
                            renderScale === opt.val
                              ? 'bg-surface-container border border-primary text-on-surface'
                              : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface',
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-[12px] text-on-surface-variant">
                      Shadow Map Resolution
                    </span>
                    <div className="inline-flex items-center gap-1">
                      {SHADOW_OPTIONS.map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => updateGraphics({ shadowQuality: opt.val })}
                          className={cn(
                            'min-h-7 px-2 rounded-sm font-mono text-[10px] transition-colors',
                            shadowQuality === opt.val
                              ? 'bg-surface-container border border-primary text-on-surface'
                              : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface',
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-[12px] text-on-surface-variant">
                      Anisotropy / FPS Cap
                    </span>
                    <div className="inline-flex items-center gap-2">
                      <div className="inline-flex items-center gap-1">
                        {ANISO_OPTIONS.map((opt) => (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => updateGraphics({ anisotropy: opt.val })}
                            className={cn(
                              'min-h-7 px-1.5 rounded-sm font-mono text-[10px] transition-colors',
                              anisotropy === opt.val
                                ? 'bg-surface-container border border-primary text-on-surface'
                                : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface',
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <span className="h-4 w-px bg-outline-variant" />
                      <div className="inline-flex items-center gap-1">
                        {FPS_OPTIONS.map((opt) => (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => updateGraphics({ maxFps: opt.val })}
                            className={cn(
                              'min-h-7 px-1.5 rounded-sm font-mono text-[10px] transition-colors',
                              maxFps === opt.val
                                ? 'bg-surface-container border border-primary text-on-surface'
                                : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface',
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Feature Toggles */}
                <div className="space-y-2 pt-3 border-t border-outline-variant">
                  <div className="min-h-[44px] px-3 py-2 rounded bg-surface-container border border-outline-variant flex items-center justify-between gap-3">
                    <div>
                      <p className="font-label text-[12px] text-on-surface">
                        Subsurface Scattering (Skin SSS)
                      </p>
                      <p className="font-body text-[11px] text-on-surface-variant">
                        Physically based dermal light transmission
                      </p>
                    </div>
                    <ModalToggle
                      checked={skinSss > 0}
                      onChange={(on) => setSkinSss(on ? 0.45 : 0)}
                      label="Toggle Subsurface Scattering"
                    />
                  </div>

                  <div className="min-h-[44px] px-3 py-2 rounded bg-surface-container border border-outline-variant flex items-center justify-between gap-3">
                    <div>
                      <p className="font-label text-[12px] text-on-surface">
                        Baked Lighting (Rendered)
                      </p>
                      <p className="font-body text-[11px] text-on-surface-variant">
                        Cycles lightmap &amp; ambient occlusion in 3D scenes
                      </p>
                    </div>
                    <ModalToggle
                      checked={bakedLighting}
                      onChange={(val) => updateGraphics({ bakedLighting: val })}
                      label="Toggle Baked Lighting"
                    />
                  </div>

                  <div className="min-h-[44px] px-3 py-2 rounded bg-surface-container border border-outline-variant flex items-center justify-between gap-3">
                    <div>
                      <p className="font-label text-[12px] text-on-surface">UI Glass Blur</p>
                      <p className="font-body text-[11px] text-on-surface-variant">
                        Frosted backdrop blur on HUD panels
                      </p>
                    </div>
                    <ModalToggle
                      checked={glassBlur}
                      onChange={(val) => updateGraphics({ glassBlur: val })}
                      label="Toggle UI Glass Blur"
                    />
                  </div>
                </div>

                {/* Tone Mapping Curve */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-outline-variant">
                  <span className="font-label text-[12px] text-on-surface-variant">
                    Tone Mapping Curve
                  </span>
                  <div className="inline-flex items-center gap-1">
                    {TONE_MAPPING_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setToneMapping(opt.id)}
                        className={cn(
                          'min-h-8 px-2 rounded-sm font-mono text-[10px] transition-colors',
                          toneMapping === opt.id
                            ? 'bg-surface-container border border-primary text-on-surface'
                            : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Collapsible ENB, Post-FX & Color Grading */}
                <details className="group pt-3 border-t border-outline-variant">
                  <summary className="flex cursor-pointer list-none items-center justify-between font-mono text-[10px] uppercase text-on-surface-variant hover:text-on-surface">
                    <span>ENB, Post-FX &amp; Color Grading</span>
                    <span className="transition-transform group-open:rotate-90">›</span>
                  </summary>
                  <div className="mt-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-[12px] text-on-surface-variant">Room Post-FX</span>
                      <div className="inline-flex items-center gap-1">
                        {ROOM_FX_OPTIONS.map((opt) => (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => updateGraphics({ roomPostFx: opt.val })}
                            className={cn(
                              'min-h-7 px-2 rounded-sm font-mono text-[10px] transition-colors',
                              roomPostFx === opt.val
                                ? 'bg-surface-container border border-primary text-on-surface'
                                : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface',
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {FX_CHIPS.map((chip) => {
                        const on = fx[chip.key];
                        return (
                          <button
                            key={chip.key}
                            type="button"
                            onClick={() => toggleFx(chip.key)}
                            className={cn(
                              'min-h-7 px-2.5 rounded-sm font-mono text-[10px] transition-colors',
                              on
                                ? 'bg-surface-container border border-primary text-on-surface'
                                : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface',
                            )}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-2.5 pt-1">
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
                  </div>
                </details>
              </div>
            )}

            {/* Tab 2: Studio Lighting */}
            {activeTab === 'lighting' && <HdrPanel onClose={onClose} />}

            {/* Tab 2b: ENB (Engine / HDR Rendering) */}
            {activeTab === 'enb' && (
              <div className="space-y-4">
                <div className="space-y-3 rounded bg-surface-container border border-outline-variant p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-label text-[12px] text-on-surface">ENB Engine Layer</p>
                      <p className="font-body text-[11px] text-on-surface-variant">
                        Skyrim enbpalette.png LUT &amp; subsurface warmth diffusion
                      </p>
                    </div>
                    <ModalToggle
                      checked={enbEnabled}
                      onChange={setEnbEnabled}
                      label="Toggle ENB Layer"
                    />
                  </div>
                  <HudSlider
                    label="ENB Palette Mix (enbpalette.png)"
                    min={0}
                    max={1}
                    step={0.01}
                    value={enbParams.enbMix}
                    display={`${Math.round(enbParams.enbMix * 100)}%`}
                    onChange={(enbMix) => setEnbParams({ enbMix })}
                  />
                  <HudSlider
                    label="ENB Skin Warmth (SSS)"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={enbParams.sssWarmth}
                    display={`${Math.round(enbParams.sssWarmth * 100)}%`}
                    onChange={(sssWarmth) => setEnbParams({ sssWarmth })}
                  />
                </div>

                {/* Bloom, Vignette, Grain & Floor Reflections */}
                <div className="space-y-3 rounded bg-surface-container border border-outline-variant p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                      Bloom, Vignette, Grain &amp; Reflections
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPostFxParams({
                          bloomIntensity: 0.16,
                          bloomThreshold: 0.9,
                          bloomRadius: 0.45,
                          vignetteDarkness: 0.48,
                          vignetteOffset: 0.34,
                          grainOpacity: 0.045,
                          floorReflection: 0,
                          fillColor: '#dce6f2',
                          rimColor: '#f0dfbe',
                          bounceColor: '#faeee4',
                        })
                      }
                      className="rounded-sm border border-outline-variant bg-surface px-2 py-0.5 font-mono text-[10px] text-on-surface-variant hover:text-on-surface"
                    >
                      Reset
                    </button>
                  </div>
                  <HudSlider
                    label="Bloom Intensity"
                    min={0}
                    max={1.5}
                    step={0.02}
                    value={postFxParams.bloomIntensity}
                    display={postFxParams.bloomIntensity.toFixed(2)}
                    onChange={(bloomIntensity) => setPostFxParams({ bloomIntensity })}
                  />
                  <HudSlider
                    label="Bloom Threshold"
                    min={0.1}
                    max={2.0}
                    step={0.05}
                    value={postFxParams.bloomThreshold}
                    display={postFxParams.bloomThreshold.toFixed(2)}
                    onChange={(bloomThreshold) => setPostFxParams({ bloomThreshold })}
                  />
                  <HudSlider
                    label="Bloom Radius"
                    min={0.1}
                    max={1.0}
                    step={0.02}
                    value={postFxParams.bloomRadius}
                    display={postFxParams.bloomRadius.toFixed(2)}
                    onChange={(bloomRadius) => setPostFxParams({ bloomRadius })}
                  />
                  <HudSlider
                    label="Vignette Darkness"
                    min={0}
                    max={1.0}
                    step={0.02}
                    value={postFxParams.vignetteDarkness}
                    display={`${Math.round(postFxParams.vignetteDarkness * 100)}%`}
                    onChange={(vignetteDarkness) => setPostFxParams({ vignetteDarkness })}
                  />
                  <HudSlider
                    label="Vignette Offset"
                    min={0.05}
                    max={0.8}
                    step={0.02}
                    value={postFxParams.vignetteOffset}
                    display={postFxParams.vignetteOffset.toFixed(2)}
                    onChange={(vignetteOffset) => setPostFxParams({ vignetteOffset })}
                  />
                  <HudSlider
                    label="Film Grain Opacity"
                    min={0}
                    max={0.2}
                    step={0.005}
                    value={postFxParams.grainOpacity}
                    display={`${Math.round(postFxParams.grainOpacity * 100)}%`}
                    onChange={(grainOpacity) => setPostFxParams({ grainOpacity })}
                  />
                  <HudSlider
                    label="Floor Reflection"
                    min={0}
                    max={2.0}
                    step={0.05}
                    value={postFxParams.floorReflection}
                    display={`${Math.round(postFxParams.floorReflection * 100)}%`}
                    onChange={(floorReflection) => setPostFxParams({ floorReflection })}
                  />
                </div>

                {/* Fill / Rim / Bounce Light Colors */}
                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                    Fill / Rim / Bounce Light Colors
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="flex flex-col gap-1 font-mono text-[10px] text-on-surface-variant">
                      <span>Fill</span>
                      <input
                        type="color"
                        value={postFxParams.fillColor}
                        onChange={(e) => setPostFxParams({ fillColor: e.target.value })}
                        className="h-7 w-full cursor-pointer rounded-sm border border-outline-variant bg-surface"
                      />
                    </label>
                    <label className="flex flex-col gap-1 font-mono text-[10px] text-on-surface-variant">
                      <span>Rim</span>
                      <input
                        type="color"
                        value={postFxParams.rimColor}
                        onChange={(e) => setPostFxParams({ rimColor: e.target.value })}
                        className="h-7 w-full cursor-pointer rounded-sm border border-outline-variant bg-surface"
                      />
                    </label>
                    <label className="flex flex-col gap-1 font-mono text-[10px] text-on-surface-variant">
                      <span>Bounce</span>
                      <input
                        type="color"
                        value={postFxParams.bounceColor}
                        onChange={(e) => setPostFxParams({ bounceColor: e.target.value })}
                        className="h-7 w-full cursor-pointer rounded-sm border border-outline-variant bg-surface"
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2c: ReShade (Post-Processing Injector) */}
            {activeTab === 'reshade' && (
              <div className="space-y-3">
                <div className="space-y-3 rounded bg-surface-container border border-outline-variant p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-label text-[12px] text-on-surface">ReShade Injector</p>
                      <p className="font-body text-[11px] text-on-surface-variant">
                        Post-tonemap sRGB .fx techniques (Pure 1.0.2, Nolvus, Custom)
                      </p>
                    </div>
                    <ModalToggle
                      checked={reshadeEnabled}
                      onChange={setReshadeEnabled}
                      label="Toggle ReShade"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['pure', 'pure-clean', 'nolvus', 'off'] as Array<Exclude<ReShadePresetId, 'custom'>>).map(
                      (id) => {
                        const active = reshadeEnabled && reshadePresetId === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              if (!reshadeEnabled && id !== 'off') setReshadeEnabled(true);
                              applyReshadePreset(id);
                            }}
                            className={cn(
                              'min-h-8 px-2 rounded-sm font-mono text-[10px] transition-colors',
                              active
                                ? 'bg-surface-container-high border border-primary text-on-surface'
                                : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface',
                            )}
                          >
                            {RESHADE_PRESETS[id].label}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>

                {/* DPX.fx */}
                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-on-surface">DPX.fx</span>
                    <ModalToggle
                      checked={reshade.dpx.enabled}
                      onChange={(enabled) => updateReshadeTechnique('dpx', { enabled })}
                      label="Toggle DPX.fx"
                    />
                  </div>
                  {reshade.dpx.enabled && (
                    <div className="space-y-2 pt-1">
                      <HudSlider
                        label="Strength"
                        min={0}
                        max={1}
                        step={0.01}
                        value={reshade.dpx.strength}
                        display={`${Math.round(reshade.dpx.strength * 100)}%`}
                        onChange={(strength) => updateReshadeTechnique('dpx', { strength })}
                      />
                      <HudSlider
                        label="Contrast"
                        min={-0.5}
                        max={0.5}
                        step={0.01}
                        value={reshade.dpx.contrast}
                        display={`${Math.round(reshade.dpx.contrast * 100)}%`}
                        onChange={(contrast) => updateReshadeTechnique('dpx', { contrast })}
                      />
                      <HudSlider
                        label="Colorfulness"
                        min={-0.5}
                        max={1.0}
                        step={0.01}
                        value={reshade.dpx.colorfulness}
                        display={`${Math.round(reshade.dpx.colorfulness * 100)}%`}
                        onChange={(colorfulness) => updateReshadeTechnique('dpx', { colorfulness })}
                      />
                    </div>
                  )}
                </div>

                {/* ColorMatrix.fx */}
                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-on-surface">ColorMatrix.fx</span>
                    <ModalToggle
                      checked={reshade.colorMatrix.enabled}
                      onChange={(enabled) => updateReshadeTechnique('colorMatrix', { enabled })}
                      label="Toggle ColorMatrix.fx"
                    />
                  </div>
                  {reshade.colorMatrix.enabled && (
                    <HudSlider
                      label="Strength"
                      min={0}
                      max={1}
                      step={0.01}
                      value={reshade.colorMatrix.strength}
                      display={`${Math.round(reshade.colorMatrix.strength * 100)}%`}
                      onChange={(strength) => updateReshadeTechnique('colorMatrix', { strength })}
                    />
                  )}
                </div>

                {/* PD80 Shadows / Midtones / Highlights */}
                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-on-surface">PD80_SMH.fx (Split Tone)</span>
                    <ModalToggle
                      checked={reshade.smh.enabled}
                      onChange={(enabled) => updateReshadeTechnique('smh', { enabled })}
                      label="Toggle PD80 Split Tone"
                    />
                  </div>
                  {reshade.smh.enabled && (
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-3 gap-2">
                        <label className="flex flex-col gap-1 font-mono text-[10px] text-on-surface-variant">
                          <span>Shadows</span>
                          <input
                            type="color"
                            value={reshade.smh.shadowColor}
                            onChange={(e) => updateReshadeTechnique('smh', { shadowColor: e.target.value })}
                            className="h-7 w-full cursor-pointer rounded-sm border border-outline-variant bg-surface"
                          />
                        </label>
                        <label className="flex flex-col gap-1 font-mono text-[10px] text-on-surface-variant">
                          <span>Midtones</span>
                          <input
                            type="color"
                            value={reshade.smh.midtoneColor}
                            onChange={(e) => updateReshadeTechnique('smh', { midtoneColor: e.target.value })}
                            className="h-7 w-full cursor-pointer rounded-sm border border-outline-variant bg-surface"
                          />
                        </label>
                        <label className="flex flex-col gap-1 font-mono text-[10px] text-on-surface-variant">
                          <span>Highlights</span>
                          <input
                            type="color"
                            value={reshade.smh.highlightColor}
                            onChange={(e) => updateReshadeTechnique('smh', { highlightColor: e.target.value })}
                            className="h-7 w-full cursor-pointer rounded-sm border border-outline-variant bg-surface"
                          />
                        </label>
                      </div>
                      <HudSlider
                        label="Shadow Strength"
                        min={0}
                        max={1}
                        step={0.01}
                        value={reshade.smh.shadowStrength}
                        display={`${Math.round(reshade.smh.shadowStrength * 100)}%`}
                        onChange={(shadowStrength) => updateReshadeTechnique('smh', { shadowStrength })}
                      />
                      <HudSlider
                        label="Midtone Strength"
                        min={0}
                        max={1}
                        step={0.01}
                        value={reshade.smh.midtoneStrength}
                        display={`${Math.round(reshade.smh.midtoneStrength * 100)}%`}
                        onChange={(midtoneStrength) => updateReshadeTechnique('smh', { midtoneStrength })}
                      />
                      <HudSlider
                        label="Highlight Strength"
                        min={0}
                        max={1}
                        step={0.01}
                        value={reshade.smh.highlightStrength}
                        display={`${Math.round(reshade.smh.highlightStrength * 100)}%`}
                        onChange={(highlightStrength) => updateReshadeTechnique('smh', { highlightStrength })}
                      />
                    </div>
                  )}
                </div>

                {/* Levels.fx */}
                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-on-surface">Levels.fx</span>
                    <ModalToggle
                      checked={reshade.levels.enabled}
                      onChange={(enabled) => updateReshadeTechnique('levels', { enabled })}
                      label="Toggle Levels.fx"
                    />
                  </div>
                  {reshade.levels.enabled && (
                    <div className="space-y-2 pt-1">
                      <HudSlider
                        label="Black Point"
                        min={0}
                        max={0.25}
                        step={0.005}
                        value={reshade.levels.blackPoint}
                        display={reshade.levels.blackPoint.toFixed(3)}
                        onChange={(blackPoint) => updateReshadeTechnique('levels', { blackPoint })}
                      />
                      <HudSlider
                        label="White Point"
                        min={0.75}
                        max={1}
                        step={0.005}
                        value={reshade.levels.whitePoint}
                        display={reshade.levels.whitePoint.toFixed(3)}
                        onChange={(whitePoint) => updateReshadeTechnique('levels', { whitePoint })}
                      />
                      <HudSlider
                        label="Gamma"
                        min={0.5}
                        max={1.5}
                        step={0.02}
                        value={reshade.levels.gamma}
                        display={reshade.levels.gamma.toFixed(2)}
                        onChange={(gamma) => updateReshadeTechnique('levels', { gamma })}
                      />
                    </div>
                  )}
                </div>

                {/* Vibrance.fx */}
                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-on-surface">Vibrance.fx</span>
                    <ModalToggle
                      checked={reshade.vibrance.enabled}
                      onChange={(enabled) => updateReshadeTechnique('vibrance', { enabled })}
                      label="Toggle Vibrance.fx"
                    />
                  </div>
                  {reshade.vibrance.enabled && (
                    <HudSlider
                      label="Vibrance"
                      min={-1}
                      max={1}
                      step={0.02}
                      value={reshade.vibrance.amount}
                      display={`${Math.round(reshade.vibrance.amount * 100)}%`}
                      onChange={(amount) => updateReshadeTechnique('vibrance', { amount })}
                    />
                  )}
                </div>

                {/* DELC_Sharpen.fx */}
                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-on-surface">DELC_Sharpen.fx</span>
                    <ModalToggle
                      checked={reshade.sharpen.enabled}
                      onChange={(enabled) => updateReshadeTechnique('sharpen', { enabled })}
                      label="Toggle DELC Sharpen"
                    />
                  </div>
                  {reshade.sharpen.enabled && (
                    <div className="space-y-2 pt-1">
                      <HudSlider
                        label="Strength"
                        min={0}
                        max={1.5}
                        step={0.05}
                        value={reshade.sharpen.strength}
                        display={reshade.sharpen.strength.toFixed(2)}
                        onChange={(strength) => updateReshadeTechnique('sharpen', { strength })}
                      />
                      <HudSlider
                        label="Clamp"
                        min={0}
                        max={0.5}
                        step={0.01}
                        value={reshade.sharpen.clamp}
                        display={reshade.sharpen.clamp.toFixed(2)}
                        onChange={(clamp) => updateReshadeTechnique('sharpen', { clamp })}
                      />
                    </div>
                  )}
                </div>

                {/* ArtisticVignette.fx */}
                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-on-surface">ArtisticVignette.fx</span>
                    <ModalToggle
                      checked={reshade.vignette.enabled}
                      onChange={(enabled) => updateReshadeTechnique('vignette', { enabled })}
                      label="Toggle ArtisticVignette.fx"
                    />
                  </div>
                  {reshade.vignette.enabled && (
                    <div className="space-y-2 pt-1">
                      <HudSlider
                        label="Darkness"
                        min={0}
                        max={1}
                        step={0.02}
                        value={reshade.vignette.darkness}
                        display={`${Math.round(reshade.vignette.darkness * 100)}%`}
                        onChange={(darkness) => updateReshadeTechnique('vignette', { darkness })}
                      />
                      <HudSlider
                        label="Offset"
                        min={0.05}
                        max={0.8}
                        step={0.02}
                        value={reshade.vignette.offset}
                        display={reshade.vignette.offset.toFixed(2)}
                        onChange={(offset) => updateReshadeTechnique('vignette', { offset })}
                      />
                    </div>
                  )}
                </div>

                {/* SimpleGrain.fx */}
                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-on-surface">SimpleGrain.fx</span>
                    <ModalToggle
                      checked={reshade.grain.enabled}
                      onChange={(enabled) => updateReshadeTechnique('grain', { enabled })}
                      label="Toggle SimpleGrain.fx"
                    />
                  </div>
                  {reshade.grain.enabled && (
                    <HudSlider
                      label="Opacity"
                      min={0}
                      max={0.2}
                      step={0.005}
                      value={reshade.grain.opacity}
                      display={`${Math.round(reshade.grain.opacity * 100)}%`}
                      onChange={(opacity) => updateReshadeTechnique('grain', { opacity })}
                    />
                  )}
                </div>
              </div>
            )}

            {/* Tab 3: Camera & Orbit */}
            {activeTab === 'camera' && (
              <div className="space-y-4">
                <StudioCameraPanel />
                <div className="border-t border-outline-variant pt-3">
                  <CameraPanel onClose={onClose} />
                </div>
              </div>
            )}

            {/* Tab 4: Hairs */}
            {activeTab === 'hairs' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                    Hair Rendering &amp; Pass Tuning
                  </span>
                  <button
                    type="button"
                    onClick={() => setHair({ ...DEFAULT_HAIR, tone: hair.tone })}
                    className="rounded-sm border border-outline-variant bg-surface-container px-2 py-1 font-mono text-[10px] text-on-surface-variant hover:text-on-surface"
                  >
                    Reset Hair Pass
                  </button>
                </div>

                <div className="space-y-3 rounded bg-surface-container border border-outline-variant p-3">
                  <HudSlider
                    label="Hair Opacity"
                    min={0}
                    max={1}
                    step={0.01}
                    value={hair.alpha}
                    display={`${Math.round(hair.alpha * 100)}%`}
                    onChange={(alpha) => setHair({ alpha })}
                  />
                  <HudSlider
                    label="Hair Gloss / Sheen"
                    min={0}
                    max={1}
                    step={0.01}
                    value={hair.gloss}
                    display={`${Math.round(hair.gloss * 100)}%`}
                    onChange={(gloss) => setHair({ gloss })}
                  />
                  <HudSlider
                    label="Vertical Fit Offset"
                    min={-1}
                    max={1}
                    step={0.01}
                    value={hair.hairOffset}
                    display={`${hair.hairOffset > 0 ? '+' : ''}${hair.hairOffset.toFixed(2)}`}
                    onChange={(hairOffset) => setHair({ hairOffset })}
                  />
                  <HudSlider
                    label="Normal Map Fade"
                    min={0}
                    max={1}
                    step={0.01}
                    value={hair.matNormalFade}
                    display={`${Math.round(hair.matNormalFade * 100)}%`}
                    onChange={(matNormalFade) => setHair({ matNormalFade })}
                  />
                </div>

                <div className="space-y-3 rounded bg-surface-container border border-outline-variant p-3">
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                    Hair Sway Pass
                  </span>
                  <HudSlider
                    label="Sway Base"
                    min={0}
                    max={2}
                    step={0.05}
                    value={hair.swayBase}
                    display={hair.swayBase.toFixed(2)}
                    onChange={(swayBase) => setHair({ swayBase })}
                  />
                  <HudSlider
                    label="Sway Stiffness Gain"
                    min={0}
                    max={3}
                    step={0.05}
                    value={hair.swayStiffGain}
                    display={hair.swayStiffGain.toFixed(2)}
                    onChange={(swayStiffGain) => setHair({ swayStiffGain })}
                  />
                  <HudSlider
                    label="Sway Wind Gain"
                    min={0}
                    max={3}
                    step={0.05}
                    value={hair.swayWindGain}
                    display={hair.swayWindGain.toFixed(2)}
                    onChange={(swayWindGain) => setHair({ swayWindGain })}
                  />
                  <HudSlider
                    label="Sway Impulse Gain"
                    min={0}
                    max={3}
                    step={0.05}
                    value={hair.swayImpulseGain}
                    display={hair.swayImpulseGain.toFixed(2)}
                    onChange={(swayImpulseGain) => setHair({ swayImpulseGain })}
                  />
                </div>
              </div>
            )}

            {/* Tab 5: Physic */}
            {activeTab === 'physic' && (
              <div className="space-y-4">
                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                    CBPC Soft-Body &amp; Collisions
                  </span>
                  <div className="flex items-center justify-between py-1">
                    <span className="font-label text-[12px] text-on-surface">CBPC Soft-Body Physics</span>
                    <ModalToggle
                      checked={bodyPhysicsEnabled}
                      onChange={setBodyPhysicsEnabled}
                      label="CBPC Soft-Body Physics"
                    />
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="font-label text-[12px] text-on-surface">CBPC Hand / Arm Collisions</span>
                    <ModalToggle
                      checked={bodyCollisionsEnabled}
                      onChange={setBodyCollisionsEnabled}
                      label="CBPC Hand and Arm Collisions"
                    />
                  </div>
                  <HudSlider
                    label="Soft-Body Bounciness"
                    min={0}
                    max={1}
                    step={0.01}
                    value={bodyPhysicsBounciness}
                    display={`${Math.round(bodyPhysicsBounciness * 100)}%`}
                    onChange={setBodyPhysicsBounciness}
                  />
                  <button
                    type="button"
                    onClick={triggerPhysicsImpulse}
                    className="w-full min-h-8 rounded bg-surface border border-outline-variant font-mono text-[10px] uppercase tracking-wider text-on-surface hover:border-primary"
                  >
                    Test CBPC Bounce Impulse
                  </button>
                </div>

                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                    HDT / Secondary Physics (Hair &amp; Cloth)
                  </span>
                  <div className="flex items-center justify-between py-1">
                    <span className="font-label text-[12px] text-on-surface">Secondary Physics Master</span>
                    <ModalToggle
                      checked={secondaryPhysicsEnabled}
                      onChange={setSecondaryPhysicsEnabled}
                      label="Secondary Physics Master"
                    />
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="font-label text-[12px] text-on-surface">HDT Hair Physics</span>
                    <ModalToggle
                      checked={hairPhysicsEnabled}
                      onChange={setHairPhysicsEnabled}
                      label="HDT Hair Physics"
                    />
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="font-label text-[12px] text-on-surface">HDT Cloth Physics</span>
                    <ModalToggle
                      checked={clothPhysicsEnabled}
                      onChange={setClothPhysicsEnabled}
                      label="HDT Cloth Physics"
                    />
                  </div>
                  <HudSlider
                    label="Stiffness"
                    min={0}
                    max={1}
                    step={0.01}
                    value={secondaryStiffness}
                    display={`${Math.round(secondaryStiffness * 100)}%`}
                    onChange={setSecondaryStiffness}
                  />
                  <HudSlider
                    label="Wind Intensity"
                    min={0}
                    max={1}
                    step={0.01}
                    value={secondaryWindIntensity}
                    display={`${Math.round(secondaryWindIntensity * 100)}%`}
                    onChange={setSecondaryWindIntensity}
                  />
                  <button
                    type="button"
                    onClick={triggerSecondaryImpulse}
                    className="w-full min-h-8 rounded bg-surface border border-outline-variant font-mono text-[10px] uppercase tracking-wider text-on-surface hover:border-primary"
                  >
                    Test HDT Sway Impulse
                  </button>
                </div>
              </div>
            )}

            {/* Tab 6: Skin Physic (GPU Ripples, Trailing Flesh & HandTouch Dents) */}
            {activeTab === 'skin_physic' && (
              <div className="space-y-4">
                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                    Skin Physics — GPU Surface Ripples &amp; Trailing Flesh
                  </span>
                  <div className="flex items-center justify-between py-1">
                    <span className="font-label text-[12px] text-on-surface">Skin Physics Enabled</span>
                    <ModalToggle
                      checked={skinPhysicsEnabled}
                      onChange={setSkinPhysicsEnabled}
                      label="Skin Physics Enabled"
                    />
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="font-label text-[12px] text-on-surface">Relight Dents (Normal Perturbation)</span>
                    <ModalToggle
                      checked={skinRelightDents}
                      onChange={setSkinRelightDents}
                      label="Relight Dents"
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="block font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                      Wave Shape
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['slap', 'train'] as const).map((shape) => (
                        <button
                          key={shape}
                          type="button"
                          onClick={() => setSkinWaveShape(shape)}
                          className={cn(
                            'min-h-8 rounded border font-mono text-[10px] uppercase tracking-wider transition-colors',
                            skinWaveShape === shape
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface',
                          )}
                        >
                          {shape === 'slap' ? 'Slap (Dent + Ring)' : 'Wave Train'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <HudSlider
                    label="Ripple Strength"
                    min={0}
                    max={2}
                    step={0.05}
                    value={skinRippleStrength}
                    display={`${Math.round(skinRippleStrength * 100)}%`}
                    onChange={setSkinRippleStrength}
                  />
                  <HudSlider
                    label="Trailing Flesh Lag"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={skinTrailingStrength}
                    display={`${Math.round(skinTrailingStrength * 100)}%`}
                    onChange={setSkinTrailingStrength}
                  />
                  <HudSlider
                    label="Wave Speed"
                    min={0.3}
                    max={2.0}
                    step={0.05}
                    value={skinWaveSpeed}
                    display={`${skinWaveSpeed.toFixed(2)} m/s`}
                    onChange={setSkinWaveSpeed}
                  />
                  <HudSlider
                    label="Wavelength"
                    min={0.025}
                    max={0.12}
                    step={0.005}
                    value={skinWavelength}
                    display={`${(skinWavelength * 100).toFixed(1)} cm`}
                    onChange={setSkinWavelength}
                  />
                  <HudSlider
                    label="Wave Decay"
                    min={0.12}
                    max={0.9}
                    step={0.02}
                    value={skinDecay}
                    display={`${skinDecay.toFixed(2)} s`}
                    onChange={setSkinDecay}
                  />

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={triggerSkinRipple}
                      disabled={!skinPhysicsEnabled}
                      className="min-h-8 rounded bg-surface border border-outline-variant font-mono text-[10px] uppercase tracking-wider text-on-surface hover:border-primary disabled:opacity-40"
                    >
                      Test Skin Ripple
                    </button>
                    <button
                      type="button"
                      onClick={triggerPhysicsImpulse}
                      disabled={!bodyPhysicsEnabled}
                      className="min-h-8 rounded bg-surface border border-outline-variant font-mono text-[10px] uppercase tracking-wider text-on-surface hover:border-primary disabled:opacity-40"
                    >
                      Test CBPC + Skin
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 rounded bg-surface-container border border-outline-variant p-3">
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                    HandTouch — Local Contact Indentation
                  </span>
                  <div className="flex items-center justify-between py-1">
                    <span className="font-label text-[12px] text-on-surface">Hand / Forearm Squish</span>
                    <ModalToggle
                      checked={skinHandTouchEnabled}
                      onChange={setSkinHandTouchEnabled}
                      label="Hand and Forearm Squish"
                    />
                  </div>
                  <HudSlider
                    label="Squish Strength"
                    min={0}
                    max={1}
                    step={0.05}
                    value={skinHandTouchStrength}
                    display={`${Math.round(skinHandTouchStrength * 100)}%`}
                    onChange={setSkinHandTouchStrength}
                  />
                  <div className="flex items-center justify-between pt-1 border-t border-outline-variant/60">
                    <span className="font-label text-[11px] text-on-surface-variant">
                      CBPC Bone Physics (Compare)
                    </span>
                    <ModalToggle
                      checked={bodyPhysicsEnabled}
                      onChange={setBodyPhysicsEnabled}
                      label="CBPC Bone Physics Compare Toggle"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: Viewport & UI */}
            {activeTab === 'viewport' && (
              <div className="space-y-3">
                <div className="min-h-[44px] px-3 py-2.5 rounded bg-surface-container border border-outline-variant flex items-center justify-between gap-3">
                  <div>
                    <p className="font-label text-[12px] text-on-surface">
                      Enable NSFW
                    </p>
                    <p className="font-body text-[11px] text-on-surface-variant">
                      Show 0Necoco BodySlide sliders and BodySlide presets
                    </p>
                  </div>
                  <ModalToggle
                    checked={nsfwEnabled}
                    onChange={setNsfwEnabled}
                    label="Enable NSFW 0Necoco sliders and BodySlide presets"
                  />
                </div>

                <div className="min-h-[44px] px-3 py-2.5 rounded bg-surface-container border border-outline-variant flex items-center justify-between gap-3">
                  <div>
                    <p className="font-label text-[12px] text-on-surface">
                      Ignore Naming (Unrestricted Slots)
                    </p>
                    <p className="font-body text-[11px] text-on-surface-variant">
                      Equip any clothing or mod accessory in any paper-doll slot
                    </p>
                  </div>
                  <ModalToggle
                    checked={unrestrictedSlots}
                    onChange={setUnrestrictedSlots}
                    label="Ignore naming and unrestrict equipment slots"
                  />
                </div>

                <div className="min-h-[44px] px-3 py-2.5 rounded bg-surface-container border border-outline-variant flex items-center justify-between gap-3">
                  <div>
                    <p className="font-label text-[12px] text-on-surface">Metric Mesh Overlay</p>
                    <p className="font-body text-[11px] text-on-surface-variant">
                      Show 3D facial topology wireframe &amp; landmarks
                    </p>
                  </div>
                  <ModalToggle
                    checked={showMesh}
                    onChange={setShowMesh}
                    label="Toggle metric mesh overlay"
                  />
                </div>

                <div className="min-h-[44px] px-3 py-2.5 rounded bg-surface-container border border-outline-variant flex items-center justify-between gap-3">
                  <div>
                    <p className="font-label text-[12px] text-on-surface">Auto Eye Blink</p>
                    <p className="font-body text-[11px] text-on-surface-variant">
                      Automatically blink character eyes during idle &amp; animation
                    </p>
                  </div>
                  <ModalToggle
                    checked={autoBlink}
                    onChange={setAutoBlink}
                    label="Toggle automatic eye blink"
                  />
                </div>

                <div className="min-h-[44px] px-3 py-2.5 rounded bg-surface-container border border-outline-variant flex items-center justify-between gap-3">
                  <div>
                    <p className="font-label text-[12px] text-on-surface">Cinematic Preview Mode</p>
                    <p className="font-body text-[11px] text-on-surface-variant">
                      Hide HUD chrome for clean viewport inspection (Esc to exit)
                    </p>
                  </div>
                  <ModalToggle
                    checked={previewMode}
                    onChange={setPreviewMode}
                    label="Toggle cinematic preview mode"
                  />
                </div>

                <div className="pt-3 border-t border-outline-variant space-y-1.5 font-mono text-[10px]">
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-variant">PIPELINE</span>
                    <span className="text-primary">PRESET PACK MODE</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-variant">BODY COMPATIBILITY</span>
                    <span className="text-on-surface">UBE 2.0 · RACEMENU</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-variant">RIGGING &amp; SKELETON</span>
                    <span className="text-on-surface">XPMSSE 4.82+</span>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 5: Keybinds */}
            {activeTab === 'keybinds' && (
              <div className="space-y-1.5">
                <div className="min-h-10 px-3 rounded bg-surface-container border border-outline-variant flex items-center justify-between">
                  <span className="font-label text-[12px] text-on-surface">Cycle Mode Tabs</span>
                  <span className="inline-flex gap-1">
                    <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant text-on-surface-variant">
                      Q
                    </kbd>
                    <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant text-on-surface-variant">
                      E
                    </kbd>
                  </span>
                </div>
                <div className="min-h-10 px-3 rounded bg-surface-container border border-outline-variant flex items-center justify-between">
                  <span className="font-label text-[12px] text-on-surface">Undo / Redo</span>
                  <span className="inline-flex gap-1">
                    <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant text-on-surface-variant">
                      Ctrl+Z
                    </kbd>
                    <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant text-on-surface-variant">
                      Ctrl+Y
                    </kbd>
                  </span>
                </div>
                <div className="min-h-10 px-3 rounded bg-surface-container border border-outline-variant flex items-center justify-between">
                  <span className="font-label text-[12px] text-on-surface">Back / Close Modal</span>
                  <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant text-on-surface-variant">
                    Esc
                  </kbd>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <footer className="h-14 px-4 border-t border-outline-variant bg-surface/60 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high active:scale-[0.98] transition-all"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-on-surface-variant stroke-[1.5]" aria-hidden>
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M3 3v5h5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="font-label text-[12px]">Reset Defaults</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center min-h-[40px] px-3 rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high active:scale-[0.98] transition-all"
            >
              <span className="font-label text-[13px]">Cancel</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center min-h-[40px] px-4 rounded bg-primary text-on-primary hover:opacity-90 active:scale-[0.98] transition-all font-medium"
            >
              <span className="font-label text-[13px]">Apply &amp; Close</span>
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
