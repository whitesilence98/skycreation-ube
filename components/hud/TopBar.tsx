'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { routeForCategory, routeForStudioPage } from '@/lib/appRouter';
import { useCharacter, type StudioPage } from '@/lib/store';
import { StudioStepper } from '@/components/hud/common/StudioStepper';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { cn } from '@/lib/cn';

export type PresetTab = 'face' | 'body';
export type BodyTab =
  | 'quick'
  | 'boobs_breasts'
  | 'nipples'
  | 'upper_torso'
  | 'lower_torso'
  | 'hips_glutes'
  | 'legs_calves'
  | 'back_shoulders'
  | 'necoco_specials'
  | 'hands_arms'
  | 'feet';
export type ExportTab = 'pose' | 'expressions' | 'export';

interface TopBarProps {
  manifest: Mo2Manifest | null;
  presetTab?: PresetTab;
  onPresetTabChange?: (tab: PresetTab) => void;
  bodyTab?: BodyTab;
  onBodyTabChange?: (tab: BodyTab) => void;
  exportTab?: ExportTab;
  onExportTabChange?: (tab: ExportTab) => void;
  onStepMode?: (dir: -1 | 1) => void;
  onAppearanceClick?: () => void;
}

const PRESET_TABS: { id: PresetTab; label: string }[] = [
  { id: 'face', label: 'Face Presets' },
  { id: 'body', label: 'Body Presets' },
];

const BODY_TABS: { id: BodyTab; label: string }[] = [
  { id: 'quick', label: 'Quick' },
  { id: 'boobs_breasts', label: 'Breasts' },
  { id: 'nipples', label: 'Nipples' },
  { id: 'upper_torso', label: 'Chest' },
  { id: 'lower_torso', label: 'Belly' },
  { id: 'hips_glutes', label: 'Hips' },
  { id: 'legs_calves', label: 'Legs' },
  { id: 'back_shoulders', label: 'Back' },
  { id: 'necoco_specials', label: 'Specials' },
  { id: 'hands_arms', label: 'Hands' },
  { id: 'feet', label: 'Feet' },
];

type CustomizeTopTab =
  | { id: 'hairstyle' | 'makeup' | 'skin' | 'outfit'; label: string; kind: 'appearance' }
  | { id: StudioPage; label: string; kind: 'page' };

const CUSTOMIZE_TABS: CustomizeTopTab[] = [
  { id: 'hairstyle', label: 'Hairstyle', kind: 'appearance' },
  { id: 'makeup', label: 'Makeup', kind: 'appearance' },
  { id: 'skin', label: 'Skin', kind: 'appearance' },
  { id: 'outfit', label: 'Outfit', kind: 'appearance' },
  { id: 'ube_morphs', label: 'Morphs', kind: 'page' },
  { id: 'sculpt', label: '3D Sculpt', kind: 'page' },
  { id: 'features', label: 'Features', kind: 'page' },
  { id: 'body_paint', label: 'Body Paint', kind: 'page' },
];

const EXPORT_TABS: { id: ExportTab; label: string }[] = [
  { id: 'pose', label: 'Pose & Anim' },
  { id: 'expressions', label: 'Expressions' },
  { id: 'export', label: 'Export' },
];

