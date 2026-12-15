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
import { StudioLeftRail } from '@/components/hud/common/StudioLeftRail';
import { StudioSettingsModal } from '@/components/hud/StudioSettingsModal';
import { StudioRigInspector } from '@/components/hud/StudioRigInspector';
import { GymHub } from '@/components/hud/GymHub';
import { DialogueOverlay } from '@/components/hud/DialogueOverlay';
import { GizmoTooltip } from '@/components/hud/GizmoTooltip';
import { FpsCounter } from '@/components/hud/FpsCounter';
import { editorCategory, CATEGORY_LABELS, type EditorCategory, type FaceSectionId } from '@/lib/faceControls';
import { useCharacter, type StudioPage } from '@/lib/store';
import { useScene, useInteractPrompt } from '@/lib/sceneStore';
import { useStudioRigStore } from '@/lib/studioRigStore';
import { useGymStore } from '@/lib/gymStore';
import { useDialogueStore } from '@/lib/dialogue/dialogueStore';
import { endPhysiqueCompare, endPhysiqueEdit, redoPhysique, undoPhysique } from '@/lib/bodyslide/physiqueHistory';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { exitWardrobe, navigateCategory } from '@/lib/editorNav';

export function Hud({ manifest }: { manifest: Mo2Manifest | null }) {
  const primary = useCharacter(s => s.primaryTab);
  const workspace = useCharacter(s => s.workspace);
  const preview = useCharacter(s => s.previewMode);
  const studioPropsMode = useStudioRigStore(s => s.editMode);
  const walkMode = useGymStore(s => s.walkMode);
  const dialogueActive = useDialogueStore(s => s.active);
  const nearInteract = useInteractPrompt(s => s.near);
  const hideCreatorHud = preview || studioPropsMode || walkMode;

  // Escape only matters while the Customize Hub is open (walk is the default now) —
  // it sends you back to Free Walk, mirroring the E-interact entry point.
  useEffect(() => {
    if (walkMode || dialogueActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        useGymStore.getState().setWalkMode(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [walkMode, dialogueActive]);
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
    { id: 'hairstyle', label: 'Hairstyle', tab: 'HAIR' as const },
    { id: 'makeup', label: 'Makeup', tab: 'FACE' as const, sub: 'MAKEUP' as const },
    { id: 'skin', label: 'Skin', tab: 'FACE' as const, sub: 'SKIN' as const },
    { id: 'outfit', label: 'Outfit', tab: 'EQUIPMENT' as const },
  ];

  const SUB_MODES: { id: StudioPage; label: string }[] = [
    { id: 'default', label: 'Appearance' },
    { id: 'ube_morphs', label: 'Morphs' },
    { id: 'sculpt', label: '3D Sculpt' },
    { id: 'features', label: 'Features' },
    { id: 'body_paint', label: 'Body Paint' },
  ];

  if (walkMode) {
    const settingsOpen =
      toolOpen &&
      (workspace === 'settings' || workspace === 'hdr' || workspace === 'graphics' || workspace === 'camera');
    return (
      <div className="pointer-events-none absolute inset-0 z-10">
        <FpsCounter />
        <button
          type="button"
          onClick={() => useCharacter.getState().setWorkspace(settingsOpen ? null : 'settings')}
          aria-label="Open settings"
          title="Settings"
          className="pointer-events-auto fixed top-3 right-14 z-[60] h-8 px-2.5 rounded-sm bg-[#16171d]/80 hover:bg-[#22232c]/95 backdrop-blur-md border border-white/10 hover:border-[#dfba73]/50 text-[11px] tracking-wide text-white/90 flex items-center gap-1.5 shadow-lg transition-all cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current stroke-[1.8]" aria-hidden>
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
          </svg>
          <span>Settings</span>
        </button>
        {settingsOpen && (
          <StudioSettingsModal
            initialWorkspace={workspace}
            onClose={closeTool}
          />
        )}
        <GymHub />
        <DialogueOverlay />
      </div>
    );
  }

  return <div className="creator-shell pointer-events-none absolute inset-0 z-10" data-outfit={category === 'outfit' ? 'true' : undefined} data-hair={category === 'hair' ? 'true' : undefined} data-makeup={category === 'styling' ? 'true' : undefined} data-face={category === 'face' ? 'true' : undefined} data-body={category === 'body' ? 'true' : undefined} data-preset={category === 'preset' ? 'true' : undefined} data-smart={smart ? 'true' : undefined}>
    <FpsCounter />
    {!hideCreatorHud && (
      <div className="fixed inset-y-0 left-0 w-[400px] bg-gradient-to-r from-surface/80 via-surface/25 to-transparent pointer-events-none z-0 transition-opacity duration-300" />
    )}
    {!studioPropsMode && !walkMode && (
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
    {!hideCreatorHud && studioStep === 'preset' && <PresetStepPanel manifest={manifest} tab={presetTab} />}
    {!hideCreatorHud && studioStep === 'body' && (
      <StudioLeftRail id="creator-editor" ariaLabel="Body editor">
        <div className="flex-1 overflow-y-auto scrollbar-none px-1 py-2">
          <BodyPanel />
        </div>
      </StudioLeftRail>
    )}
    {!hideCreatorHud && studioStep === 'export' && <PoseExportStepPanel manifest={manifest} activeSection={exportTab} />}
    {!hideCreatorHud && studioStep === 'customize' && <>
      {smart ? (
        <SmartCustomization />
      ) : (
        <StudioLeftRail
          id="creator-editor"
          ariaLabel={`${CATEGORY_LABELS[category]} editor`}
          hidden={editorHidden}
          inert={compare}
        >

          {isFaceMenuSubPage ? (
            <div className="flex-1 overflow-y-auto scrollbar-none px-1 py-2">
              <FaceMenuScreen
                page={studioPage}
                category={category}
                manifest={manifest}
              />
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto scrollbar-none px-1 py-2">
                <LeftPanel manifest={manifest} category={category} />
              </div>
            </div>
          )}
        </StudioLeftRail>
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
    {!hideCreatorHud && !smart && <ToolStrip />}
    {!hideCreatorHud && !smart && toolOpen && (workspace === 'settings' || workspace === 'hdr' || workspace === 'graphics' || workspace === 'camera') && (
      <StudioSettingsModal
        initialWorkspace={workspace}
        onClose={closeTool}
      />
    )}
    {!hideCreatorHud && !smart && toolOpen && workspace !== 'settings' && workspace !== 'hdr' && workspace !== 'graphics' && workspace !== 'camera' && (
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
    {!preview && !smart && !walkMode && <StudioRigInspector />}
    {!preview && <GymHub />}
    {!preview && <DialogueOverlay />}
    {!preview && walkMode && !dialogueActive && nearInteract && (
      <div className="pointer-events-none fixed bottom-20 left-1/2 -translate-x-1/2 z-30 rounded-sm border border-[#dfba73]/50 bg-[#16171d]/90 px-4 py-2 text-xs text-[#eac87f] backdrop-blur-md shadow-lg">
        Press <kbd className="mx-1 rounded-sm bg-white/15 px-1.5 py-0.5 font-mono">E</kbd> to Customize
      </div>
    )}
    {!preview && walkMode && !dialogueActive && (
      <div className="pointer-events-auto fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-sm border border-white/10 bg-[#16171d]/85 px-4 py-2 text-xs text-white/85 backdrop-blur-md shadow-lg">
        <span>WASD Move · Shift Run · Click Equipment</span>
        <button
          type="button"
          onClick={() => useGymStore.getState().setWalkMode(false)}
          className="min-h-[28px] rounded-sm bg-white/10 hover:bg-[#dfba73]/25 px-2.5 text-[11px] font-medium text-[#eac87f] transition-colors cursor-pointer"
        >
          Open Customize Hub
        </button>
      </div>
    )}
    {!hideCreatorHud && (studioStep === 'body' || studioStep === 'customize' || studioStep === 'export') && (
      <Footer manifest={manifest} onToggleCustomizationDrawer={() => setImportDrawerOpen(v => !v)} />
    )}
    {toast && <div role="status" aria-live="polite" className="creator-toast">{toast}</div>}
  </div>;
}
