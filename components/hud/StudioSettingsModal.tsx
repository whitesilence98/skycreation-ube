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
import { HudSlider } from '@/components/hud/HudSlider';
import { cn } from '@/lib/cn';

export type SettingsTabId = 'graphics' | 'lighting' | 'camera' | 'viewport' | 'keybinds';

interface StudioSettingsModalProps {
  initialWorkspace: Workspace;
  onClose: () => void;
}

const NAV_TABS: ReadonlyArray<{ id: SettingsTabId; label: string }> = [
  { id: 'graphics', label: 'Graphics & Render' },
  { id: 'lighting', label: 'Studio Lighting' },
  { id: 'camera', label: 'Camera & Orbit' },
  { id: 'viewport', label: 'Viewport & UI' },
  { id: 'keybinds', label: 'Keybinds' },
];

const PRESET_OPTIONS: ReadonlyArray<{ id: Exclude<GraphicsPreset, 'custom'>; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
];

const RENDER_SCALE_OPTIONS: ReadonlyArray<{ val: RenderScaleOption; label: string }> = [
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
  const enbPreset = useCharacter((s) => s.enbPreset);
  const setEnbEnabled = useCharacter((s) => s.setEnbEnabled);
  const setEnbPreset = useCharacter((s) => s.setEnbPreset);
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
                      <span className="font-label text-[12px] text-on-surface-variant">ENB Pass</span>
                      <div className="inline-flex items-center gap-2">
                        <div className="inline-flex items-center gap-1">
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
                                  'min-h-7 px-2 rounded-sm font-mono text-[10px] transition-colors',
                                  active
                                    ? 'bg-surface-container border border-primary text-on-surface'
                                    : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface',
                                )}
                              >
                                {o.label}
                              </button>
                            );
                          })}
                        </div>
                        <ModalToggle
                          checked={enbEnabled}
                          onChange={setEnbEnabled}
                          label="Toggle ENB Pass"
                        />
                      </div>
                    </div>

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

            {/* Tab 3: Camera & Orbit */}
            {activeTab === 'camera' && <CameraPanel onClose={onClose} />}

            {/* Tab 4: Viewport & UI */}
            {activeTab === 'viewport' && (
              <div className="space-y-3">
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
