'use client';

import { useEffect, useRef, useState } from 'react';
import { TopBar, type PresetTab, type BodyTab, type ExportTab } from '@/components/hud/TopBar';
import { LeftPanel } from '@/components/hud/LeftPanel';
import { Footer } from '@/components/hud/Footer';
import { CategoryRail } from '@/components/hud/shell/CategoryRail';
import { SubList } from '@/components/hud/shell/SubList';
import { RegionStrip, ControlsDisclosure } from '@/components/hud/shell/RegionStrip';
import { ControlColumn } from '@/components/hud/shell/ControlColumn';
import { WuxiaSubCategoryRail } from '@/components/hud/common/WuxiaSubCategoryRail';
import { ToolStrip } from '@/components/hud/shell/ToolStrip';
import { HdrPanel } from '@/components/hud/HdrPanel';
import { CameraPanel } from '@/components/hud/CameraPanel';
import { GraphicsPanel } from '@/components/hud/GraphicsPanel';
import { PosePanel } from '@/components/hud/PosePanel';
import { SettingsPanel } from '@/components/hud/SettingsPanel';
import { BodyProperties } from '@/components/hud/BodyProperties';
import { BodyPanel, type PhysiqueSectionId } from '@/components/hud/BodyPanel';
import { AssetPanel } from '@/components/hud/AssetPanel';
import { WardrobeDrawer } from '@/components/hud/WardrobeDrawer';
import { ImportCustomizationDrawer } from '@/components/hud/common/ImportCustomizationDrawer';
import { SmartCustomization } from '@/components/hud/smart/SmartCustomization';
import { FaceMenuScreen } from '@/components/hud/facemenu/FaceMenuScreen';
import { PresetStepPanel } from '@/components/hud/steps/PresetStepPanel';
import { PoseExportStepPanel } from '@/components/hud/steps/PoseExportStepPanel';
import { StudioSettingsModal } from '@/components/hud/StudioSettingsModal';
import { StudioRigInspector } from '@/components/hud/StudioRigInspector';
import { GizmoTooltip } from '@/components/hud/GizmoTooltip';
import { editorCategory, CATEGORY_LABELS, type EditorCategory, type FaceSectionId } from '@/lib/faceControls';
import { useCharacter, type StudioPage } from '@/lib/store';
import { useStudioRigStore } from '@/lib/studioRigStore';
import { endPhysiqueCompare, endPhysiqueEdit, redoPhysique, undoPhysique } from '@/lib/bodyslide/physiqueHistory';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { exitWardrobe, navigateCategory } from '@/lib/editorNav';