export function TopBar({
  manifest: _manifest,
  presetTab = 'face',
  onPresetTabChange,
  bodyTab = 'quick',
  onBodyTabChange,
  exportTab = 'pose',
  onExportTabChange,
  onStepMode,
  onAppearanceClick,
}: TopBarProps) {
  const router = useRouter();
  const preview = useCharacter((s) => s.previewMode);
  const studioStep = useCharacter((s) => s.studioStep);
  const studioPage = useCharacter((s) => s.studioPage);
  const primaryTab = useCharacter((s) => s.primaryTab);
  const makeupSection = useCharacter((s) => s.makeupSection);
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

const BODY_REGION_RED_TABS = new Set([
  'boobs_breasts',
  'nipples',
  'upper_torso',
  'lower_torso',
  'hips_glutes',
  'legs_calves',
  'back_shoulders',
  'necoco_specials',
  'hands_arms',
  'feet',
]);

const BODY_RACEMENU_GREEN_TABS = new Set(['quick']);

  const nsfwEnabled = useCharacter((s) => s.nsfwEnabled);

  React.useEffect(() => {
    try {
      if (window.localStorage.getItem('skycreation:nsfwEnabled') === 'false') {
        useCharacter.setState({ nsfwEnabled: false });
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  React.useEffect(() => {
    if (!nsfwEnabled && bodyTab === 'necoco_specials') {
      onBodyTabChange?.('quick');
    }
  }, [nsfwEnabled, bodyTab, onBodyTabChange]);

  // ponytail: only the "Specials" (necoco_specials) body tab and the shared BODY PRESETS
  // tab's Necoco cards are NSFW-gated; everything else (UBE-labeled) stays visible.
  const visiblePresetTabs = PRESET_TABS;
  const visibleBodyTabs = nsfwEnabled ? BODY_TABS : BODY_TABS.filter((t) => t.id !== 'necoco_specials');

  const tabs: { id: string; label: string; active: boolean; tone?: 'red' | 'green'; onSelect: () => void }[] =
    studioStep === 'preset'
      ? visiblePresetTabs.map((t) => ({
          id: t.id,
          label: t.label,
          active: presetTab === t.id,
          onSelect: () => onPresetTabChange?.(t.id),
        }))
      : studioStep === 'body'
        ? visibleBodyTabs.map((t) => ({
            id: t.id,
            label: t.label,
            active: bodyTab === t.id,
            tone: BODY_REGION_RED_TABS.has(t.id)
              ? 'red'
              : BODY_RACEMENU_GREEN_TABS.has(t.id)
                ? 'green'
                : undefined,
            onSelect: () => onBodyTabChange?.(t.id),
          }))
      : studioStep === 'export'
        ? EXPORT_TABS.map((t) => ({
            id: t.id,
            label: t.label,
            active: exportTab === t.id,
            onSelect: () => onExportTabChange?.(t.id),
          }))
        : CUSTOMIZE_TABS.map((t) => {
            const activeAppearanceId =
              primaryTab === 'HAIR'
                ? 'hairstyle'
                : primaryTab === 'EQUIPMENT'
                  ? 'outfit'
                  : primaryTab === 'FACE' && makeupSection === 'skin_texture'
                    ? 'skin'
                    : 'makeup';
            const isActive =
              t.kind === 'page'
                ? studioPage === t.id
                : studioPage === 'default' && activeAppearanceId === t.id;
            return {
              id: t.id,
              label: t.label,
              active: isActive,
              onSelect: () => {
                if (t.kind === 'page') {
                  router.replace(routeForStudioPage(t.id, primaryTab), { scroll: false });
                  return;
                }
                const st = useCharacter.getState();
                if (t.id !== 'outfit' && st.workspace === 'wardrobe') {
                  st.setWorkspace('edit');
                }
                if (t.id === 'hairstyle') {
                  router.replace(routeForCategory('hair'), { scroll: false });
                  if (st.cameraLockMode === 'locked') st.setCameraFraming('hair');
                } else if (t.id === 'makeup') {
                  st.setSubTab('MAKEUP');
                  if (st.makeupSection === 'skin_texture') st.setMakeupSection('pupils');
                  router.replace(routeForCategory('styling'), { scroll: false });
                  if (st.cameraLockMode === 'locked') st.setCameraFraming('face');
                } else if (t.id === 'skin') {
                  st.setSubTab('SKIN');
                  st.setMakeupSection('skin_texture');
                  router.replace(routeForCategory('styling'), { scroll: false });
                  if (st.cameraLockMode === 'locked') st.setCameraFraming('body');
                } else if (t.id === 'outfit') {
                  router.replace(routeForCategory('outfit'), { scroll: false });
                  if (st.cameraLockMode === 'locked') st.setCameraFraming('body');
                }
              },
            };
          });

  return (
    <>
      <div className="fixed top-3 left-3 z-30 pointer-events-auto hidden lg:block">
        <StudioStepper />
      </div>
      <header className="fixed top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-auto flex flex-col items-center gap-1.5">
        <div className="lg:hidden">
          <StudioStepper />
        </div>
        <nav
          aria-label="Studio mode switcher"
          className="inline-flex items-center h-[44px] max-w-[calc(100vw-24px)] lg:max-w-[calc(100vw-460px)] overflow-x-auto scrollbar-none px-3 rounded-md bg-surface-container-low/80 backdrop-blur-[18px] border border-outline-variant"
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
                    ? tab.tone === 'red'
                      ? 'text-rose-400 border-b-2 border-rose-400'
                      : tab.tone === 'green'
                        ? 'text-emerald-400 border-b-2 border-emerald-400'
                        : 'text-on-surface border-b-2 border-primary'
                    : tab.tone === 'red'
                      ? 'text-rose-400/75 hover:text-rose-300'
                      : tab.tone === 'green'
                        ? 'text-emerald-400/75 hover:text-emerald-300'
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
    </>
  );
}
