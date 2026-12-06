'use client';

import { useEffect, useState } from 'react';
import { useCharacter, type AnimationId } from '@/lib/store';
import { GLB_ANIMATION_CLIPS, type GlbAnimationCategory } from '@/lib/animations/authoredAnimation';
import { BODY_POSES, loadPoseManifest, type PoseManifestItem } from '@/lib/character/poses';
import { useGlbExport } from '@/components/hud/useGlbExport';
import { presetFileName } from '@/lib/presetIO';
import { downloadPresetJson } from '@/lib/presets/download';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { cn } from '@/lib/cn';

import type { ExportTab } from '@/components/hud/TopBar';

type PoseTab = GlbAnimationCategory | 'Static';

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
  const [poseTab, setPoseTab] = useState<PoseTab>('Idle');
  const [staticPoses, setStaticPoses] = useState<PoseManifestItem[]>([]);

  const animationId = useCharacter((s) => s.animationId);
  const setAnimationId = useCharacter((s) => s.setAnimationId);
  const animationPlaying = useCharacter((s) => s.animationPlaying);
  const setAnimationPlaying = useCharacter((s) => s.setAnimationPlaying);
  const bodyPoseId = useCharacter((s) => s.bodyPoseId);
  const setBodyPoseId = useCharacter((s) => s.setBodyPoseId);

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
      if (!cancelled && m?.poses) {
        setStaticPoses(Object.values(m.poses).slice(0, 24));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredClips = GLB_ANIMATION_CLIPS.filter((c) => c.category === poseTab);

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
          {/* Pose & Animation Category Tabs */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-4 p-1 rounded bg-surface border border-outline-variant gap-1">
              {(['Idle', 'Walk', 'Run', 'Static'] as const).map((t) => {
                const active = poseTab === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPoseTab(t)}
                    className={cn(
                      'min-h-[28px] rounded-sm font-mono text-[10px] transition-colors',
                      active
                        ? 'bg-surface-container-high text-primary border border-outline-variant'
                        : 'text-on-surface-variant hover:text-on-surface',
                    )}
                  >
                    {t}
                  </button>
                );
              })}
            </div>

            {poseTab !== 'Static' ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between pb-1">
                  <span className="font-mono text-[10px] text-on-surface-variant uppercase">
                    {poseTab} Clips
                  </span>
                  <button
                    type="button"
                    onClick={() => setAnimationPlaying(!animationPlaying)}
                    className="px-2 py-0.5 rounded-sm bg-surface-container border border-outline-variant font-mono text-[10px] text-on-surface hover:bg-surface-container-high"
                  >
                    {animationPlaying ? 'PAUSE' : 'PLAY'}
                  </button>
                </div>
                {filteredClips.map((clip) => {
                  const active = animationId === clip.id;
                  return (
                    <button
                      key={clip.id}
                      type="button"
                      onClick={() => setAnimationId(clip.id as AnimationId)}
                      className={cn(
                        'w-full min-h-[40px] px-3 rounded bg-surface-container hover:bg-surface-container-high flex items-center justify-between text-left active:scale-[0.98] transition-all',
                        active ? 'border-2 border-primary' : 'border border-outline-variant',
                      )}
                    >
                      <span className={cn('font-label text-[12px]', active ? 'text-on-surface font-medium' : 'text-on-surface-variant')}>
                        {clip.label}
                      </span>
                      <span className={cn('font-mono text-[10px]', active ? 'text-primary' : 'text-on-surface-variant')}>
                        {active ? 'ACTIVE' : 'CLIP'}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[220px] overflow-y-auto scrollbar-none">
                {BODY_POSES.map((p) => {
                  const active = animationId === 'rest' && bodyPoseId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setAnimationId('rest');
                        setBodyPoseId(p.id);
                      }}
                      className={cn(
                        'w-full min-h-[40px] px-3 rounded bg-surface-container hover:bg-surface-container-high flex items-center justify-between text-left active:scale-[0.98] transition-all',
                        active ? 'border-2 border-primary' : 'border border-outline-variant',
                      )}
                    >
                      <span className={cn('font-label text-[12px]', active ? 'text-on-surface font-medium' : 'text-on-surface-variant')}>
                        {p.label}
                      </span>
                      <span className={cn('font-mono text-[10px]', active ? 'text-primary' : 'text-on-surface-variant')}>
                        {active ? 'ACTIVE' : 'REST'}
                      </span>
                    </button>
                  );
                })}
                {staticPoses.map((p) => {
                  const active = animationId === 'rest' && bodyPoseId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setAnimationId('rest');
                        setBodyPoseId(p.id);
                      }}
                      className={cn(
                        'w-full min-h-[40px] px-3 rounded bg-surface-container hover:bg-surface-container-high flex items-center justify-between text-left active:scale-[0.98] transition-all',
                        active ? 'border-2 border-primary' : 'border border-outline-variant',
                      )}
                    >
                      <span className={cn('font-label text-[12px] truncate pr-2', active ? 'text-on-surface font-medium' : 'text-on-surface-variant')}>
                        {p.name}
                      </span>
                      <span className={cn('font-mono text-[10px] shrink-0', active ? 'text-primary' : 'text-on-surface-variant')}>
                        {active ? 'ACTIVE' : p.pack.toUpperCase()}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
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
