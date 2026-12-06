'use client';

import React from 'react';
import { useCharacter, type StudioPage } from '@/lib/store';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { cn } from '@/lib/cn';

export type PresetTab = 'face' | 'body';
export type ExportTab = 'pose' | 'lighting' | 'export';

interface TopBarProps {
  manifest: Mo2Manifest | null;
  presetTab?: PresetTab;
  onPresetTabChange?: (tab: PresetTab) => void;
  exportTab?: ExportTab;
  onExportTabChange?: (tab: ExportTab) => void;
  onStepMode?: (dir: -1 | 1) => void;
  onAppearanceClick?: () => void;
}

const PRESET_TABS: { id: PresetTab; label: string }[] = [
  { id: 'face', label: 'Face Presets' },
  { id: 'body', label: 'Body Presets' },
];

const CUSTOMIZE_TABS: { id: StudioPage; label: string }[] = [
  { id: 'default', label: 'Appearance' },
  { id: 'expressions', label: 'Expressions' },
  { id: 'ube_morphs', label: 'Morphs' },
  { id: 'sculpt', label: '3D Sculpt' },
  { id: 'body_paint', label: 'Body Paint' },
];

const EXPORT_TABS: { id: ExportTab; label: string }[] = [
  { id: 'pose', label: 'Pose & Anim' },
  { id: 'lighting', label: 'Lighting & Cam' },
  { id: 'export', label: 'Export' },
];

export function TopBar({
  manifest: _manifest,
  presetTab = 'face',
  onPresetTabChange,
  exportTab = 'pose',
  onExportTabChange,
  onStepMode,
  onAppearanceClick,
}: TopBarProps) {
  const preview = useCharacter((s) => s.previewMode);
  const studioStep = useCharacter((s) => s.studioStep);
  const studioPage = useCharacter((s) => s.studioPage);
  const setStudioPage = useCharacter((s) => s.setStudioPage);
  const setPreviewMode = useCharacter((s) => s.setPreviewMode);

  if (preview) {
    return (
      <header className="fixed top-3 right-3 z-30 pointer-events-auto">
        <button
          type="button"
          onClick={() => setPreviewMode(false)}
          className="inline-flex items-center gap-2 min-h-[36px] px-3 rounded-md bg-surface-container-low/80 backdrop-blur-[18px] border border-outline-variant text-on-surface hover:bg-surface-container-high active:scale-[0.98] transition-transform"
        >
          <span className="font-label text-[12px] font-medium">Exit Preview</span>
          <kbd className="font-mono text-[10px] text-on-surface-variant px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant">
            Esc
          </kbd>
        </button>
      </header>
    );
  }

  const tabs: { id: string; label: string; active: boolean; onSelect: () => void }[] =
    studioStep === 'preset'
      ? PRESET_TABS.map((t) => ({
          id: t.id,
          label: t.label,
          active: presetTab === t.id,
          onSelect: () => onPresetTabChange?.(t.id),
        }))
      : studioStep === 'export'
        ? EXPORT_TABS.map((t) => ({
            id: t.id,
            label: t.label,
            active: exportTab === t.id,
            onSelect: () => onExportTabChange?.(t.id),
          }))
        : CUSTOMIZE_TABS.map((t) => ({
            id: t.id,
            label: t.label,
            active: studioPage === t.id,
            onSelect: () => {
              if (t.id === 'default' && onAppearanceClick) {
                onAppearanceClick();
              } else {
                setStudioPage(t.id);
              }
            },
          }));

  return (
    <header className="fixed top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
      <nav
        aria-label="Studio mode switcher"
        className="inline-flex items-center h-[44px] px-3 rounded-md bg-surface-container-low/80 backdrop-blur-[18px] border border-outline-variant"
      >
        <div role="tablist" aria-label="Studio modes" className="flex items-center gap-3 h-full">
          <button
            type="button"
            onClick={() => onStepMode?.(-1)}
            aria-label="Previous mode (Q)"
            className="font-mono text-[10px] text-on-surface-variant hover:text-on-surface px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant shrink-0 transition-colors"
          >
            Q
          </button>
          {tabs.map((tab, idx) => (
            <React.Fragment key={tab.id}>
              {idx > 0 && <span className="h-4 w-px bg-outline-variant shrink-0" aria-hidden="true" />}
              <button
                role="tab"
                type="button"
                aria-selected={tab.active}
                tabIndex={tab.active ? 0 : -1}
                onClick={tab.onSelect}
                className={cn(
                  'relative h-full inline-flex items-center px-1 shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
                  tab.active
                    ? 'text-on-surface border-b-2 border-primary'
                    : 'text-on-surface-variant hover:text-on-surface',
                )}
              >
                <span className="font-label text-[12px] font-medium whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            </React.Fragment>
          ))}
          <button
            type="button"
            onClick={() => onStepMode?.(1)}
            aria-label="Next mode (E)"
            className="font-mono text-[10px] text-on-surface-variant hover:text-on-surface px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant shrink-0 transition-colors"
          >
            E
          </button>
        </div>
      </nav>
    </header>
  );
}