export function Hud({ manifest }: { manifest: Mo2Manifest | null }) {
  const primary = useCharacter(s => s.primaryTab);
  const workspace = useCharacter(s => s.workspace);
  const preview = useCharacter(s => s.previewMode);
  const studioPropsMode = useStudioRigStore(s => s.editMode);
  const compare = useCharacter(s => s.faceCompareStart !== null);
  const toast = useCharacter(s => s.toast);
  const category = editorCategory(primary);
  /* Smart Customization replaces the hair/makeup editor body rather than
     nesting inside it: it is a full studio screen, and two column layouts over
     one canvas would fight for the same space. */
  const studioPage = useCharacter(s => s.studioPage);
  const studioStep = useCharacter(s => s.studioStep);
  const appearanceRootOpen = useCharacter(s => s.appearanceRootOpen);
  const setAppearanceRootOpen = useCharacter(s => s.setAppearanceRootOpen);
  const setStudioPage = useCharacter(s => s.setStudioPage);
  const makeupSection = useCharacter(s => s.makeupSection);
  const heightCm = useCharacter(s => s.anatomy['body.heightCm'] ?? 170);
  const smart = (category === 'hair' || category === 'styling') && studioPage === 'smart';
  const isFaceMenuSubPage =
    studioPage === 'expressions' ||
    studioPage === 'ube_morphs' ||
    studioPage === 'sculpt' ||
    studioPage === 'head_base' ||
    studioPage === 'body_paint';
  const [section, setSection] = useState<FaceSectionId>(() => useCharacter.getState().activeRegion);
  const [presetTab, setPresetTab] = useState<PresetTab>('face');
  const [bodyTab, setBodyTab] = useState<BodyTab>('quick');
  const [exportTab, setExportTab] = useState<ExportTab>('pose');

  const handleBodyTabChange = (tab: BodyTab) => {
    setBodyTab(tab);
    if (tab === 'quick') {
      state().setPhysiqueSection(null);
    } else {
      state().setPhysiqueSection(tab as PhysiqueSectionId);
    }
  };
  const [editorOpen, setEditorOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [importDrawerOpen, setImportDrawerOpen] = useState(false);
  const tools = useRef<HTMLDivElement>(null);
  const toolTrigger = useRef<HTMLElement | null>(null);
  const previousTool = useRef(false);
  const state = useCharacter.getState;
  const toolOpen = !preview && !['edit', 'sculpt'].includes(workspace) && !(category === 'outfit' && workspace === 'wardrobe');
  const editorHidden = category === 'outfit' ? (toolOpen && isMobile) : (!editorOpen || (toolOpen && isMobile));

  useEffect(() => {
    const mql = window.matchMedia(category === 'outfit' ? '(max-width: 900px)' : '(max-width: 760px)');
    setIsMobile(mql.matches);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, [category]);

  const selectCategory = (id: EditorCategory) => {
    navigateCategory(id);
    setEditorOpen(true);
  };
  const stepTopBarMode = (dir: -1 | 1) => {
    const step = state().studioStep;
    if (step === 'preset') {
      setPresetTab((prev) => (prev === 'face' ? 'body' : 'face'));
      return;
    }
    if (step === 'body') {
      const tabs: BodyTab[] = [
        'quick', 'boobs_breasts', 'nipples', 'upper_torso', 'lower_torso',
        'hips_glutes', 'legs_calves', 'back_shoulders', 'necoco_specials',
        'hands_arms', 'feet',
      ];
      const curIdx = Math.max(0, tabs.indexOf(bodyTab));
      handleBodyTabChange(tabs[(curIdx + dir + tabs.length) % tabs.length]);
      return;
    }
    if (step === 'export') {
      const tabs: ExportTab[] = ['pose', 'lighting', 'export'];
      setExportTab((prev) => {
        const curIdx = Math.max(0, tabs.indexOf(prev));
        const nextIdx = (curIdx + dir + tabs.length) % tabs.length;
        return tabs[nextIdx];
      });
      return;
    }
    if (step === 'customize') {
      const modes: StudioPage[] = ['default', 'expressions', 'ube_morphs', 'sculpt', 'body_paint'];
      const curIdx = Math.max(0, modes.indexOf(state().studioPage));
      const nextMode = modes[(curIdx + dir + modes.length) % modes.length];
      if (state().workspace === 'wardrobe') state().setWorkspace('edit');
      state().setStudioPage(nextMode);
      if (state().cameraLockMode === 'locked') {
        if (nextMode === 'expressions' || nextMode === 'sculpt') state().setCameraFraming('face');
        else if (nextMode === 'body_paint') state().setCameraFraming('mid');
        else state().setCameraFraming('auto');
      }
    }
  };

  const returnToAppearanceRoot = () => {
    if (state().workspace === 'wardrobe') state().setWorkspace('edit');
    state().setStudioPage('default');
    state().setAppearanceRootOpen(true);
    if (state().cameraLockMode === 'locked') state().setCameraFraming('auto');
  };

  const closeTool = () => state().setWorkspace('edit');
  useEffect(() => {
    if (toolOpen) {
      /* Focus the drawer container itself (tabIndex -1), never its first
         control: in CameraPanel that is the destructive RESET, so a keyboard
         user pressing Enter on arrival would wipe their framing before
         reading the panel title. */
      if (!previousTool.current) toolTrigger.current = document.activeElement as HTMLElement;
      tools.current?.focus({ preventScroll: true });
    } else if (previousTool.current && toolTrigger.current?.isConnected) toolTrigger.current.focus({ preventScroll: true });
    previousTool.current = toolOpen;
  }, [toolOpen, workspace]);
  useEffect(() => {
    const release = () => {
      state().endFaceCompare();
      state().endFaceEdit();
      endPhysiqueCompare();
      endPhysiqueEdit();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') {
        // Native dialog cancellation owns Escape; never close the drawer beneath it.
        if (document.querySelector('dialog[open], [role="menu"]')) return;
        const menus = document.querySelectorAll<HTMLDetailsElement>('details[open]:has(> summary)');
        const menu = Array.from(menus).reverse().find(e => e.querySelector('[role="group"], [role="menu"]') || e.closest('.creator-wardrobe-sets, .creator-outfit-more'));
        if (menu) {
          menu.open = false; menu.querySelector<HTMLElement>('summary')?.focus();
          event.preventDefault(); event.stopPropagation(); return;
        }
        release();
        if (state().previewMode) {
          state().setPreviewMode(false);
          return;
        }
        if (toolOpen) {
          closeTool();
          return;
        }
        if (state().workspace === 'wardrobe') {
          state().setWorkspace('edit');
          return;
        }
        if (state().studioStep === 'customize') {
          if (state().studioPage === 'default' && !state().appearanceRootOpen) {
            returnToAppearanceRoot();
            return;
          }
          if (state().studioPage !== 'default') {
            returnToAppearanceRoot();
            return;
          }
        }
        closeTool();
      }
      /* `event.target` is the element that has focus, which is `document`
         itself when nothing is focused — and `document` has no `closest`. */
      const target = event.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        const k = event.key.toLowerCase();
        if (k === 'q' || k === 'e') {
          stepTopBarMode(k === 'e' ? 1 : -1);
          return;
        }
      }
      if (category === 'face' && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) state().redoFace(); else state().undoFace();
      } else if (category === 'body' && (event.ctrlKey || event.metaKey)) {
        const k = event.key.toLowerCase();
        if (k === 'z') {
          event.preventDefault();
          if (event.shiftKey) redoPhysique(); else undoPhysique();
        } else if (k === 'y') {
          event.preventDefault();
          redoPhysique();
        }
      }
    };
    window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release); document.addEventListener('keydown', onKey);
    return () => {
      release(); window.removeEventListener('pointerup', release); window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release); document.removeEventListener('keydown', onKey);
    };
  }, [category, toolOpen]);
  useEffect(() => { if (category === 'face') state().applyFaceBaseline(); }, [category]);

  const isWuxiaFloating = category === 'outfit' || category === 'hair' || category === 'styling' || category === 'face' || category === 'body' || category === 'preset';

  const APPEARANCE_CATEGORIES = [
    { id: 'features', label: 'Features', tab: 'FACE SHAPE' as const },
    { id: 'hairstyle', label: 'Hairstyle', tab: 'HAIR' as const },
    { id: 'makeup', label: 'Makeup', tab: 'FACE' as const, sub: 'MAKEUP' as const },
    { id: 'skin', label: 'Skin', tab: 'FACE' as const, sub: 'SKIN' as const },
    { id: 'outfit', label: 'Outfit', tab: 'EQUIPMENT' as const },
  ];

  const SUB_MODES: { id: StudioPage; label: string }[] = [
    { id: 'default', label: 'Appearance' },
    { id: 'expressions', label: 'Expressions' },
    { id: 'ube_morphs', label: 'Morphs' },
    { id: 'sculpt', label: '3D Sculpt' },
    { id: 'body_paint', label: 'Body Paint' },
  ];

  return <div className="creator-shell pointer-events-none absolute inset-0 z-10" data-outfit={category === 'outfit' ? 'true' : undefined} data-hair={category === 'hair' ? 'true' : undefined} data-makeup={category === 'styling' ? 'true' : undefined} data-face={category === 'face' ? 'true' : undefined} data-body={category === 'body' ? 'true' : undefined} data-preset={category === 'preset' ? 'true' : undefined} data-smart={smart ? 'true' : undefined}>
    {!preview && !studioPropsMode && (
      <div className="fixed inset-y-0 left-0 w-[400px] bg-gradient-to-r from-surface/80 via-surface/25 to-transparent pointer-events-none z-0" />
    )}
    {!studioPropsMode && (
      <TopBar
        manifest={manifest}
        presetTab={presetTab}
        onPresetTabChange={setPresetTab}
        bodyTab={bodyTab}
        onBodyTabChange={handleBodyTabChange}
        exportTab={exportTab}
        onExportTabChange={setExportTab}
        onStepMode={stepTopBarMode}
        onAppearanceClick={returnToAppearanceRoot}
      />
    )}
    {!preview && !studioPropsMode && studioStep === 'preset' && <PresetStepPanel manifest={manifest} tab={presetTab} />}
    {!preview && !studioPropsMode && studioStep === 'body' && (
      <aside id="creator-editor" className="creator-editor flex flex-col" aria-label="Body editor">
        <div className="flex-1 overflow-y-auto scrollbar-none p-3">
          <BodyPanel />
        </div>
      </aside>
    )}
    {!preview && !studioPropsMode && studioStep === 'export' && <PoseExportStepPanel manifest={manifest} activeSection={exportTab} />}
    {!preview && !studioPropsMode && studioStep === 'customize' && <>
      {smart ? (
        <SmartCustomization />
      ) : (
        <aside id="creator-editor" className="creator-editor flex flex-col"
          aria-label={`${CATEGORY_LABELS[category]} editor`} hidden={editorHidden} inert={compare}>

          {isFaceMenuSubPage ? (
            <div className="flex-1 overflow-y-auto scrollbar-none p-3">
              <FaceMenuScreen
                page={studioPage}
                category={category}
                manifest={manifest}
              />
            </div>
          ) : appearanceRootOpen ? (
            <div className="flex-1 overflow-y-auto scrollbar-none p-4 flex flex-col justify-between">
              <div>
                <div className="pb-3 flex items-baseline justify-between">
                  <h1 className="font-headline text-[16px] font-medium text-on-surface">Appearance</h1>
                  <span className="font-mono text-[10px] text-on-surface-variant">5 CATEGORIES</span>
                </div>
                <div className="space-y-2">
                  {APPEARANCE_CATEGORIES.map((item) => {
                    const activeCatId =
                      category === 'face' ? 'features'
                      : category === 'body' ? 'physique'
                      : category === 'hair' ? 'hairstyle'
                      : category === 'outfit' ? 'outfit'
                      : category === 'styling' && makeupSection === 'skin_texture' ? 'skin'
                      : category === 'styling' ? 'makeup'
                      : 'features';
                    const isItemActive = item.id === activeCatId;
                    return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id !== 'outfit' && state().workspace === 'wardrobe') {
                          state().setWorkspace('edit');
                        }
                        state().setPrimaryTab(item.tab);
                        if (item.sub) state().setSubTab(item.sub);
                        if (item.id === 'skin') {
                          state().setMakeupSection('skin_texture');
                        } else if (item.id === 'makeup' && state().makeupSection === 'skin_texture') {
                          state().setMakeupSection('pupils');
                        }
                        setAppearanceRootOpen(false);
                        if (state().cameraLockMode === 'locked') {
                          if (item.id === 'features' || item.id === 'makeup') state().setCameraFraming('face');
                          else if (item.id === 'hairstyle') state().setCameraFraming('hair');
                          else if (item.id === 'physique' || item.id === 'outfit' || item.id === 'skin') state().setCameraFraming('body');
                        }
                      }}
                      className="w-full min-h-[44px] px-3 rounded bg-surface-container border border-outline-variant hover:bg-surface-container-high active:scale-[0.98] transition-all flex items-center justify-between text-left"
                    >
                      <span className="inline-flex items-center gap-3">
                        <svg viewBox="0 0 24 24" className={`w-4 h-4 fill-none stroke-[1.5] ${isItemActive ? 'stroke-primary' : 'stroke-on-surface-variant'}`} aria-hidden>
                          {item.id === 'features' && <><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="12" r="3" /></>}
                          {item.id === 'physique' && <><circle cx="12" cy="5" r="2" /><path d="M9 20l3-6 3 6M6 10l6 2 6-2M12 7v5" strokeLinecap="round" strokeLinejoin="round" /></>}
                          {item.id === 'hairstyle' && <><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12" strokeLinecap="round" /></>}
                          {item.id === 'makeup' && <path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3z" strokeLinejoin="round" />}
                          {item.id === 'outfit' && <path d="M20.38 3.46L16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z" strokeLinejoin="round" />}
                          {item.id === 'skin' && <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></>}
                        </svg>
                        <span className="font-label text-[13px] font-medium text-on-surface">{item.label}</span>
                      </span>
                      <span className="text-on-surface-variant text-[14px]">›</span>
                    </button>
                    );
                  })}
                </div>
              </div>
              <div className="pt-3 mt-4 border-t border-outline-variant space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-body text-[12px] text-on-surface-variant">Active Rig</span>
                  <span className="font-mono text-[10px] text-on-surface">BodySlide 0Necoco</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-body text-[12px] text-on-surface-variant">Height</span>
                  <span className="font-mono text-[10px] text-on-surface tabular-nums">{heightCm.toFixed(1)} cm</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="px-3 py-2 flex items-center justify-between border-b border-outline-variant shrink-0">
                <button
                  type="button"
                  onClick={returnToAppearanceRoot}
                  className="inline-flex items-center gap-1 text-on-surface-variant hover:text-on-surface transition-colors"
                >
                  <span className="text-[13px]">‹</span>
                  <span className="font-label text-[12px] text-on-surface-variant">Appearance</span>
                  <span className="text-on-surface-variant">›</span>
                  <span className="font-label text-[13px] font-medium text-on-surface">
                    {category === 'styling' && makeupSection === 'skin_texture' ? 'Skin' : CATEGORY_LABELS[category]}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={returnToAppearanceRoot}
                  aria-label="Back to Appearance (Esc)"
                  className="font-mono text-[10px] text-on-surface-variant hover:text-on-surface px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant transition-colors"
                >
                  Esc
                </button>
              </div>
              <div className="flex-1 overflow-y-auto scrollbar-none p-3">
                <LeftPanel manifest={manifest} category={category} />
              </div>
            </div>
          )}
        </aside>
      )}
      {!smart && !isFaceMenuSubPage && category === 'outfit' && workspace === 'wardrobe' && (
        <aside
          className="pointer-events-auto fixed left-[334px] top-[68px] bottom-[68px] z-20 w-[340px] max-w-[calc(100vw-360px)] overflow-y-auto scrollbar-none rounded-md bg-surface-container-low/80 backdrop-blur-[18px] border border-outline-variant"
          aria-label="Outfit item picker"
        >
          <WardrobeDrawer manifest={manifest} onClose={closeTool} />
        </aside>
      )}
      {!smart && (category === 'hair' || category === 'styling' || category === 'face') && <ImportCustomizationDrawer isOpen={importDrawerOpen} onClose={() => setImportDrawerOpen(false)} />}
      <GizmoTooltip />
    </>}
    {!preview && !smart && <ToolStrip />}
    {!preview && !smart && !studioPropsMode && toolOpen && (workspace === 'settings' || workspace === 'hdr' || workspace === 'graphics' || workspace === 'camera') && (
      <StudioSettingsModal
        initialWorkspace={workspace}
        onClose={closeTool}
      />
    )}
    {!preview && !smart && !studioPropsMode && toolOpen && workspace !== 'settings' && workspace !== 'hdr' && workspace !== 'graphics' && workspace !== 'camera' && (
      <aside
        ref={tools}
        className="fixed top-[68px] right-[60px] z-30 w-[288px] max-h-[calc(100vh-140px)] overflow-y-auto scrollbar-none rounded-md bg-surface-container-low/85 backdrop-blur-[18px] border border-outline-variant p-3 pointer-events-auto"
        aria-label="Studio properties"
        tabIndex={-1}
      >
        {workspace === 'poses' && <PosePanel onClose={closeTool} />}
        {workspace === 'physics' && <BodyProperties manifest={manifest} onClose={closeTool} />}
        {workspace === 'assets' && <AssetPanel manifest={manifest} active onClose={closeTool} />}
      </aside>
    )}
    {!preview && !smart && <StudioRigInspector />}
    {!preview && !studioPropsMode && (studioStep === 'body' || studioStep === 'customize' || studioStep === 'export') && (
      <Footer manifest={manifest} onToggleCustomizationDrawer={() => setImportDrawerOpen(v => !v)} />
    )}
    {toast && <div role="status" aria-live="polite" className="creator-toast">{toast}</div>}
  </div>;
}
