'use client';

import { useState, useEffect, useMemo } from 'react';
import { useCharacter } from '@/lib/store';
import {
  GLB_ANIMATION_CLIPS,
  isFullBodyAnimation,
  type AnimationId,
} from '@/lib/animations/authoredAnimation';
import {
  loadPoseManifest,
  fetchPoseTrack,
  type PoseManifest,
  type PoseManifestItem,
} from '@/lib/character/poses';
import { cn } from '@/lib/cn';
import { StudioCard } from '@/components/hud/common/StudioCard';
import { IconSparkle } from '@/components/hud/Icons';
import { exportCharacterGlb } from '@/lib/exportGlb';

/**
 * Dedicated POSES Workspace Panel:
 * - ANIMATION select (glb clips) with PAUSE / PLAY
 * - Realtime Pose Intensity & Animation Speed Sliders
 * - Quick REST (A-POSE) reset button
 * - External Havok Skyrim pose archive explorer
 */
export interface PosePanelProps {
  onClose?: () => void;
}

export function PosePanel({ onClose }: PosePanelProps = {}) {
  const bodyPoseId = useCharacter((s) => s.bodyPoseId);
  const setBodyPose = useCharacter((s) => s.setBodyPose);
  const poseIntensity = useCharacter((s) => s.poseIntensity);
  const setPoseIntensity = useCharacter((s) => s.setPoseIntensity);
  const animationSpeed = useCharacter((s) => s.animationSpeed);
  const setAnimationSpeed = useCharacter((s) => s.setAnimationSpeed);
  const animationId = useCharacter((s) => s.animationId);
  const setAnimationId = useCharacter((s) => s.setAnimationId);
  const animationPlaying = useCharacter((s) => s.animationPlaying);
  const setAnimationPlaying = useCharacter((s) => s.setAnimationPlaying);
  const autoBlink = useCharacter((s) => s.autoBlink);
  const setAutoBlink = useCharacter((s) => s.setAutoBlink);
  const blinkPreview = useCharacter((s) => s.blinkPreview);
  const setBlinkPreview = useCharacter((s) => s.setBlinkPreview);
  const triggerBlink = useCharacter((s) => s.triggerBlink);
const setCameraFraming = useCharacter((s) => s.setCameraFraming);
  const facialExpressions = useCharacter((s) => s.facialExpressions);
  const setFacialExpression = useCharacter((s) => s.setFacialExpression);
  const setFacialExpressions = useCharacter((s) => s.setFacialExpressions);
  const resetFacialExpressions = useCharacter((s) => s.resetFacialExpressions);
  const autoRigUnskinned = useCharacter((s) => s.autoRigUnskinned);
  const setAutoRigUnskinned = useCharacter((s) => s.setAutoRigUnskinned);
  const [exportStatus, setExportStatus] = useState('');
  const [exportBusy, setExportBusy] = useState(false);
  const exportGlb = async (animated: boolean) => {
    setExportBusy(true);
    setExportStatus('Exporting…');
    try {
      await exportCharacterGlb(undefined, { animated });
      setExportStatus('GLB exported');
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'GLB export failed');
    } finally {
      setExportBusy(false);
    }
  };
  const [manifest, setManifest] = useState<PoseManifest | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showExternalArchive, setShowExternalArchive] = useState(false);
  const [activeExternalPack, setActiveExternalPack] = useState<'halos' | 'gomapero'>('halos');

  useEffect(() => {
    let cancelled = false;
    void loadPoseManifest().then((m) => {
      if (!cancelled && m) {
        setManifest(m);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // External Skyrim Havok poses
  const externalPoses = useMemo(() => {
    if (!manifest) return [];
    const allInPack = Object.values(manifest.poses).filter((p) => p.pack === activeExternalPack);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allInPack;
    return allInPack.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.category ?? '').toLowerCase().includes(q),
    );
  }, [manifest, activeExternalPack, searchQuery]);

  const handleSelectPose = (id: string, file?: string) => {
    if (file) {
      void fetchPoseTrack(id, file);
    }
    setBodyPose(id);
  };

  const isRest = bodyPoseId === 'rest';

  return (
    <StudioCard
      title="POSES & ANIMATION"
      badge="XPMSE"
      onClose={onClose}
      headerTrailing={
        <button
          type="button"
          onClick={() => setBodyPose('rest')}
          title="Reset skeleton to neutral A-pose"
          className={cn(
            'flex min-h-[24px] items-center gap-1 rounded-sm border px-2 text-[10px] font-mono tracking-wider transition-all duration-150',
            isRest
              ? 'border-[#d8be8c]/60 bg-[#f2dcae]/20 text-[#fffdf6]'
              : 'border-[#f2dcae]/20 bg-black/40 text-[#a9a192]/80 hover:border-[#f2dcae]/50 hover:text-[#e4dac5]',
          )}
        >
          REST
        </button>
      }
      footerLeading={<span>+ XPMSE 4.80</span>}
      showSparkle
    >
      <div className="flex flex-col gap-3">

      <div className="flex flex-col gap-2 border-b border-[#f2dcae]/20 pb-3 text-[10px]">
        <label className="flex items-center justify-between gap-2">
          ANIMATION
          <select aria-label="Animation" value={animationId}
            onChange={(e) => {
              const next = e.target.value as AnimationId;
              setAnimationId(next);
              /* The studio camera frames the head: at `face` standoff the hands
                 sit at NDC y ≈ -4, i.e. entirely off-screen, so a full-body
                 pose plays invisibly and reads as "the animation is broken".
                 Frame the body instead — a cameraPoseRequest is clamped by the
                 tab's OrbitControls maxDistance and would not travel far enough. */
              setCameraFraming(isFullBodyAnimation(next) ? 'body' : 'auto');
            }}
            className="border border-[#f2dcae]/40 bg-[#14100b] px-2 py-1 focus-visible:outline focus-visible:outline-[#fff8ea]">
            <option value="rest">Static pose</option>
            <optgroup label="Idle & Pose">
              {GLB_ANIMATION_CLIPS.filter((c) => c.category === 'Idle').map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </optgroup>
            <optgroup label="Walk">
              {GLB_ANIMATION_CLIPS.filter((c) => c.category === 'Walk').map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </optgroup>
            <optgroup label="Run">
              {GLB_ANIMATION_CLIPS.filter((c) => c.category === 'Run').map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </optgroup>
          </select>
        </label>
        <button type="button" aria-label={animationPlaying ? 'Pause animation' : 'Play animation'}
          onClick={() => setAnimationPlaying(!animationPlaying)}
          className="min-h-[24px] rounded-sm border border-[#f2dcae]/40 px-2 text-[10px] tracking-wider hover:bg-[#f2dcae]/10 focus-visible:outline focus-visible:outline-[#fff8ea]">
          {animationPlaying ? 'PAUSE' : 'PLAY'}
        </button>
        <div className="flex items-center justify-between gap-2 min-h-[24px]">
        <label className="flex items-center gap-2 min-h-[24px] cursor-pointer">
            <input type="checkbox" checked={autoBlink} onChange={(e) => setAutoBlink(e.target.checked)} />
            Auto eye blink (eyeBlinkLeft / eyeBlinkRight)
          </label>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={triggerBlink}
              title="Play one natural blink"
              className="min-h-[24px] rounded border border-[#f2dcae]/35 px-2 text-[10px] tracking-wider text-[#d5ccbb] transition-colors hover:border-[#f2dcae]/60 focus-visible:outline focus-visible:outline-[#fff8ea]"
            >
              BLINK
            </button>
            <button
              type="button"
              onClick={() => setBlinkPreview(blinkPreview === null ? 1 : null)}
              aria-pressed={blinkPreview !== null}
              title="Freeze eyes closed to inspect eyelid closure and lashes"
              className={cn(
                'min-h-[24px] rounded border px-2 text-[10px] tracking-wider transition-colors focus-visible:outline focus-visible:outline-[#fff8ea]',
                blinkPreview !== null
                  ? 'border-[#fff8ea] bg-[#fff8ea]/20 text-[#fffdf6]'
                  : 'border-[#f2dcae]/35 text-[#d5ccbb] hover:border-[#f2dcae]/60',
              )}
            >
              {blinkPreview !== null ? 'OPEN EYES' : 'HOLD CLOSED'}
            </button>
          </div>
        </div>
        {blinkPreview !== null && (
          <label className="flex items-center justify-between gap-2 min-h-[24px] text-[10px] text-[#b6ad9c]/85">
            <span>Eye Closure</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={blinkPreview}
              onChange={(e) => setBlinkPreview(parseFloat(e.target.value))}
              aria-label="Eye closure preview"
              className="h-1 flex-1 cursor-pointer accent-[#f2dcae] bg-black/60 rounded"
            />
            <span className="w-8 text-right font-mono text-[#fff8ea]">{Math.round(blinkPreview * 100)}%</span>
          </label>
        )}
        <div className="flex flex-col gap-1.5 rounded border border-[#f2dcae]/18 bg-black/35 p-2 text-[10px]">
          <div className="flex items-center justify-between gap-2">
            <span className="tracking-wider text-[#d5ccbb]">EXPRESSIONS &amp; SPEECH</span>
            <button
              type="button"
              onClick={resetFacialExpressions}
              className="min-h-[24px] rounded border border-[#f2dcae]/30 px-2 text-[10px] tracking-wider text-[#d5ccbb] hover:border-[#f2dcae]/60 focus-visible:outline focus-visible:outline-[#fff8ea]"
            >
              RESET
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['smallSmile', 'Small Smile'],
                ['smile', 'Smile'],
                ['closedSmile', 'Closed Smile'],
                ['moodHappy', 'Happy'],
              ] as const
            ).map(([id, label]) => {
              const active = (facialExpressions[id] ?? 0) > 0;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFacialExpressions(active ? {} : { [id]: 1 })}
                  className={cn(
                    'min-h-[24px] rounded border px-2 text-[10px] tracking-wide transition-colors focus-visible:outline focus-visible:outline-[#fff8ea]',
                    active
                      ? 'border-[#fff8ea] bg-[#fff8ea]/20 text-[#fffdf6]'
                      : 'border-white/10 bg-black/40 text-[#b6ad9c] hover:border-[#f2dcae]/50 hover:text-[#e2d8c6]',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <label className="flex items-center justify-between gap-2 min-h-[24px] text-[10px] text-[#b6ad9c]/85">
            <span>Smile Depth</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={facialExpressions.smile ?? facialExpressions.smallSmile ?? 0}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                const key = facialExpressions.smile !== undefined ? 'smile' : 'smallSmile';
                setFacialExpression(key, v);
              }}
              aria-label="Smile intensity"
              className="h-1 flex-1 cursor-pointer accent-[#f2dcae] bg-black/60 rounded"
            />
            <span className="w-8 text-right font-mono text-[#fff8ea]">
              {Math.round((facialExpressions.smile ?? facialExpressions.smallSmile ?? 0) * 100)}%
            </span>
          </label>
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['jawOpen', 'Jaw Open'],
                ['viseme_aa', 'Aah'],
                ['viseme_O', 'Oh'],
                ['viseme_E', 'Eh'],
                ['viseme_U', 'OohQ'],
                ['viseme_I', 'Eee'],
                ['viseme_PP', 'BMP'],
                ['viseme_FF', 'FV'],
              ] as const
            ).map(([id, label]) => {
              const active = (facialExpressions[id] ?? 0) > 0;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFacialExpressions(active ? {} : { [id]: 0.9 })}
                  className={cn(
                    'min-h-[24px] rounded border px-1.5 text-[10px] tracking-wide transition-colors focus-visible:outline focus-visible:outline-[#fff8ea]',
                    active
                      ? 'border-[#fff8ea] bg-[#fff8ea]/20 text-[#fffdf6]'
                      : 'border-white/10 bg-black/40 text-[#b6ad9c] hover:border-[#f2dcae]/50 hover:text-[#e2d8c6]',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        <label className="flex items-center gap-2 min-h-[24px] cursor-pointer">
          <input type="checkbox" checked={autoRigUnskinned} onChange={(e) => setAutoRigUnskinned(e.target.checked)} />
          Auto-rig unweighted body / clothing
        </label>
        <div className="flex gap-2">
          <button type="button" disabled={exportBusy} onClick={() => void exportGlb(true)}
            className="min-h-[24px] rounded-sm border border-[#f2dcae]/40 px-2 text-[10px] tracking-wider disabled:opacity-40 focus-visible:outline focus-visible:outline-[#fff8ea]">EXPORT ANIMATED GLB</button>
          <button type="button" disabled={exportBusy} onClick={() => void exportGlb(false)}
            className="min-h-[24px] rounded-sm border border-[#f2dcae]/40 px-2 text-[10px] tracking-wider disabled:opacity-40 focus-visible:outline focus-visible:outline-[#fff8ea]">EXPORT STATIC GLB</button>
        </div>
        <span role="status">{exportStatus}</span>
      </div>

      {/* ── External Skyrim Havok Archive Drawer ──────────────────────── */}
      {showExternalArchive && (
        <div className="flex flex-col gap-2 rounded-md border border-[#f2dcae]/15 bg-black/50 p-2.5">
          {/* Pack Selection & Search */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveExternalPack('halos')}
                className={cn(
                  'min-h-[24px] rounded-sm px-2 text-[10px] tracking-wider transition-all',
                  activeExternalPack === 'halos'
                    ? 'border border-[#f2dcae]/60 bg-[#f2dcae]/20 text-[#fffdf6]'
                    : 'border border-white/10 text-[#a9a192]/70 hover:text-[#e2d8c6]',
                )}
              >
                HALO POSER ({manifest?.packs.find((p) => p.id === 'halos')?.count ?? 36})
              </button>
              <button
                type="button"
                onClick={() => setActiveExternalPack('gomapero')}
                className={cn(
                  'min-h-[24px] rounded-sm px-2 text-[10px] tracking-wider transition-all',
                  activeExternalPack === 'gomapero'
                    ? 'border border-[#f2dcae]/60 bg-[#f2dcae]/20 text-[#fffdf6]'
                    : 'border border-white/10 text-[#a9a192]/70 hover:text-[#e2d8c6]',
                )}
              >
                GOMAPERO ({manifest?.packs.find((p) => p.id === 'gomapero')?.count ?? 36})
              </button>
            </div>

            {/* Close Archive View */}
            <button
              type="button"
              onClick={() => setShowExternalArchive(false)}
              className="min-h-[24px] px-1 text-[10px] text-[#a9a192]/70 hover:text-[#e2d8c6]"
            >
              ← BACK
            </button>
          </div>

          {/* Search Box */}
          <div className="relative">
            <input
              type="text"
              placeholder="Search pose names..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded border border-[#f2dcae]/20 bg-black/60 min-h-[24px] px-2.5 text-[10px] text-[#e2d8c6] placeholder-[#b6ad9c]/40 outline-none focus:border-[#d8be8c]/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-[#b6ad9c]/60 hover:text-[#e2d8c6]"
              >
                ✕
              </button>
            )}
          </div>

          {/* 3-Column Havok Grid */}
          <div className="custom-scrollbar max-h-[190px] overflow-y-auto pr-0.5">
            <div className="grid grid-cols-3 gap-1.5">
              {externalPoses.map((pose) => {
                const active = pose.id === bodyPoseId;
                return (
                  <button
                    key={pose.id}
                    type="button"
                    onClick={() => handleSelectPose(pose.id, (pose as PoseManifestItem).file)}
                    className={cn(
                      'flex flex-col items-start rounded border p-1.5 text-left transition-all',
                      active
                        ? 'border-[#f0d59e] bg-[#f0d59e]/15 shadow-[0_0_8px_rgba(240,213,158,0.2)]'
                        : 'border-white/10 bg-black/40 hover:border-white/25 hover:bg-black/60',
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="truncate text-[10px] font-medium text-[#e2d8c6]">
                        {pose.name}
                      </span>
                      {active && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#f0d59e]" />
                      )}
                    </div>
                    <span className="truncate text-[10px] text-[#a9a192]/60">
                      {(pose as PoseManifestItem).category ?? 'POSE'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── Toggle for Extra Skyrim Havok Packs ─────────────────────── */}
      {!showExternalArchive && (
        <button
          type="button"
          onClick={() => setShowExternalArchive(true)}
          className="flex items-center justify-between rounded border border-[#f2dcae]/15 bg-black/30 min-h-[24px] px-2.5 py-1 text-[10px] tracking-wide text-[#b6ad9c]/80 transition-colors hover:border-[#f2dcae]/40 hover:text-[#e2d8c6]"
        >
          <span className="flex items-center gap-1.5">
            <span className="text-[#fff8ea]">◈</span>
            BROWSE SKYRIM HAVOK ARCHIVE (72)
          </span>
          <span className="text-[10px] text-[#f2dcae]">OPEN →</span>
        </button>
      )}

      {/* ── Bottom Sliders: Pose Intensity & Animation Speed ────────── */}
      <div className="flex flex-col gap-2.5 border-t border-[#f2dcae]/15 pt-2.5">
        <div className="grid grid-cols-2 gap-3">
          {/* Pose Intensity Slider */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] tracking-wide text-[#b6ad9c]/85">
              <span>Pose Intensity</span>
              <span className="font-mono text-[#fff8ea] font-semibold">
                {Math.round(poseIntensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1.5"
              step="0.05"
              value={poseIntensity}
              onChange={(e) => setPoseIntensity(parseFloat(e.target.value))}
              aria-label="Pose Intensity"
              className="h-1 w-full cursor-pointer accent-[#f2dcae] bg-black/60 rounded"
            />
          </div>

          {/* Animation Speed Slider */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] tracking-wide text-[#b6ad9c]/85">
              <span>Animation Speed</span>
              <span className="font-mono text-[#fff8ea] font-semibold">
                {animationSpeed.toFixed(1)}×
              </span>
            </div>
            <input
              type="range"
              min="0.2"
              max="2.0"
              step="0.1"
              value={animationSpeed}
              onChange={(e) => setAnimationSpeed(parseFloat(e.target.value))}
              aria-label="Animation Speed"
              className="h-1 w-full cursor-pointer accent-[#f2dcae] bg-black/60 rounded"
            />
          </div>
        </div>
      </div>
      </div>
    </StudioCard>
  );
}
