'use client';

import { useEffect, useMemo, useState } from 'react';
import { useCharacter } from '@/lib/store';
import { BODY_POSES, fetchPoseTrack, loadPoseManifest, type PoseManifest, type PoseManifestItem } from '@/lib/character/poses';
import { useGlbExport } from '@/components/hud/useGlbExport';
import { presetFileName } from '@/lib/presetIO';
import { downloadPresetJson } from '@/lib/presets/download';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { cn } from '@/lib/cn';

import type { ExportTab } from '@/components/hud/TopBar';

const CAMERA_FRAMING_OPTIONS = [
  { id: 'full' as const, label: 'Full' },
  { id: 'upper' as const, label: 'Upper' },
  { id: 'face' as const, label: 'Face' },
  { id: 'three_quarter' as const, label: '3/4' },
];

export function PoseExportStepPanel({
  manifest,
  activeSection: _activeSection = 'pose',
}: {
  manifest: Mo2Manifest | null;
  activeSection?: ExportTab;
}) {
  const [poseManifest, setPoseManifest] = useState<PoseManifest | null>(null);
  const [activePack, setActivePack] = useState<'halos' | 'gomapero'>('halos');
  const [poseSearch, setPoseSearch] = useState('');

  const availableAnimations = useCharacter((s) => s.availableAnimations);
  const animationId = useCharacter((s) => s.animationId);
  const setAnimationId = useCharacter((s) => s.setAnimationId);
  const animationPlaying = useCharacter((s) => s.animationPlaying);
  const setAnimationPlaying = useCharacter((s) => s.setAnimationPlaying);
  const bodyPoseId = useCharacter((s) => s.bodyPoseId);
  const setBodyPose = useCharacter((s) => s.setBodyPose);
  const poseIntensity = useCharacter((s) => s.poseIntensity);
  const setPoseIntensity = useCharacter((s) => s.setPoseIntensity);

  const envIntensity = useCharacter((s) => s.envIntensity);
  const setEnvIntensity = useCharacter((s) => s.setEnvIntensity);
  const exposure = useCharacter((s) => s.exposure);
  const setExposure = useCharacter((s) => s.setExposure);
  const cameraFraming = useCharacter((s) => s.cameraFraming);
  const setCameraFraming = useCharacter((s) => s.setCameraFraming);
  const setPreviewMode = useCharacter((s) => s.setPreviewMode);
  const name = useCharacter((s) => s.name);

  const { exporting, exportGlb } = useGlbExport(manifest);

  useEffect(() => {
    let cancelled = false;
    void loadPoseManifest().then((m) => {
      if (!cancelled && m) {
        setPoseManifest(m);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const packPoses = useMemo(() => {
    if (!poseManifest?.poses) return [];
    const inPack = Object.values(poseManifest.poses).filter((p) => p.pack === activePack);
    const q = poseSearch.trim().toLowerCase();
    if (!q) return inPack;
    return inPack.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.category ?? '').toLowerCase().includes(q),
    );
  }, [poseManifest, activePack, poseSearch]);

  const handleExportJson = () => {
    const preset = useCharacter.getState().snapshotPreset();
    downloadPresetJson(preset, presetFileName(name || 'character'));
  };

  const handleScreenshot = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(name || 'character').toLowerCase().replace(/\s+/g, '_')}.png`;
    a.click();
  };

  return (
    <>
      {/* Left Floating Smoked Glass Rail: Pose & Stage (310px) */}
      <aside
        aria-label="Pose and Studio Lighting Inspector"
        className="fixed top-[68px] bottom-[68px] left-3 z-20 w-[310px] max-w-[calc(100vw-24px)] flex flex-col rounded-md bg-surface-container-low/80 backdrop-blur-[18px] border border-outline-variant overflow-hidden pointer-events-auto"
      >
        <div className="px-4 pt-4 pb-3 border-b border-outline-variant flex items-baseline justify-between">
          <h1 className="font-headline text-[16px] font-medium text-on-surface tracking-[-0.015em]">
            Pose &amp; Stage
          </h1>
          <span className="font-mono text-[10px] text-on-surface-variant">RIG XP32</span>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-none p-4 space-y-4">
          {/* Dynamically discovered XP32 animations (when animations.glb is present) */}
          {availableAnimations.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between pb-1">
                <span className="font-mono text-[10px] text-on-surface-variant uppercase">
                  Animations ({availableAnimations.length})
                </span>
                <button
                  type="button"
                  onClick={() => setAnimationPlaying(!animationPlaying)}
                  className="px-2 py-0.5 rounded-sm bg-surface-container border border-outline-variant font-mono text-[10px] text-on-surface hover:bg-surface-container-high"
                >
                  {animationPlaying ? 'PAUSE' : 'PLAY'}
                </button>
              </div>
              <div className="space-y-1.5 max-h-[160px] overflow-y-auto scrollbar-none">
                {availableAnimations.map((clip) => {
                  const active = animationId === clip.id;
                  return (
                    <button
                      key={clip.id}
                      type="button"
                      onClick={() => setAnimationId(clip.id)}
                      className={cn(
                        'w-full min-h-[36px] px-3 rounded bg-surface-container hover:bg-surface-container-high flex items-center justify-between text-left active:scale-[0.98] transition-all',
                        active ? 'border-2 border-primary' : 'border border-outline-variant',
                      )}
                    >
                      <span className={cn('font-label text-[12px]', active ? 'text-on-surface font-medium' : 'text-on-surface-variant')}>
                        {clip.label}
                      </span>
                      <span className={cn('font-mono text-[10px]', active ? 'text-primary' : 'text-on-surface-variant')}>
                        {active ? 'ACTIVE' : clip.category.toUpperCase()}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Working XP32 Pose Studio (Rest + Halo Poser + GomaPero) */}
          <div className="space-y-2">
            {BODY_POSES.map((p) => {
              const active = animationId === 'rest' && bodyPoseId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setAnimationId('rest');
                    setBodyPose(p.id);
                  }}
                  className={cn(
                    'w-full min-h-[36px] px-3 rounded bg-surface-container hover:bg-surface-container-high flex items-center justify-between text-left active:scale-[0.98] transition-all',
                    active ? 'border-2 border-primary' : 'border border-outline-variant',
                  )}
                >
                  <span className={cn('font-label text-[12px]', active ? 'text-on-surface font-medium' : 'text-on-surface-variant')}>
                    {p.label}
                  </span>
                  <span className={cn('font-mono text-[10px]', active ? 'text-primary' : 'text-on-surface-variant')}>
                    {active ? 'ACTIVE' : 'A-POSE'}
                  </span>
                </button>
              );
            })}

            {/* Pack Tabs: Halo Poser / GomaPero */}
            <div className="grid grid-cols-2 gap-1 rounded bg-surface p-1 border border-outline-variant">
              <button
                type="button"
                onClick={() => setActivePack('halos')}
                className={cn(
                  'min-h-[26px] rounded-sm font-mono text-[10px] transition-colors',
                  activePack === 'halos'
                    ? 'bg-surface-container-high text-primary border border-outline-variant'
                    : 'text-on-surface-variant hover:text-on-surface',
                )}
              >
                HALO POSER ({poseManifest?.packs.find((p) => p.id === 'halos')?.count ?? 36})
              </button>
              <button
                type="button"
                onClick={() => setActivePack('gomapero')}
                className={cn(
                  'min-h-[26px] rounded-sm font-mono text-[10px] transition-colors',
                  activePack === 'gomapero'
                    ? 'bg-surface-container-high text-primary border border-outline-variant'
                    : 'text-on-surface-variant hover:text-on-surface',
                )}
              >
                GOMAPERO ({poseManifest?.packs.find((p) => p.id === 'gomapero')?.count ?? 36})
              </button>
            </div>

            {/* Search */}
            <div className="relative">
              <input
                type="text"
                placeholder="Search pose names..."
                value={poseSearch}
                onChange={(e) => setPoseSearch(e.target.value)}
                className="w-full min-h-[28px] rounded border border-outline-variant bg-surface px-2.5 pr-6 font-mono text-[10px] text-on-surface placeholder:text-on-surface-variant/60 outline-none focus:border-primary"
              />
              {poseSearch && (
                <button
                  type="button"
                  onClick={() => setPoseSearch('')}
                  aria-label="Clear pose search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 font-mono text-[10px] text-on-surface-variant hover:text-on-surface"
                >
                  ✕
                </button>
              )}
            </div>

            {/* 2-Column Working Pose Grid */}
            <div className="grid grid-cols-2 gap-1.5 max-h-[200px] overflow-y-auto scrollbar-none">
              {packPoses.map((p: PoseManifestItem) => {
                const active = animationId === 'rest' && bodyPoseId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (p.file) void fetchPoseTrack(p.id, p.file);
                      setAnimationId('rest');
                      setBodyPose(p.id);
                    }}
                    className={cn(
                      'flex flex-col items-start rounded p-2 text-left active:scale-[0.98] transition-all bg-surface-container hover:bg-surface-container-high',
                      active ? 'border-2 border-primary' : 'border border-outline-variant',
                    )}
                  >
                    <span className={cn('w-full truncate font-label text-[11px]', active ? 'text-on-surface font-medium' : 'text-on-surface-variant')}>
                      {p.name}
                    </span>
                    <span className={cn('w-full truncate font-mono text-[10px]', active ? 'text-primary' : 'text-on-surface-variant/70')}>
                      {p.category ?? 'POSE'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Pose Intensity Slider */}
            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="text-on-surface-variant">Pose Intensity</span>
                <span className="text-on-surface">{Math.round(poseIntensity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={poseIntensity}
                onChange={(e) => setPoseIntensity(parseFloat(e.target.value))}
                aria-label="Pose Intensity"
                className="studio-range w-full cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #D8BE8C 0%, #D8BE8C ${(poseIntensity / 1.5) * 100}%, #262A34 ${(poseIntensity / 1.5) * 100}%, #262A34 100%)`,
                }}
              />
            </div>
          </div>

          <div className="border-t border-outline-variant" />

          {/* Studio Lighting */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-label text-[13px] font-medium text-on-surface">Studio Lighting</span>
              <span className="font-mono text-[10px] text-primary">STUDIO KEY</span>
            </div>

            <label className="block w-full space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-body text-[12px] text-on-surface-variant">Key Light Intensity</span>
                <span className="font-mono text-[11px] text-on-surface tabular-nums">
                  {Math.round(envIntensity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={envIntensity}
                onChange={(e) => setEnvIntensity(Number(e.target.value))}
                className="studio-range w-full cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #D6B884 0%, #D6B884 ${(envIntensity / 2) * 100}%, rgba(255,255,255,0.12) ${(envIntensity / 2) * 100}%, rgba(255,255,255,0.12) 100%)`,
                }}
              />
            </label>

            <label className="block w-full space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-body text-[12px] text-on-surface-variant">Exposure</span>
                <span className="font-mono text-[11px] text-on-surface tabular-nums">
                  {exposure.toFixed(2)} EV
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={exposure}
                onChange={(e) => setExposure(Number(e.target.value))}
                className="studio-range w-full cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #D6B884 0%, #D6B884 ${((exposure - 0.5) / 1.5) * 100}%, rgba(255,255,255,0.12) ${((exposure - 0.5) / 1.5) * 100}%, rgba(255,255,255,0.12) 100%)`,
                }}
              />
            </label>
          </div>

          <div className="border-t border-outline-variant" />

          {/* Camera Framing */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-label text-[13px] font-medium text-on-surface">Camera Framing</span>
              <button
                type="button"
                onClick={() => setPreviewMode(true)}
                className="font-mono text-[10px] text-on-surface-variant hover:text-primary"
              >
                Hide UI
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {CAMERA_FRAMING_OPTIONS.map((opt) => {
                const active = cameraFraming === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCameraFraming(opt.id)}
                    className={cn(
                      'min-h-[32px] rounded font-mono text-[10px] transition-colors',
                      active
                        ? 'bg-surface-container border-2 border-primary text-on-surface'
                        : 'bg-surface-container border border-outline-variant hover:bg-surface-container-high text-on-surface-variant',
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Bottom-Right Export Card (offset clear of 36px right pill & bottom dock) */}
      <aside
        aria-label="Export Character Package"
        className="fixed bottom-[76px] right-[60px] z-20 w-[310px] p-4 rounded-md bg-surface-container-low/80 backdrop-blur-[18px] border border-outline-variant space-y-3 pointer-events-auto"
      >
        <header className="flex items-center justify-between border-b border-outline-variant pb-2">
          <h2 className="font-title text-[14px] font-medium text-on-surface">Export Character</h2>
          <span className="font-mono text-[10px] text-on-surface-variant">GLTF 2.0</span>
        </header>

        <div className="space-y-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="w-full min-h-[40px] px-3 rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high active:scale-[0.98] transition-all flex items-center justify-between"
          >
            <span className="font-label text-[12px] font-medium">Unity JSON Preset</span>
            <span className="font-mono text-[10px] text-on-surface-variant">.JSON</span>
          </button>

          <button
            type="button"
            onClick={handleScreenshot}
            className="w-full min-h-[40px] px-3 rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high active:scale-[0.98] transition-all flex items-center justify-between"
          >
            <span className="font-label text-[12px] font-medium">Screenshot (PNG)</span>
            <span className="font-mono text-[10px] text-on-surface-variant">.PNG</span>
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={() => void exportGlb()}
            className="w-full min-h-[40px] px-3 rounded bg-surface-container text-on-surface border border-primary hover:bg-surface-container-high active:scale-[0.98] transition-all flex items-center justify-between disabled:opacity-50"
          >
            <span className="font-label text-[13px] font-medium">
              {exporting ? 'Exporting GLB...' : 'Full GLB Export'}
            </span>
            <span className="font-mono text-[10px] text-primary">.GLB</span>
          </button>
        </div>
      </aside>
    </>
  );
}
