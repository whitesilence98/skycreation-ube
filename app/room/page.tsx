'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import * as THREE from 'three';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, useGLTF, Environment } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { HeadModel, type SceneHandles } from '@/components/scene/HeadModel';
import { StudioRigInspector } from '@/components/hud/StudioRigInspector';
import { WuxiaMakeupPanel } from '@/components/hud/makeup/WuxiaMakeupPanel';
import {
  useStudioRigStore,
  type StudioInteractType,
  type StudioItemState,
} from '@/lib/studioRigStore';
import { restoreSession, useCharacter } from '@/lib/store';
import { resolveManifest } from '@/lib/manifestSelect';
import { useAssetCatalogues } from '@/lib/mo2/useAssetCatalogues';
import type { Mo2Manifest } from '@/lib/head/faceTexture';

const ROOM_GLB_URL = '/assets/stage/room.glb';
/** Height from LYRA's feet to her root origin (matches BackgroundStage.tsx). */
const CHARACTER_ROOT_Y = 1.5545;

const INTERACT_TYPES = new Set<string>(['light', 'backdrop', 'floor', 'curtains', 'prop', 'station']);

function isInteractableNode(o: THREE.Object3D): boolean {
  const t = o.userData?.interactType;
  if (typeof t === 'string' && INTERACT_TYPES.has(t)) return true;
  return (
    o.name.startsWith('Station_') ||
    o.name.startsWith('PROP_') ||
    o.name.startsWith('LIGHT_')
  );
}

function inferInteractType(o: THREE.Object3D): StudioInteractType {
  const t = o.userData?.interactType;
  if (t === 'light' || o.name.startsWith('LIGHT_')) return 'light';
  if (t === 'backdrop') return 'backdrop';
  if (t === 'floor') return 'floor';
  if (t === 'curtains') return 'curtains';
  return 'prop';
}

function findInteractableRoot(obj: THREE.Object3D | null): THREE.Object3D | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (isInteractableNode(cur)) return cur;
    cur = cur.parent;
  }
  return null;
}

interface SpawnPose {
  position: [number, number, number];
  yaw: number;
}

