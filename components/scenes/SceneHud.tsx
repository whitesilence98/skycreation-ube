'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { GraphicsPanel } from '@/components/hud/GraphicsPanel';
import { HdrPanel } from '@/components/hud/HdrPanel';
import { PosePanel } from '@/components/hud/PosePanel';
import { SettingsPanel } from '@/components/hud/SettingsPanel';
import { WuxiaExportDropdown } from '@/components/hud/common/WuxiaExportDropdown';
import { cn } from '@/lib/cn';
import { navigateCategory } from '@/lib/editorNav';
import { useRenderStats } from '@/lib/perf';
import { SCENE_LIST } from '@/lib/scenes/registry';
import { CAMERA_PRESETS, type SceneCameraHudState } from '@/lib/scenes/camera';
import type { SceneDefinition, SceneHotspot } from '@/lib/scenes/types';
import { useCharacter } from '@/lib/store';

type SceneTool = 'poses' | 'hdr' | 'graphics' | 'settings' | 'scenes';

interface SceneHudProps {
  scene: SceneDefinition;
  nearbyHotspot: SceneHotspot | null;
  inspectHotspot: SceneHotspot | null;
  sceneSwitcherOpen: boolean;
  cameraState?: SceneCameraHudState;
  onCycleCameraPreset?: () => void;
  onInteract: (hotspot: SceneHotspot) => void;
  onCloseInspect: () => void;
  onSetSceneSwitcherOpen: (open: boolean) => void;
  onSelectScene: (id: string) => void;
  onPauseChange?: (paused: boolean) => void;
}

