'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SceneHud } from '@/components/scenes/SceneHud';
import { MinimalCustomizeHud } from '@/components/scenes/MinimalCustomizeHud';
import type { SceneInspectTarget } from '@/components/scenes/SceneWalkController';
import { WebGLErrorBoundary } from '@/components/scene/WebGLErrorBoundary';
import { navigateCategory } from '@/lib/editorNav';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { resolveManifest } from '@/lib/manifestSelect';
import { resetAssetCatalogues } from '@/lib/mo2/client';
import { useAssetCatalogues } from '@/lib/mo2/useAssetCatalogues';
import { DEFAULT_SCENE_ID, getSceneDefinition } from '@/lib/scenes/registry';
import type { SceneCameraHudState } from '@/lib/scenes/camera';
import type { SceneHotspot, SceneHotspotAction } from '@/lib/scenes/types';
import { restoreSession, useCharacter } from '@/lib/store';
import { preloadDynamicMeshes } from '@/lib/head/dynamicSculpt';

const GameSceneViewport = dynamic(
  () => import('@/components/scenes/GameSceneViewport').then((m) => m.GameSceneViewport),
  { ssr: false },
);

export function GameSceneShell({
  sceneId,
  onSelectScene,
}: {
  sceneId: string;
  onSelectScene: (id: string) => void;
}) {
  const router = useRouter();
  const scene = useMemo(() => getSceneDefinition(sceneId), [sceneId]);

  /* One roll per scene entry, so re-entering reshuffles but walking does not. */
  const [spawnRoll, setSpawnRoll] = useState(() => Math.random());
  useEffect(() => {
    setSpawnRoll(Math.random());
  }, [sceneId]);

  const activeScene = useMemo(() => {
    const extra = scene?.extraSpawns;
    if (!scene || !extra || extra.length === 0) return scene;
    const all = [scene.spawn, ...extra];
    const pick = all[Math.min(all.length - 1, Math.floor(spawnRoll * all.length))];
    return { ...scene, spawn: { position: pick.position, yaw: pick.yaw } };
  }, [scene, spawnRoll]);


  const [manifest, setManifest] = useState<Mo2Manifest | null>(null);
  const [manifestSettled, setManifestSettled] = useState(false);
  const [assetsReady, setAssetsReady] = useState(false);
  const [nearbyHotspot, setNearbyHotspot] = useState<SceneHotspot | null>(null);
  const [inspectHotspot, setInspectHotspot] = useState<SceneHotspot | null>(null);
  const [customizeTarget, setCustomizeTarget] = useState<Extract<SceneHotspotAction, { kind: 'customize' }> | null>(
    null,
  );
  const [sceneSwitcherOpen, setSceneSwitcherOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [fading, setFading] = useState(false);
  const [cyclePresetNonce, setCyclePresetNonce] = useState(0);
  const [cameraHud, setCameraHud] = useState<SceneCameraHudState>({
    preset: 'medium',
    focused: false,
    pointerLocked: false,
    shoulder: 'right',
  });

  const assetSelection = useCharacter((s) => s.assetSelection);
  const equipment = useCharacter((s) => s.equipment);
  const unrestrictedSlots = useCharacter((s) => s.unrestrictedSlots);
  const catalogues = useAssetCatalogues();
  const setAssetSource = useCharacter((s) => s.setAssetSource);

  useEffect(() => {
    void restoreSession();
    void preloadDynamicMeshes();
    if (useCharacter.getState().appMode !== 'scene') {
      useCharacter.getState().setAppMode('scene');
    }
    useCharacter.getState().setAnimationId('mt_idle');
  }, []);

  useEffect(() => {
    let cancelled = false;
    const applySource = (info: { source?: string; sourceId?: string; sourceKey?: string } | null) => {
      resetAssetCatalogues();
      const id = info?.sourceId ?? info?.source ?? null;
      setAssetSource(id === null ? null : `${id}:${info?.sourceKey ?? ''}`);
    };
    fetch('/api/mo2/manifest', { cache: 'no-cache' })
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (cancelled) return;
        if (r.ok && body) {
          applySource(body as Mo2Manifest);
          setManifest(body as Mo2Manifest);
        } else {
          applySource(null);
          setManifest(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          applySource(null);
          setManifest(null);
        }
      })
      .finally(() => {
        if (!cancelled) setManifestSettled(true);
      });
    return () => {
      cancelled = true;
    };
  }, [setAssetSource]);

  const resolved = useMemo(
    () => resolveManifest(manifest, assetSelection, catalogues, equipment, { unrestrictedSlots }),
    [manifest, assetSelection, catalogues, equipment, unrestrictedSlots],
  );

  const selectScene = useCallback(
    (next: string) => {
      if (next === scene?.id) return;
      setSceneSwitcherOpen(false);
      setFading(true);
      window.setTimeout(() => {
        onSelectScene(next);
        setFading(false);
      }, 180);
    },
    [scene?.id, onSelectScene],
  );

  const handleInteract = useCallback(
    (hotspot: SceneHotspot) => {
      const action = hotspot.action;
      if (action.kind === 'creator') {
        if (action.category) navigateCategory(action.category);
        useCharacter.getState().setAppMode('studio');
        router.push('/');
        return;
      }
      if (action.kind === 'pose') {
        const char = useCharacter.getState();
        const next = char.animationId === action.animationId ? 'mt_idle' : action.animationId;
        char.setAnimationId(next);
        char.showToast(next === 'mt_idle' ? 'Returned to idle stance' : `Pose: ${action.label}`);
        return;
      }
      if (action.kind === 'inspect') {
        setInspectHotspot(hotspot);
        return;
      }
      if (action.kind === 'customize') {
        setCustomizeTarget(action);
        return;
      }
      if (action.kind === 'scene-switch') {
        setSceneSwitcherOpen(true);
      }
      if (action.kind === 'interact') {
        useCharacter.getState().showToast(`${action.label} \u00b7 ${action.interactType}`);
      }
    },
    [router],
  );

  const inspectTarget: SceneInspectTarget | null = useMemo(() => {
    if (customizeTarget) {
      return { cameraOffset: customizeTarget.cameraOffset, lookAt: customizeTarget.lookAt };
    }
    if (!inspectHotspot || inspectHotspot.action.kind !== 'inspect') return null;
    return {
      cameraOffset: inspectHotspot.action.cameraOffset,
      lookAt: inspectHotspot.action.lookAt,
    };
  }, [inspectHotspot, customizeTarget]);

  if (!scene) {
    return (
      <main className="flex h-dvh w-full flex-col items-center justify-center gap-3 bg-[#121216] text-[#fff8ea]">
        <div className="font-mono text-xs tracking-widest uppercase text-[#f7e6c4]">
          Scene Not Found: {sceneId}
        </div>
        <button
          type="button"
          onClick={() => selectScene(DEFAULT_SCENE_ID)}
          className="rounded-[2px] border border-[#f7e6c4]/50 bg-[#f7e6c4]/15 px-4 py-2 font-mono text-xs uppercase hover:bg-[#f7e6c4]/25"
        >
          Enter House
        </button>
      </main>
    );
  }

  const sceneReady = manifestSettled && manifest?.available === true;

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[#121216]">
      {sceneReady ? (
        <div className="absolute inset-0">
          <WebGLErrorBoundary>
            <GameSceneViewport
              scene={activeScene ?? scene}
              manifest={resolved}
              paused={paused || Boolean(customizeTarget)}
              nearbyHotspot={nearbyHotspot}
              inspectTarget={inspectTarget}
              cyclePresetNonce={cyclePresetNonce}
              onNearbyChange={setNearbyHotspot}
              onInteract={handleInteract}
              onCameraStateChange={setCameraHud}
              onAssetsReady={setAssetsReady}
            />
          </WebGLErrorBoundary>
        </div>
      ) : null}

      {(!sceneReady || !assetsReady) && (
        <div className="pointer-events-none absolute inset-0 z-[5] flex flex-col items-center justify-center gap-3 bg-[#121216]/85 transition-opacity duration-300">
          <span className="h-6 w-6 animate-spin rounded-full border border-[#f7e6c4]/25 border-t-[#f7e6c4]" />
          <span className="font-mono text-[10px] tracking-[0.16em] text-[#f7e6c4] uppercase">
            Entering {scene.title}…
          </span>
        </div>
      )}

      {sceneReady && customizeTarget && (
        <MinimalCustomizeHud
          category={customizeTarget.category}
          label={customizeTarget.label}
          manifest={manifest}
          catalogues={catalogues}
          onClose={() => setCustomizeTarget(null)}
        />
      )}

      {sceneReady && !customizeTarget && (
        <SceneHud
          scene={scene}
          nearbyHotspot={nearbyHotspot}
          inspectHotspot={inspectHotspot}
          sceneSwitcherOpen={sceneSwitcherOpen}
          cameraState={cameraHud}
          onCycleCameraPreset={() => setCyclePresetNonce((n) => n + 1)}
          onInteract={handleInteract}
          onCloseInspect={() => setInspectHotspot(null)}
          onSetSceneSwitcherOpen={setSceneSwitcherOpen}
          onSelectScene={selectScene}
          onPauseChange={setPaused}
        />
      )}

      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 z-30 bg-[#121216] transition-opacity duration-200 ${fading ? 'opacity-100' : 'opacity-0'}`}
      />
    </main>
  );
}