function RoomSceneContent({
  manifest,
  onSpawnFound,
  onFocusCamera,
  onStationActivated,
  resetSignal,
}: {
  manifest: Mo2Manifest | null;
  onSpawnFound: (spawn: SpawnPose) => void;
  onFocusCamera: (camPos: [number, number, number], targetPos: [number, number, number]) => void;
  onStationActivated: (anchorName: string) => void;
  resetSignal: number;
}) {
  const { scene } = useGLTF(ROOM_GLB_URL);
  const { camera } = useThree();
  const onReady = useCallback((_h: SceneHandles) => {}, []);
  const onDirty = useCallback(() => {}, []);

  const cloned = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => {
      // Blender punctual lights export with huge candela values that blow out baked rooms;
      // disable non-interactive embedded lights so the baked textures + scene rig light it cleanly.
      if (o instanceof THREE.Light && !findInteractableRoot(o)) {
        o.intensity = 0;
        o.visible = false;
      }
      if (o instanceof THREE.Mesh && o.material) {
        o.material = Array.isArray(o.material)
          ? o.material.map((m) => m.clone())
          : o.material.clone();
      }
    });
    return c;
  }, [scene]);

  const items = useStudioRigStore((s) => s.items);
  const selectedId = useStudioRigStore((s) => s.selectedId);
  const registerItems = useStudioRigStore((s) => s.registerItems);
  const selectItem = useStudioRigStore((s) => s.selectItem);

  const rootMapRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const [spawn, setSpawn] = useState<SpawnPose>({ position: [0, 0, 0], yaw: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Restore free-roam room camera when leaving a station scene
  useEffect(() => {
    if (resetSignal === 0) return;
    camera.position.set(2.5, 2.0, 3.2);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 45;
      camera.updateProjectionMatrix();
    }
    onFocusCamera([2.5, 2.0, 3.2], [spawn.position[0], spawn.position[1] + 1.1, spawn.position[2]]);
  }, [resetSignal, camera, onFocusCamera, spawn.position]);

  // 1. Locate SpawnPoint_Main (or SPAWN_Main) and discover all interactable stations/props/lights
  useEffect(() => {
    cloned.updateWorldMatrix(true, true);

    const spawnObj =
      cloned.getObjectByName('SpawnPoint_Main') ?? cloned.getObjectByName('SPAWN_Main');
    if (spawnObj) {
      const worldPos = new THREE.Vector3();
      const worldQuat = new THREE.Quaternion();
      spawnObj.getWorldPosition(worldPos);
      spawnObj.getWorldQuaternion(worldQuat);
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(worldQuat);
      const yaw = Math.atan2(forward.x, forward.z);
      const pose: SpawnPose = {
        position: [worldPos.x, worldPos.y, worldPos.z],
        yaw,
      };
      setSpawn(pose);
      onSpawnFound(pose);
    }

    const map = new Map<string, THREE.Object3D>();
    const discovered: StudioItemState[] = [];
    cloned.traverse((o) => {
      if (!isInteractableNode(o)) return;
      // Avoid double-registering children inside an already-registered interactable
      if (o.parent && findInteractableRoot(o.parent)) return;
      map.set(o.name, o);
      const interactType = inferInteractType(o);
      const defaultIntensity =
        typeof o.userData?.defaultIntensity === 'number' ? o.userData.defaultIntensity : 1.0;
      const defaultColor =
        typeof o.userData?.defaultColor === 'string' ? o.userData.defaultColor : '#ffffff';
      discovered.push({
        id: o.name,
        label:
          typeof o.userData?.label === 'string'
            ? o.userData.label
            : o.name.replace(/^(Station_|PROP_|LIGHT_)/, '').replace(/_/g, ' '),
        interactType,
        visible: true,
        lightRole: typeof o.userData?.lightRole === 'string' ? o.userData.lightRole : undefined,
        intensity: defaultIntensity,
        defaultIntensity,
        color: defaultColor,
        defaultColor,
        roughness: 0.75,
        defaultRoughness: 0.75,
        supportsImage: Boolean(o.userData?.supportsImage),
        imageUrl: null,
      });
    });

    rootMapRef.current = map;
    discovered.sort((a, b) => a.label.localeCompare(b.label));
    registerItems(discovered);
    selectItem(null);

    return () => {
      selectItem(null);
    };
  }, [cloned, registerItems, selectItem, onSpawnFound]);

  // 2. Apply live visibility, light/surface controls, and smoke-grey hover/selection highlight
  useEffect(() => {
    for (const [id, rootObj] of rootMapRef.current.entries()) {
      const state = items[id];
      if (!state) continue;
      rootObj.visible = state.visible;
      const isSelected = selectedId === id;
      const isHovered = hoveredId === id;

      rootObj.traverse((child) => {
        if (child instanceof THREE.Light) {
          child.visible = state.visible && state.intensity > 0.001;
          child.intensity = state.visible ? state.intensity * 35 : 0;
          child.color.set(state.color);
        }
        if (child instanceof THREE.Mesh && child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const mat of mats) {
            if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
            if (state.interactType !== 'light' && state.color !== state.defaultColor) {
              mat.color.set(state.color);
            }
            if (state.interactType !== 'light' && state.roughness !== state.defaultRoughness) {
              mat.roughness = state.roughness;
            }
            if (isSelected) {
              mat.emissive.set('#7a828e');
              mat.emissiveIntensity = 0.2;
            } else if (isHovered) {
              mat.emissive.set('#9aa3b2');
              mat.emissiveIntensity = 0.12;
            } else {
              mat.emissive.set('#000000');
              mat.emissiveIntensity = 0;
            }
          }
        }
      });
    }
  }, [items, selectedId, hoveredId]);

  useEffect(() => {
    document.body.style.cursor = hoveredId ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredId]);

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      const target = findInteractableRoot(e.object);
      if (!target) return;
      e.stopPropagation();
      selectItem(target.name);

      // If clicking a Station_*, snap character to its Anchor_* and move camera to its CAM_*
      if (target.name.startsWith('Station_')) {
        let anchor: THREE.Object3D | undefined;
        let camObj: THREE.Object3D | undefined;
        cloned.traverse((o) => {
          if (!anchor && o.name.startsWith('Anchor_Makeup_Table')) anchor = o;
          if (!camObj && o.name.startsWith('CAM_Makeup_Table')) camObj = o;
        });
        if (anchor) {
          const pos = new THREE.Vector3();
          const quat = new THREE.Quaternion();
          anchor.getWorldPosition(pos);
          anchor.getWorldQuaternion(quat);
          // SINGLE_ARROW was rotated +90° X in Blender so its arrow (+Z in Blender -> +Y in glTF) points forward
          const forward = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
          const yaw = Math.atan2(forward.x, forward.z);
          setSpawn({ position: [pos.x, pos.y, pos.z], yaw });

          if (camObj) {
            const cPos = new THREE.Vector3();
            camObj.getWorldPosition(cPos);
            camera.position.copy(cPos);
            if (camObj instanceof THREE.PerspectiveCamera && camera instanceof THREE.PerspectiveCamera) {
              camera.fov = camObj.fov;
              camera.updateProjectionMatrix();
            }
            onFocusCamera([cPos.x, cPos.y, cPos.z], [pos.x, pos.y + 1.25, pos.z]);
          } else {
            onFocusCamera([pos.x, pos.y + 1.45, pos.z + 1.8], [pos.x, pos.y + 1.25, pos.z]);
          }
          onStationActivated(anchor.name);
        }
      }
    },
    [selectItem, cloned, camera, onFocusCamera, onStationActivated],
  );

  const handlePointerOver = useCallback((e: ThreeEvent<PointerEvent>) => {
    const target = findInteractableRoot(e.object);
    if (!target) return;
    e.stopPropagation();
    setHoveredId(target.name);
  }, []);

  const handlePointerOut = useCallback((e: ThreeEvent<PointerEvent>) => {
    const target = findInteractableRoot(e.object);
    if (!target) return;
    e.stopPropagation();
    setHoveredId((cur) => (cur === target.name ? null : cur));
  }, []);

  return (
    <>
      <primitive
        object={cloned}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      />
      {manifest?.available && (
        <group
          name="RoomCharacterAnchor"
          position={[spawn.position[0], spawn.position[1] + CHARACTER_ROOT_Y, spawn.position[2]]}
          rotation={[0, spawn.yaw, 0]}
        >
          <Suspense fallback={null}>
            <HeadModel manifest={manifest} onReady={onReady} onDirty={onDirty} />
          </Suspense>
        </group>
      )}
    </>
  );
}