function KeyCap({ keys, label }: { keys: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-[#d8d1c5]">
      <span className="rounded-[2px] border border-white/20 bg-[#2b2d36]/80 px-1.5 py-0.5 text-[10px] font-semibold text-[#fff8ea]">
        {keys}
      </span>
      <span className="text-[#bdb5a6]">{label}</span>
    </span>
  );
}

export function SceneHud({
  scene,
  nearbyHotspot,
  inspectHotspot,
  sceneSwitcherOpen,
  cameraState,
  onCycleCameraPreset,
  onInteract,
  onCloseInspect,
  onSetSceneSwitcherOpen,
  onSelectScene,
  onPauseChange,
}: SceneHudProps) {
  const router = useRouter();
  const [openTool, setOpenTool] = useState<SceneTool | null>(null);
  const [hudHidden, setHudHidden] = useState(false);
  const toast = useCharacter((s) => s.toast);
  const enbEnabled = useCharacter((s) => s.enbEnabled);
  const hiddenStageGroups = useCharacter((s) => s.hiddenStageGroups);
  const toggleStageGroup = useCharacter((s) => s.toggleStageGroup);
  const ceilingsHidden = Boolean(scene.toggleGroup && hiddenStageGroups.includes(scene.toggleGroup));
  const fps = useRenderStats((s) => s.fps);

  const modalOpen = Boolean(inspectHotspot) || sceneSwitcherOpen || openTool !== null;

  useEffect(() => {
    onPauseChange?.(Boolean(inspectHotspot) || sceneSwitcherOpen);
  }, [inspectHotspot, sceneSwitcherOpen, onPauseChange]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      const target = e.target;
      if (target instanceof Element && target.closest('input, textarea, select')) return;

      if (e.key === 'Escape') {
        if (inspectHotspot) {
          e.preventDefault();
          onCloseInspect();
          return;
        }
        if (sceneSwitcherOpen) {
          e.preventDefault();
          onSetSceneSwitcherOpen(false);
          return;
        }
        if (openTool) {
          e.preventDefault();
          setOpenTool(null);
          return;
        }
        if (hudHidden) {
          e.preventDefault();
          setHudHidden(false);
        }
      } else if (e.key.toLowerCase() === 'h' && !modalOpen) {
        e.preventDefault();
        setHudHidden((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectHotspot, sceneSwitcherOpen, openTool, hudHidden, modalOpen, onCloseInspect, onSetSceneSwitcherOpen]);

  const toggleTool = (tool: SceneTool) => {
    setOpenTool((prev) => (prev === tool ? null : tool));
  };

  const handleBackToCreator = () => {
    useCharacter.getState().setAppMode('studio');
    router.push('/');
  };

  if (hudHidden) {
    return (
      <div className="pointer-events-none absolute inset-0 z-10">
        <button
          type="button"
          onClick={() => setHudHidden(false)}
          className="pointer-events-auto absolute top-4 right-4 min-h-[28px] rounded-[2px] border border-[#f7e6c4]/40 bg-[#14151b]/80 px-2.5 py-1 font-mono text-[10px] tracking-wider text-[#fff8ea] uppercase backdrop-blur-md hover:border-[#fff8ea]"
        >
          [H] Show HUD
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden select-none">
      {/* Top Bar */}
      <header
        aria-label="Game Scene Navigation"
        className="pointer-events-auto absolute inset-x-0 top-0 z-20 flex h-[54px] items-center justify-between gap-2 bg-gradient-to-b from-[#0d0e13]/90 via-[#0d0e13]/55 to-transparent px-3 sm:px-6"
      >
        {/* Left: Back to Creator + Scene Title + Scene Switcher */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleBackToCreator}
            className="flex min-h-[28px] items-center gap-1.5 rounded-[2px] border border-[#f7e6c4]/45 bg-[#1b1c23]/85 px-2.5 font-mono text-[10px] tracking-widest text-[#fffdf6] uppercase transition-colors hover:border-[#fff8ea] hover:bg-[#f7e6c4]/20"
          >
            <span aria-hidden>←</span>
            <span>Edit Character</span>
          </button>

          <div className="hidden sm:flex items-center gap-2 rounded-[2px] border border-white/10 bg-[#14151b]/80 px-3 py-1 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#f7e6c4]" aria-hidden />
            <span className="font-display text-[12px] tracking-[0.14em] text-[#fff8ea] uppercase">
              {scene.title}
            </span>
            <span className="font-mono text-[10px] text-[#bdb5a6]">{scene.subtitle}</span>
          </div>

          <button
            type="button"
            onClick={() => onSetSceneSwitcherOpen(!sceneSwitcherOpen)}
            aria-pressed={sceneSwitcherOpen}
            className={cn(
              'flex min-h-[28px] items-center gap-1.5 rounded-[2px] border px-2.5 font-mono text-[10px] tracking-wider uppercase transition-colors',
              sceneSwitcherOpen
                ? 'border-[#fff8ea] bg-[#f7e6c4]/25 text-[#fffdf6]'
                : 'border-white/15 bg-[#1b1c23]/85 text-[#eee7da] hover:border-[#f7e6c4]/60',
            )}
          >
            <span aria-hidden>◈</span>
            <span>Scenes ({SCENE_LIST.length})</span>
          </button>

          {cameraState && (
            <button
              type="button"
              onClick={onCycleCameraPreset}
              title="Cycle Camera Distance (Shortcut: V)"
              className={cn(
                'hidden sm:flex min-h-[28px] items-center gap-1.5 rounded-[2px] border px-2.5 font-mono text-[10px] tracking-wider uppercase transition-colors',
                cameraState.focused
                  ? 'border-[#fff8ea] bg-[#f7e6c4]/25 text-[#fffdf6]'
                  : 'border-white/15 bg-[#1b1c23]/85 text-[#eee7da] hover:border-[#f7e6c4]/60',
              )}
            >
              <span>Cam: {cameraState.focused ? 'OTS Focus' : CAMERA_PRESETS[cameraState.preset].label}</span>
              {cameraState.pointerLocked && (
                <span className="text-[#f7e6c4]">· Locked</span>
              )}
            </button>
          )}

          {scene.toggleGroup && (
            <button
              type="button"
              onClick={() => toggleStageGroup(scene.toggleGroup!)}
              aria-pressed={ceilingsHidden}
              title="Toggle Ceilings (Shortcut: T)"
              className={cn(
                'hidden sm:flex min-h-[28px] items-center gap-1.5 rounded-[2px] border px-2.5 font-mono text-[10px] tracking-wider uppercase transition-colors',
                ceilingsHidden
                  ? 'border-[#fff8ea] bg-[#f7e6c4]/25 text-[#fffdf6]'
                  : 'border-white/15 bg-[#1b1c23]/85 text-[#eee7da] hover:border-[#f7e6c4]/60',
              )}
            >
              <span aria-hidden>{'\u25a4'}</span>
              <span>Ceiling: {ceilingsHidden ? 'Off' : 'On'}</span>
            </button>
          )}
        </div>

        {/* Right: FPS + Poses / HDR / ENB / Settings / Export / Hide HUD */}
        <div className="flex items-center gap-1.5">
          <span className="hidden md:inline-flex min-h-[28px] items-center rounded-[2px] border border-white/12 bg-[#1b1c23]/80 px-2 font-mono text-[10px] text-[#d8d1c5] tabular-nums">
            {fps > 0 ? `${fps} FPS` : '-- FPS'}
          </span>

          <button
            type="button"
            onClick={() => toggleTool('poses')}
            aria-pressed={openTool === 'poses'}
            className={cn(
              'min-h-[28px] rounded-[2px] border px-2 font-mono text-[10px] tracking-wider uppercase transition-colors',
              openTool === 'poses'
                ? 'border-[#fff8ea] bg-[#f7e6c4]/25 text-[#fffdf6]'
                : 'border-white/15 bg-[#1b1c23]/85 text-[#eee7da] hover:border-[#f7e6c4]/60',
            )}
          >
            Poses
          </button>

          <button
            type="button"
            onClick={() => toggleTool('hdr')}
            aria-pressed={openTool === 'hdr'}
            className={cn(
              'min-h-[28px] rounded-[2px] border px-2 font-mono text-[10px] tracking-wider uppercase transition-colors',
              openTool === 'hdr'
                ? 'border-[#fff8ea] bg-[#f7e6c4]/25 text-[#fffdf6]'
                : 'border-white/15 bg-[#1b1c23]/85 text-[#eee7da] hover:border-[#f7e6c4]/60',
            )}
          >
            HDR
          </button>

          <button
            type="button"
            onClick={() => toggleTool('graphics')}
            aria-pressed={openTool === 'graphics'}
            className={cn(
              'min-h-[28px] rounded-[2px] border px-2 font-mono text-[10px] tracking-wider uppercase transition-colors',
              openTool === 'graphics'
                ? 'border-[#fff8ea] bg-[#f7e6c4]/25 text-[#fffdf6]'
                : enbEnabled
                  ? 'border-[#f7e6c4]/55 bg-[#f7e6c4]/12 text-[#fffdf6]'
                  : 'border-white/15 bg-[#1b1c23]/85 text-[#eee7da] hover:border-[#f7e6c4]/60',
            )}
          >
            ENB
          </button>

          <button
            type="button"
            onClick={() => toggleTool('settings')}
            aria-pressed={openTool === 'settings'}
            className={cn(
              'min-h-[28px] rounded-[2px] border px-2 font-mono text-[10px] tracking-wider uppercase transition-colors',
              openTool === 'settings'
                ? 'border-[#fff8ea] bg-[#f7e6c4]/25 text-[#fffdf6]'
                : 'border-white/15 bg-[#1b1c23]/85 text-[#eee7da] hover:border-[#f7e6c4]/60',
            )}
          >
            Settings
          </button>

          <WuxiaExportDropdown />

          <button
            type="button"
            onClick={() => setHudHidden(true)}
            title="Hide HUD (Shortcut: H)"
            className="hidden sm:inline-flex min-h-[28px] items-center rounded-[2px] border border-white/15 bg-[#1b1c23]/85 px-2 font-mono text-[10px] tracking-wider text-[#d8d1c5] uppercase hover:border-[#f7e6c4]/60 hover:text-white"
          >
            [H] Hide
          </button>
        </div>
      </header>

      {/* Right Tool Drawer */}
      {openTool && openTool !== 'scenes' && (
        <aside
          aria-label="Scene tools"
          className="pointer-events-auto absolute top-[64px] right-3 sm:right-6 z-30 w-[312px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-110px)] overflow-y-auto scrollbar-none"
        >
          {openTool === 'poses' && <PosePanel onClose={() => setOpenTool(null)} />}
          {openTool === 'hdr' && <HdrPanel onClose={() => setOpenTool(null)} />}
          {openTool === 'graphics' && <GraphicsPanel onClose={() => setOpenTool(null)} />}
          {openTool === 'settings' && <SettingsPanel onClose={() => setOpenTool(null)} />}
        </aside>
      )}

      {/* Nearby Hotspot Prompt */}
      {nearbyHotspot && !inspectHotspot && !sceneSwitcherOpen && (
        <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => onInteract(nearbyHotspot)}
            className="pointer-events-auto flex min-h-[38px] items-center gap-2.5 rounded-[2px] border border-[#fff8ea] bg-[#16171d]/92 px-4 py-1.5 font-mono text-[11px] tracking-wider text-[#fffdf6] uppercase shadow-[0_0_20px_rgba(247,230,196,0.28)] backdrop-blur-md transition-colors hover:bg-[#f7e6c4]/25"
          >
            <span className="rounded-[2px] border border-[#f7e6c4] bg-[#f7e6c4]/25 px-1.5 py-0.5 text-[10px] font-bold text-[#fff8ea]">
              E
            </span>
            <span>{nearbyHotspot.label}</span>
          </button>
          {nearbyHotspot.hint && (
            <span className="rounded-[2px] bg-black/65 px-2.5 py-0.5 text-[10px] text-[#d8d1c5]">
              {nearbyHotspot.hint}
            </span>
          )}
        </div>
      )}

      {/* Inspect Hotspot Overlay */}
      {inspectHotspot && inspectHotspot.action.kind === 'inspect' && (
        <div className="pointer-events-auto absolute bottom-16 left-1/2 -translate-x-1/2 z-30 w-[420px] max-w-[calc(100vw-24px)] rounded-[2px] border border-[#f7e6c4]/45 bg-[#121318]/92 p-4 backdrop-blur-md shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-mono text-[10px] tracking-[0.16em] text-[#f7e6c4] uppercase">
                Inspecting
              </div>
              <h2 className="mt-0.5 font-display text-base tracking-wide text-[#fffdf6]">
                {inspectHotspot.action.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onCloseInspect}
              className="min-h-[28px] rounded-[2px] border border-white/15 px-2 font-mono text-[10px] text-[#d8d1c5] uppercase hover:border-[#fff8ea] hover:text-white"
            >
              [Esc] Close
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#d8d1c5]">
            {inspectHotspot.action.description}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigateCategory('outfit');
                useCharacter.getState().setAppMode('studio');
                router.push('/');
              }}
              className="min-h-[30px] rounded-[2px] border border-[#f7e6c4]/50 bg-[#f7e6c4]/15 px-3 font-mono text-[10px] tracking-wider text-[#fff8ea] uppercase hover:bg-[#f7e6c4]/25"
            >
              Change Outfit in Creator
            </button>
          </div>
        </div>
      )}

      {/* Scene Switcher Modal (ready for future scenes) */}
      {sceneSwitcherOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-[480px] rounded-[2px] border border-[#f7e6c4]/40 bg-[#14151b]/95 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <div className="font-mono text-[10px] tracking-[0.16em] text-[#f7e6c4] uppercase">
                  World &amp; Scenes
                </div>
                <h2 className="font-display text-lg tracking-wide text-[#fffdf6]">
                  Select Destination
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSetSceneSwitcherOpen(false)}
                className="min-h-[28px] rounded-[2px] border border-white/15 px-2.5 font-mono text-[10px] text-[#d8d1c5] uppercase hover:border-[#fff8ea]"
              >
                [Esc] Close
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              {SCENE_LIST.map((item) => {
                const isCurrent = item.id === scene.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSetSceneSwitcherOpen(false);
                      if (!isCurrent) onSelectScene(item.id);
                    }}
                    className={cn(
                      'flex items-center justify-between rounded-[2px] border px-3.5 py-3 text-left transition-all',
                      isCurrent
                        ? 'border-[#f7e6c4] bg-[#f7e6c4]/15'
                        : 'border-white/10 bg-[#1c1d24]/80 hover:border-[#f7e6c4]/50 hover:bg-[#24252f]',
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="h-9 w-9 shrink-0 rounded-[2px] border border-white/15"
                        style={{ background: item.thumbnailSwatch }}
                        aria-hidden
                      />
                      <div>
                        <div className="text-sm font-medium text-[#fffdf6]">{item.title}</div>
                        <div className="font-mono text-[10px] text-[#bdb5a6]">{item.subtitle}</div>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] tracking-wider text-[#f7e6c4] uppercase">
                      {isCurrent ? 'Current' : 'Enter →'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
              <span className="font-mono text-[10px] text-[#9e978b]">
                {SCENE_LIST.length > 1 ? `${SCENE_LIST.length} scenes` : 'Add more scenes in lib/scenes/registry.ts'}
              </span>
              <button
                type="button"
                onClick={handleBackToCreator}
                className="min-h-[30px] rounded-[2px] border border-[#f7e6c4]/45 px-3 font-mono text-[10px] tracking-wider text-[#fff8ea] uppercase hover:bg-[#f7e6c4]/15"
              >
                ← Character Creator
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute bottom-14 left-1/2 -translate-x-1/2 z-40 rounded-[2px] border border-[#f7e6c4]/50 bg-[#14151b]/92 px-3.5 py-1.5 font-mono text-[11px] tracking-wider text-[#fffdf6] shadow-lg backdrop-blur-md"
        >
          {toast}
        </div>
      )}

      {/* Bottom Controls Hint Bar */}
      <footer className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex h-[40px] flex-wrap items-center justify-center gap-3 sm:gap-5 bg-gradient-to-t from-[#0d0e13]/90 to-transparent px-4">
        <KeyCap keys="WASD" label="Move" />
        <KeyCap keys="Shift" label="Run" />
        <KeyCap keys="RMB" label="Focus" />
        <KeyCap keys="V" label="Cam" />
        <KeyCap keys="C" label="Shoulder" />
        <KeyCap keys="B" label="Look Back" />
        <KeyCap keys="P" label="Ptr Lock" />
        <KeyCap keys="E" label="Interact" />
        <KeyCap keys="H" label="HUD" />
      </footer>
    </div>
  );
}