export default function RoomPage() {
  const [manifest, setManifest] = useState<Mo2Manifest | null>(null);
  const [target, setTarget] = useState<[number, number, number]>([0, 1.1, 0]);
  const [activeStationHud, setActiveStationHud] = useState<'makeup' | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const orbitRef = useRef<OrbitControlsImpl>(null);
  const assetSelection = useCharacter((s) => s.assetSelection);
  const equipment = useCharacter((s) => s.equipment);
  const unrestrictedSlots = useCharacter((s) => s.unrestrictedSlots);
  const catalogues = useAssetCatalogues();

  const resolvedManifest = useMemo(
    () => resolveManifest(manifest, assetSelection, catalogues, equipment, { unrestrictedSlots }),
    [manifest, assetSelection, catalogues, equipment, unrestrictedSlots],
  );

  useEffect(() => {
    let cancelled = false;
    void restoreSession();
    fetch('/api/mo2/manifest', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (!cancelled && body) {
          const info = body as Mo2Manifest & { source?: string; sourceId?: string; sourceKey?: string };
          const id = info.sourceId ?? info.source ?? null;
          useCharacter.getState().setAssetSource(id === null ? null : `${id}:${info.sourceKey ?? ''}`);
          setManifest(info);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSpawnFound = useCallback((spawn: SpawnPose) => {
    setTarget([spawn.position[0], spawn.position[1] + 1.1, spawn.position[2]]);
  }, []);

  const handleFocusCamera = useCallback(
    (camPos: [number, number, number], targetPos: [number, number, number]) => {
      setTarget(targetPos);
      const orbit = orbitRef.current;
      if (orbit) {
        orbit.object.position.set(camPos[0], camPos[1], camPos[2]);
        orbit.target.set(targetPos[0], targetPos[1], targetPos[2]);
        const prevDamping = orbit.enableDamping;
        orbit.enableDamping = false;
        orbit.update();
        orbit.enableDamping = prevDamping;
      }
    },
    [],
  );

  const handleStationActivated = useCallback((anchorName: string) => {
    if (anchorName.toLowerCase().includes('makeup')) {
      setActiveStationHud('makeup');
    }
  }, []);

  const handleLeaveScene = useCallback(() => {
    setActiveStationHud(null);
    setResetSignal((n) => n + 1);
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0e0f13]">
      <div className="fixed top-3 left-3 z-20 flex items-center gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-2 min-h-[36px] px-3 rounded-md bg-surface-container-low/85 backdrop-blur-[18px] border border-outline-variant text-on-surface hover:bg-surface-container-high transition-colors font-label text-[12px] font-medium"
        >
          <span>← Studio</span>
        </Link>
        <span className="inline-flex items-center min-h-[36px] px-3 rounded-md bg-surface-container-low/85 backdrop-blur-[18px] border border-outline-variant font-mono text-[11px] text-on-surface-variant">
          room.glb · Click props to inspect
        </span>
      </div>

      {/* Station-triggered HUD (e.g. Makeup when clicking Station_Makeup_Table / Station_Chair) */}
      {activeStationHud === 'makeup' && (
        <aside
          aria-label="Makeup Station"
          className="pointer-events-auto fixed top-[58px] left-3 bottom-3 z-20 flex w-[310px] flex-col overflow-y-auto scrollbar-none rounded-md border border-[#f2dcae]/25 bg-[#121216]/85 p-3 backdrop-blur-[18px]"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#f2dcae]/15 pb-1.5">
            <span className="font-mono text-[10px] font-medium tracking-[0.12em] text-[#fffdfa] uppercase">
              MAKEUP STATION
            </span>
            <button
              type="button"
              onClick={handleLeaveScene}
              aria-label="Close Makeup Station"
              className="flex h-6 w-6 items-center justify-center rounded-[2px] border border-[#f2dcae]/20 text-[12px] text-[#cfc5b2] hover:border-[#f2dcae]/50 hover:text-white"
            >
              ×
            </button>
          </div>
          <WuxiaMakeupPanel manifest={resolvedManifest} />
        </aside>
      )}

      {/* Bottom-right Leave Scene button when locked into a station */}
      {activeStationHud !== null && (
        <button
          type="button"
          onClick={handleLeaveScene}
          className="pointer-events-auto fixed bottom-4 right-4 z-30 inline-flex min-h-[38px] items-center gap-2 rounded-md border border-[#f2dcae]/45 bg-[#121216]/90 px-4 py-2 font-mono text-[11px] font-medium tracking-[0.12em] text-[#fff8ea] uppercase backdrop-blur-[18px] shadow-lg transition-colors hover:border-[#eac87f] hover:bg-[#1f2026]"
        >
          <span>← Leave Scene</span>
        </button>
      )}

      {/* Reused Studio Props Mode Inspector */}
      <StudioRigInspector />

      <Canvas
        dpr={[1, 2]}
        camera={{ position: [2.5, 2.0, 3.2], fov: 45, near: 0.05, far: 200 }}
        gl={{ toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.65 }}
      >
        <color attach="background" args={['#0e0f13']} />
        <ambientLight intensity={0.25} />
        <directionalLight position={[2, 4, 3]} intensity={0.55} />
        <Suspense fallback={null}>
          <RoomSceneContent
            manifest={resolvedManifest}
            onSpawnFound={handleSpawnFound}
            onFocusCamera={handleFocusCamera}
            onStationActivated={handleStationActivated}
            resetSignal={resetSignal}
          />
          <Environment preset="apartment" environmentIntensity={0.35} />
        </Suspense>
        <OrbitControls
          ref={orbitRef}
          makeDefault
          enabled={activeStationHud === null}
          enableDamping
          dampingFactor={0.08}
          minDistance={0.5}
          maxDistance={25}
        />
      </Canvas>
    </main>
  );
}

useGLTF.preload(ROOM_GLB_URL);
