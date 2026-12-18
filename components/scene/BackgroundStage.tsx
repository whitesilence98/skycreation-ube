'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF, MeshReflectorMaterial, Html } from '@react-three/drei';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import type { BackgroundMode } from '@/lib/backgrounds';
import { useCharacter } from '@/lib/store';
import { useHdr } from '@/lib/hdrState';
import { SHADOW_QUALITY_SPEC, useGraphicsSettings } from '@/lib/graphicsSettings';
import {
  useStudioRigStore,
  type StudioInteractType,
  type StudioItemState,
} from '@/lib/studioRigStore';
import { useGymStore, type GymStation } from '@/lib/gymStore';
import { sceneTransient } from '@/lib/sceneStore';
import { useGymAudio } from '@/lib/audio/useGymAudio';
import { audioManager } from '@/lib/audio/audioManager';
import { GymPhysics, GymStaticColliders } from '@/components/scene/GymPhysics';
import { GymWalkController } from '@/components/scene/GymWalkController';
import { createGymNpcManager } from '@/lib/npc/npcManager';
import { useDialogueStore } from '@/lib/dialogue/dialogueStore';

import type { GlbAnimationCategory, GlbAnimationMeta } from '@/lib/animations/authoredAnimation';

function pickLocomotionClip(
  clips: GlbAnimationMeta[],
  preferred: GlbAnimationCategory[],
): string | null {
  for (const cat of preferred) {
    const match = clips.find((c) => c.category === cat);
    if (match) return match.id;
  }
  return null;
}

function applyLocomotionAnim(state: 'idle' | 'walk' | 'run'): void {
  const s = useCharacter.getState();
  const clips = s.availableAnimations;
  const preferred: GlbAnimationCategory[] =
    state === 'run' ? ['run', 'walk', 'idle'] : state === 'walk' ? ['walk', 'run', 'idle'] : ['idle'];
  const clipId = pickLocomotionClip(clips, preferred);
  if (clipId && (s.animationId !== clipId || !s.animationPlaying)) {
    s.setAnimationId(clipId);
    s.setAnimationPlaying(true);
  }
}

const STUDIO_RIG_URL = '/assets/stage/studio.glb';
const GYM_STAGE_URL = '/assets/stage/gym.glb';
const SNOWBERRY_STAGE_URL = '/assets/stage/snowberry_hall.glb';
const LOFT_BASE_URL = '/assets/stage/loft_apartment_v3';
const LOFT_STAGE_URL = `${LOFT_BASE_URL}/loft_apartment_baked.glb?v=4`;

import { sharedTextureLoader } from '@/lib/threeCache';
import { buildBedroomData, ROOM as BEDROOM_ROOM } from '@/lib/proceduralBedroom/bedroomData';
import { createEmptyLightmap, loadBakedLightmap } from '@/lib/proceduralBedroom/lightmap';
import { createMaterials as createBedroomMaterials } from '@/lib/proceduralBedroom/materials';

/** Character foot level: matches LYRA's rest-pose foot level (-1.5545m). */
const FLOOR_Y = -1.5545;

interface BackgroundStageProps {
  mode: BackgroundMode;
  customUrl?: string | null;
}

/**
 * Clean studio backdrop: bright warm-neutral pool behind the character
 * falling off to dark corners (`#121216`) + subtle shadow catcher on floor.
 */
function StudioPool() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = vec4(position.xy, 0.9999, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          void main() {
            vec2 center = vec2(0.54, 0.56);
            vec2 d = (vUv - center) * vec2(1.15, 1.38);
            float t = clamp(length(d), 0.0, 1.2);
            vec3 core = vec3(0.145, 0.165, 0.205);
            vec3 mid = vec3(0.092, 0.104, 0.132);
            vec3 edge = vec3(0.067, 0.075, 0.094);
            vec3 col = mix(core, mid, smoothstep(0.05, 0.55, t));
            col = mix(col, edge, smoothstep(0.5, 1.05, t));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [],
  );

  const shadowGeo = useMemo(() => new THREE.CircleGeometry(1.1, 48), []);
  const shadowMat = useMemo(
    () =>
      new THREE.ShadowMaterial({
        opacity: 0.36,
        transparent: true,
      }),
    [],
  );

  useEffect(() => () => {
    material.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
  }, [material, shadowGeo, shadowMat]);

  return (
    <group name="StudioPoolStage">
      <mesh renderOrder={-1000} frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
        <primitive object={material} attach="material" />
      </mesh>
      <mesh
        geometry={shadowGeo}
        material={shadowMat}
        position={[0, FLOOR_Y, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      />
    </group>
  );
}

const INTERACT_TYPES = new Set<string>(['light', 'backdrop', 'floor', 'curtains', 'prop']);

function findInteractableRoot(obj: THREE.Object3D | null): THREE.Object3D | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    const t = cur.userData?.interactType;
    if (typeof t === 'string' && INTERACT_TYPES.has(t)) return cur;
    cur = cur.parent;
  }
  return null;
}

/** Softbox-and-backdrop photo studio rig, AO-baked 1k GLB (~44 MB). Both this
 *  rig and the character were authored in Blender at real-world metres (10m
 *  studio floor, 1.72m character), so it mounts at scale 1 — only the Y
 *  position shifts to sit its floor at the character's foot level. */
function StudioRigStage() {
  const { scene: rig } = useGLTF(STUDIO_RIG_URL);
  const cloned = useMemo(() => {
    const c = rig.clone(true);
    // Clone materials so interactive tint/highlight edits stay isolated
    c.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material) {
        if (Array.isArray(o.material)) {
          o.material = o.material.map((m) => m.clone());
        } else {
          o.material = o.material.clone();
        }
      }
    });
    return c;
  }, [rig]);

  const editMode = useStudioRigStore((s) => s.editMode);
  const focusActive = useStudioRigStore((s) => s.focusActive);
  const items = useStudioRigStore((s) => s.items);
  const selectedId = useStudioRigStore((s) => s.selectedId);
  const registerItems = useStudioRigStore((s) => s.registerItems);
  const selectItem = useStudioRigStore((s) => s.selectItem);
  const toggleVisible = useStudioRigStore((s) => s.toggleVisible);
  const walkMode = useGymStore((s) => s.walkMode);
  const studioGroupRef = useRef<THREE.Group>(null);
  const studioWalkPosRef = useRef<[number, number, number]>([0, 0, 0]);
  const studioLastWalkPosRef = useRef<[number, number, number]>([0, 0, 0]);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusMarkers, setFocusMarkers] = useState<
    Array<{ id: string; label: string; interactType: StudioInteractType; pos: [number, number, number] }>
  >([]);

  useEffect(() => {
    if (!editMode) setHoveredId(null);
  }, [editMode]);

  useEffect(() => {
    if (!editMode || !hoveredId) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = '';
    };
  }, [editMode, hoveredId]);

  const rootMapRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const texCacheRef = useRef<Map<string, THREE.Texture>>(new Map());
  const focusBlendRef = useRef(0);

  // 1. Discover interactable roots from glTF userData
  useEffect(() => {
    const map = new Map<string, THREE.Object3D>();
    const discovered: StudioItemState[] = [];
    const markers: Array<{
      id: string;
      label: string;
      interactType: StudioInteractType;
      pos: [number, number, number];
    }> = [];
    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const center = new THREE.Vector3();
    cloned.traverse((o) => {
      const t = o.userData?.interactType;
      if (typeof t === 'string' && INTERACT_TYPES.has(t)) {
        map.set(o.name, o);
        const interactType = t as StudioInteractType;
        if (interactType !== 'curtains' && interactType !== 'floor') {
          box.setFromObject(o);
          if (!box.isEmpty()) {
            box.getCenter(center);
            const topY = Math.min(box.max.y + 0.08, center.y + 0.45);
            markers.push({
              id: o.name,
              label: typeof o.userData.label === 'string' ? o.userData.label : o.name,
              interactType,
              pos: [center.x, topY, center.z],
            });
          }
        }
        const defaultIntensity =
          typeof o.userData.defaultIntensity === 'number' ? o.userData.defaultIntensity : 1.0;
        const defaultColor =
          typeof o.userData.defaultColor === 'string'
            ? o.userData.defaultColor
            : interactType === 'backdrop'
              ? '#e8e8e8'
              : interactType === 'floor'
                ? '#cccccc'
                : interactType === 'curtains'
                  ? '#3a3a40'
                  : '#ffffff';
        discovered.push({
          id: o.name,
          label: typeof o.userData.label === 'string' ? o.userData.label : o.name,
          interactType,
          visible: true,
          lightRole: typeof o.userData.lightRole === 'string' ? o.userData.lightRole : undefined,
          intensity: defaultIntensity,
          defaultIntensity,
          color: defaultColor,
          defaultColor,
          roughness: interactType === 'floor' ? 0.55 : 0.85,
          defaultRoughness: interactType === 'floor' ? 0.55 : 0.85,
          supportsImage: Boolean(o.userData.supportsImage),
          imageUrl: null,
        });
      }
    });
    rootMapRef.current = map;
    // Sort: props first (backdrop/floor/curtains), then lights
    discovered.sort((a, b) => {
      const rank = (x: StudioInteractType) => (x === 'backdrop' ? 0 : x === 'floor' ? 1 : x === 'curtains' ? 2 : 3);
      return rank(a.interactType) - rank(b.interactType) || a.label.localeCompare(b.label);
    });
    registerItems(discovered);
    setFocusMarkers(markers);
    // Free Walk's "Press E to Customize" prompt anchors to the Backdrop prop.
    const backdropMarker = markers.find((m) => m.interactType === 'backdrop');
    sceneTransient.interactPoint = backdropMarker ? [backdropMarker.pos[0], backdropMarker.pos[2]] : null;

    // Measure full Studio floor bounds + curtain collision boxes for Free Walk
    const PLAYER_R = 0.3;
    const floorObj = map.get('PROP_Floor');
    if (floorObj) {
      box.setFromObject(floorObj);
      if (!box.isEmpty()) {
        sceneTransient.walkBounds = {
          minX: box.min.x + PLAYER_R,
          maxX: box.max.x - PLAYER_R,
          minZ: box.min.z + PLAYER_R,
          maxZ: box.max.z - PLAYER_R,
        };
      }
    }
    const obstacles: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
    const curtainsObj = map.get('PROP_Curtains');
    if (curtainsObj) {
      curtainsObj.traverse((ch) => {
        if (ch instanceof THREE.Mesh) {
          box.setFromObject(ch);
          if (!box.isEmpty()) {
            obstacles.push({
              minX: box.min.x - PLAYER_R,
              maxX: box.max.x + PLAYER_R,
              minZ: box.min.z - PLAYER_R,
              maxZ: box.max.z + PLAYER_R,
            });
          }
        }
      });
    }
    sceneTransient.walkObstacles = obstacles;
  }, [cloned, registerItems]);

  // Publish the studio mesh root for RoomCameraRig's wall-clip avoidance (colliderMeshes).
  useEffect(() => {
    sceneTransient.roomColliderRoot = studioGroupRef.current;
    return () => {
      sceneTransient.roomColliderRoot = null;
    };
  }, [cloned]);

  // 2. Apply live visibility, light emitter params, surface colors/textures, and selection highlight
  useEffect(() => {
    const loader = sharedTextureLoader;
    for (const [id, rootObj] of rootMapRef.current.entries()) {
      const state = items[id];
      if (!state) continue;
      rootObj.visible = state.visible;
      const isSelected = selectedId === id;
      const isHovered = hoveredId === id;

      rootObj.traverse((child) => {
        if (child instanceof THREE.Light) {
          child.visible = state.visible && state.intensity > 0.001;
          // Three.js physical light units scale well around ~35x normalized intensity
          child.intensity = state.visible ? state.intensity * 35 : 0;
          child.color.set(state.color);
        }
        if (child instanceof THREE.Mesh && child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const mat of mats) {
            if (!(mat instanceof THREE.MeshStandardMaterial)) continue;

            // Surface tint & roughness for backdrop / floor / curtains
            if (state.interactType !== 'light') {
              // PROP_Backdrop groups the cloth (`MAT_Studio_Backdrop`) with its
              // crossbar and two side tripods — only tint/retexture the cloth.
              const isBackdropCloth =
                state.interactType !== 'backdrop' || mat.name === 'MAT_Studio_Backdrop';
              if (isBackdropCloth) {
                if (mat.userData._origMap === undefined) {
                  mat.userData._origMap = mat.map ?? null;
                }
                mat.roughness = state.roughness;
                if (state.supportsImage) {
                  if (state.imageUrl) {
                    // Build clean upright planar UVs once so uploaded images sit
                    // centered and right-side-up instead of using the rotated bake atlas.
                    const geo = child.geometry;
                    if (geo && !geo.userData._planarUv) {
                      geo.userData._origUv = geo.getAttribute('uv');
                      child.updateWorldMatrix(true, false);
                      const posAttr = geo.getAttribute('position');
                      const vTmp = new THREE.Vector3();
                      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
                      const worldPts: Array<[number, number]> = [];
                      for (let i = 0; i < posAttr.count; i++) {
                        vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(child.matrixWorld);
                        if (vTmp.x < minX) minX = vTmp.x;
                        if (vTmp.x > maxX) maxX = vTmp.x;
                        if (vTmp.y < minY) minY = vTmp.y;
                        if (vTmp.y > maxY) maxY = vTmp.y;
                        worldPts.push([vTmp.x, vTmp.y]);
                      }
                      const spanX = Math.max(0.001, maxX - minX);
                      const spanY = Math.max(0.001, maxY - minY);
                      const uvArr = new Float32Array(posAttr.count * 2);
                      for (let i = 0; i < posAttr.count; i++) {
                        uvArr[i * 2] = (worldPts[i][0] - minX) / spanX;
                        uvArr[i * 2 + 1] = (worldPts[i][1] - minY) / spanY;
                      }
                      geo.userData._planarUv = new THREE.BufferAttribute(uvArr, 2);
                    }
                    if (geo?.userData._planarUv && geo.getAttribute('uv') !== geo.userData._planarUv) {
                      geo.setAttribute('uv', geo.userData._planarUv);
                    }

                    let tex = texCacheRef.current.get(state.imageUrl);
                    if (!tex) {
                      tex = loader.load(state.imageUrl);
                      tex.colorSpace = THREE.SRGBColorSpace;
                      tex.flipY = true;
                      texCacheRef.current.set(state.imageUrl, tex);
                    }
                    mat.color.set('#ffffff');
                    if (mat.map !== tex) {
                      mat.map = tex;
                      mat.needsUpdate = true;
                    }
                  } else {
                    const geo = child.geometry;
                    if (geo?.userData._origUv && geo.getAttribute('uv') !== geo.userData._origUv) {
                      geo.setAttribute('uv', geo.userData._origUv);
                    }
                    mat.color.set(state.color);
                    if (
                      state.interactType === 'backdrop' &&
                      state.color.toLowerCase() !== state.defaultColor.toLowerCase()
                    ) {
                      // Bypass the dark baked backdrop map so solid color picks show cleanly
                      if (mat.map !== null) {
                        mat.map = null;
                        mat.needsUpdate = true;
                      }
                    } else if (mat.map !== (mat.userData._origMap ?? null)) {
                      mat.map = mat.userData._origMap ?? null;
                      mat.needsUpdate = true;
                    }
                  }
                } else {
                  mat.color.set(state.color);
                }
              }
            }

            // Save original emissive/toneMapped once before Focus Mode overrides
            if (!mat.userData._focusOrig) {
              mat.userData._focusOrig = {
                emissive: mat.emissive.getHex(),
                emissiveIntensity: mat.emissiveIntensity,
                toneMapped: mat.toneMapped,
              };
            }

            const isFocusHighlightable =
              state.interactType !== 'curtains' && state.interactType !== 'floor';

            if (editMode && focusActive && isFocusHighlightable) {
              const targetHex = isSelected ? '#ff6ec7' : isHovered ? '#f472b6' : '#c084fc';
              const targetIntensity = isSelected ? 2.0 : isHovered ? 1.45 : 0.85;
              mat.userData._focusTargetHex = targetHex;
              mat.userData._focusTargetIntensity = targetIntensity;
              mat.userData._focusEnabled = true;
              mat.toneMapped = false;
              mat.needsUpdate = true;
            } else {
              mat.userData._focusEnabled = false;
              const orig = mat.userData._focusOrig as {
                emissive: number;
                emissiveIntensity: number;
                toneMapped: boolean;
              };
              mat.toneMapped = orig.toneMapped;
              // Softbox diffuser glow
              if (state.interactType === 'light' && mat.name.startsWith('MAT_Diffuser_')) {
                mat.emissive.set(state.color);
                mat.emissiveIntensity = state.visible ? Math.min(2.5, state.intensity * 1.1) : 0;
              } else if (editMode && isSelected) {
                mat.emissive.set('#7a828e');
                mat.emissiveIntensity = 0.16;
              } else {
                mat.emissive.setHex(orig.emissive);
                mat.emissiveIntensity = orig.emissiveIntensity;
              }
              mat.needsUpdate = true;
            }
          }
        }
      });
    }
  }, [items, selectedId, hoveredId, editMode, focusActive]);

  // Smoothly ramp Focus Mode emissive glow in sync with FocusModeRig (~650ms ease-out)
  useFrame((_, delta) => {
    const target = editMode && focusActive ? 1 : 0;
    const prev = focusBlendRef.current;
    if (prev === target) return;
    const dt = Math.min(delta, 0.05);
    let next = THREE.MathUtils.damp(prev, target, 4.5, dt);
    if (Math.abs(next - target) < 0.002) next = target;
    focusBlendRef.current = next;

    for (const rootObj of rootMapRef.current.values()) {
      rootObj.traverse((child) => {
        if (!(child instanceof THREE.Mesh) || !child.material) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of mats) {
          if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
          if (!mat.userData._focusEnabled) continue;
          mat.emissive.set(mat.userData._focusTargetHex as string);
          mat.emissiveIntensity = (mat.userData._focusTargetIntensity as number) * next;
        }
      });
    }
  });

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      const target = findInteractableRoot(e.object);
      if (!target) return;
      e.stopPropagation();
      if (useGymStore.getState().walkMode) return;
      if (!useStudioRigStore.getState().editMode) return;
      selectItem(target.name);
    },
    [selectItem],
  );

  const handlePointerOver = useCallback((e: ThreeEvent<PointerEvent>) => {
    if (!useStudioRigStore.getState().editMode) return;
    const target = findInteractableRoot(e.object);
    if (!target) return;
    e.stopPropagation();
    setHoveredId(target.name);
  }, []);

  const handlePointerOut = useCallback((e: ThreeEvent<PointerEvent>) => {
    if (!useStudioRigStore.getState().editMode) return;
    const target = findInteractableRoot(e.object);
    if (!target) return;
    e.stopPropagation();
    setHoveredId((cur) => (cur === target.name ? null : cur));
  }, []);

  const floorReflection = useCharacter((s) => s.postFxParams.floorReflection);
  const floorState = items['PROP_Floor'];
  const floorVisible = floorState ? floorState.visible : true;
  const floorRoughness = floorState ? floorState.roughness : 0.55;
  const floorColor = floorState ? floorState.color : '#8a8d94';
  const reflectionStrength = Math.max(0, (1 - floorRoughness) * 1.6 * floorReflection);

  // Keep Photo Studio stationary when RoomCharacterController drives LYRA directly
  return (
    <group ref={studioGroupRef} name="StudioRigStage">
      <primitive
        object={cloned}
        position={[0, FLOOR_Y, 0]}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      />
      {editMode &&
        focusActive &&
        focusMarkers.map((m) => {
          const state = items[m.id];
          const isSelected = selectedId === m.id;
          const isHovered = hoveredId === m.id;
          const badge =
            state?.interactType === 'light'
              ? state.visible
                ? `${Math.round(state.intensity * 100)}%`
                : 'OFF'
              : state?.visible === false
                ? 'HIDDEN'
                : m.interactType.toUpperCase();
          const isVisible = state?.visible !== false;
          return (
            <Html key={m.id} position={m.pos} center zIndexRange={[20, 0]}>
              <div
                onMouseEnter={() => setHoveredId(m.id)}
                onMouseLeave={() => setHoveredId((cur) => (cur === m.id ? null : cur))}
                className={`pointer-events-auto flex items-center gap-1 whitespace-nowrap rounded-sm border px-1.5 py-1 font-mono text-[10px] tracking-wider shadow-lg backdrop-blur-md transition-all ${
                  isSelected
                    ? 'border-[#ff6ec7] bg-[#1a1324]/90 text-white shadow-[0_0_12px_rgba(255,110,199,0.55)]'
                    : isHovered
                      ? 'border-[#f472b6]/80 bg-[#181422]/85 text-white'
                      : 'border-[#c084fc]/50 bg-[#121218]/75 text-[#e6e0f8]'
                } ${!isVisible ? 'opacity-55' : ''}`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectItem(m.id);
                  }}
                  className="flex items-center gap-1.5 px-0.5 text-left"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isSelected ? 'bg-[#ff6ec7]' : isHovered ? 'bg-[#f472b6]' : 'bg-[#c084fc]'
                    }`}
                  />
                  <span className="font-medium">{m.label}</span>
                  <span className="text-[9px] text-[#c084fc]/80">{badge}</span>
                </button>
                <button
                  type="button"
                  title={isVisible ? 'Hide prop' : 'Show prop'}
                  aria-label={isVisible ? `Hide ${m.label}` : `Show ${m.label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleVisible(m.id);
                  }}
                  className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-xs text-[#c084fc] hover:bg-white/10 hover:text-white"
                >
                  {isVisible ? (
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current stroke-[1.7]" aria-hidden>
                      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current stroke-[1.7]" aria-hidden>
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-6.5 0-10-8-10-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <path d="M1 1l22 22" strokeLinecap="round" />
                    </svg>
                  )}
                </button>
              </div>
            </Html>
          );
        })}
      {floorVisible && reflectionStrength > 0.02 && (
        <mesh
          name="StudioFloorReflector"
          position={[0, FLOOR_Y + 0.002, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[14, 14]} />
          <MeshReflectorMaterial
            mirror={0.65}
            blur={[300, 100]}
            resolution={512}
            mixBlur={1}
            mixStrength={reflectionStrength}
            roughness={floorRoughness}
            depthScale={0.8}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.4}
            color={floorColor}
            metalness={0.15}
            transparent
            opacity={0.45}
          />
        </mesh>
      )}
    </group>
  );
}

function findStationOrDoor(obj: THREE.Object3D | null): { type: 'station'; id: string } | { type: 'door' } | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.name === 'PROP_Door' || cur.userData?.doorHinge) return { type: 'door' };
    if (typeof cur.userData?.stationId === 'string') return { type: 'station', id: cur.userData.stationId };
    cur = cur.parent;
  }
  return null;
}

const STATION_ORDER = ['door_spawn', 'workout', 'treadmill', 'bike', 'yoga_mat', 'dumbbells'];

const STATION_POSE_MAP: Record<string, string> = {
  door_spawn: 'idle',
  workout: 'workout1',
  treadmill: 'run',
  bike: 'idle',
  yoga_mat: 'workout_crouch1',
  dumbbells: 'workout2',
};

/** Roaming Yuka-steered Gym Trainer NPC; clicking opens Inkjs DialogueOverlay. */
function GymTrainerNpc() {
  const npcRef = useRef<THREE.Group>(null);
  const manager = useMemo(() => createGymNpcManager(), []);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hovered]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    manager.update(dt);
    const t = manager.getNpcTransform('trainer_01');
    if (t && npcRef.current) {
      npcRef.current.position.set(t.position[0], t.position[1], t.position[2]);
      npcRef.current.rotation.y = t.rotationY;
    }
  });

  return (
    <group
      ref={npcRef}
      name="NPC_GymTrainer"
      onClick={(e) => {
        e.stopPropagation();
        audioManager.playSfx('ui_click');
        useDialogueStore.getState().startDialogue('Gym Trainer');
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* Stylized trainer beacon + silhouette */}
      <mesh position={[0, 0.9, 0]} castShadow>
        <capsuleGeometry args={[0.18, 0.95, 8, 16]} />
        <meshStandardMaterial
          color={hovered ? '#eac87f' : '#2c2e38'}
          emissive={hovered ? '#dfba73' : '#181a22'}
          emissiveIntensity={hovered ? 0.45 : 0.15}
          roughness={0.45}
          metalness={0.25}
        />
      </mesh>
      <mesh position={[0, 1.62, 0]} castShadow>
        <sphereGeometry args={[0.14, 16, 16]} />
        <meshStandardMaterial color={hovered ? '#f5dca4' : '#d6b69e'} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.24, 0.31, 24]} />
        <meshBasicMaterial color="#dfba73" transparent opacity={hovered ? 0.9 : 0.45} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function GymStage() {
  const { scene: gym } = useGLTF(GYM_STAGE_URL);
  const cloned = useMemo(() => gym.clone(true), [gym]);
  const registerStations = useGymStore((s) => s.registerStations);
  const setActiveStation = useGymStore((s) => s.setActiveStation);
  const toggleDoor = useGymStore((s) => s.toggleDoor);

  const stageGroupRef = useRef<THREE.Group>(null);
  const doorRef = useRef<THREE.Object3D | null>(null);
  const walkPosRef = useRef<[number, number, number]>([0, 0, 0]);
  const lastWalkPosRef = useRef<[number, number, number]>([0, 0, 0]);
  const walkMode = useGymStore((s) => s.walkMode);
  const [hovered, setHovered] = useState(false);

  useGymAudio(true);

  // Auto-play matching workout animation when selecting a gym station
  useEffect(() => {
    return useGymStore.subscribe(
      (s) => s.activeStationId,
      (stationId) => {
        const animId = STATION_POSE_MAP[stationId];
        if (!animId) return;
        const char = useCharacter.getState();
        if (animId === 'idle' || animId === 'run' || animId === 'walk') {
          applyLocomotionAnim(animId);
        } else {
          char.setAnimationId(animId);
          char.setAnimationPlaying(true);
        }
      },
    );
  }, []);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hovered]);

  useEffect(() => {
    cloned.updateMatrixWorld(true);
    const found: GymStation[] = [];
    const seen = new Set<string>();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');

    cloned.traverse((o) => {
      if (o instanceof THREE.Light) {
        o.visible = false;
      }
      if (o.name === 'PROP_Door' || o.userData?.doorHinge) {
        doorRef.current = o;
      }
      if (o.userData?.interactType === 'station' && typeof o.userData.stationId === 'string') {
        const id = o.userData.stationId;
        if (seen.has(id)) return;
        seen.add(id);
        o.getWorldPosition(pos);
        cloned.worldToLocal(pos);
        o.getWorldQuaternion(quat);
        euler.setFromQuaternion(quat, 'YXZ');
        found.push({
          id,
          label: typeof o.userData.label === 'string' ? o.userData.label : o.name,
          position: [pos.x, pos.y, pos.z],
          rotationY: euler.y,
        });
      }
    });

    found.sort((a, b) => {
      const ia = STATION_ORDER.indexOf(a.id);
      const ib = STATION_ORDER.indexOf(b.id);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    registerStations(found);
    // Gym has no Backdrop prop; reuse the door-spawn station as its Customize anchor.
    const doorSpawn = found.find((s) => s.id === 'door_spawn');
    sceneTransient.interactPoint = doorSpawn ? [doorSpawn.position[0], doorSpawn.position[2]] : null;
  }, [cloned, registerStations]);

  // Publish the gym mesh root for RoomCameraRig's wall-clip avoidance (colliderMeshes).
  useEffect(() => {
    sceneTransient.roomColliderRoot = stageGroupRef.current;
    return () => {
      sceneTransient.roomColliderRoot = null;
    };
  }, [cloned]);

  // Smoothly glide the gym so the active equipment anchor (or live WASD walk position)
  // sits under LYRA at (0, FLOOR_Y, 0), and animate PROP_Door open/closed with zero React re-renders.
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const k = 1 - Math.exp(-8 * dt);
    const { doorOpen, stations, activeStationId, walkMode: walking } = useGymStore.getState();

    if (doorRef.current) {
      const targetAngle = doorOpen ? THREE.MathUtils.degToRad(65) : 0;
      doorRef.current.rotation.y = THREE.MathUtils.lerp(doorRef.current.rotation.y, targetAngle, k);
      sceneTransient.doorAngleRad = doorRef.current.rotation.y;
    }

    if (stageGroupRef.current && !walking) {
      const activeStation = stations.find((s) => s.id === activeStationId) ?? stations[0];
      if (activeStation) {
        const tx = -activeStation.position[0];
        const ty = FLOOR_Y - activeStation.position[1];
        const tz = -activeStation.position[2];
        stageGroupRef.current.position.x = THREE.MathUtils.lerp(stageGroupRef.current.position.x, tx, k);
        stageGroupRef.current.position.y = THREE.MathUtils.lerp(stageGroupRef.current.position.y, ty, k);
        stageGroupRef.current.position.z = THREE.MathUtils.lerp(stageGroupRef.current.position.z, tz, k);
      }
      sceneTransient.stageOffset[0] = stageGroupRef.current.position.x;
      sceneTransient.stageOffset[1] = stageGroupRef.current.position.y;
      sceneTransient.stageOffset[2] = stageGroupRef.current.position.z;
    }
  });

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      const hit = findStationOrDoor(e.object);
      if (!hit) return;
      e.stopPropagation();
      if (hit.type === 'door') {
        toggleDoor();
      } else {
        setActiveStation(hit.id);
      }
    },
    [setActiveStation, toggleDoor],
  );

  const handlePointerMove = useCallback((e: ThreeEvent<PointerEvent>) => {
    const hit = findStationOrDoor(e.object);
    setHovered(Boolean(hit));
  }, []);

  const handlePointerOut = useCallback(() => setHovered(false), []);

  return (
    <GymPhysics enabled={false}>
      <GymStaticColliders floorY={FLOOR_Y} />
      <group
        ref={stageGroupRef}
        name="GymStage"
        position={[0, FLOOR_Y, 0]}
        onClick={handleClick}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
      >
        <primitive object={cloned} />
        <GymTrainerNpc />
      </group>
    </GymPhysics>
  );
}

function SnowberryHallStage() {
  const { scene: hall } = useGLTF(SNOWBERRY_STAGE_URL);
  const { cloned, clonedMaterials, focusTargets } = useMemo(() => {
    const c = hall.clone(true);
    const mats: THREE.Material[] = [];
    const targets: FocusHighlightTarget[] = [];
    const seen = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
    c.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.material) return;
      if (!/^(PROP_|Station_|Anchor_)/.test(o.name)) return;
      const isStation = o.name.startsWith('Station_') || o.name.startsWith('Anchor_');
      const cloneAndTrack = (m: THREE.Material): THREE.Material => {
        if (!(m instanceof THREE.MeshStandardMaterial)) return m;
        let clonedMat = seen.get(m);
        if (!clonedMat) {
          clonedMat = m.clone();
          seen.set(m, clonedMat);
          mats.push(clonedMat);
          targets.push({
            mat: clonedMat,
            origEmissive: clonedMat.emissive.clone(),
            origIntensity: clonedMat.emissiveIntensity,
            targetColor: new THREE.Color(isStation ? '#ff6ec7' : '#c084fc'),
            targetIntensity: isStation ? 1.8 : 1.05,
          });
        }
        return clonedMat;
      };
      o.material = Array.isArray(o.material) ? o.material.map(cloneAndTrack) : cloneAndTrack(o.material);
    });
    return { cloned: c, clonedMaterials: mats, focusTargets: targets };
  }, [hall]);
  const stageGroupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    return () => {
      for (const m of clonedMaterials) m.dispose();
    };
  }, [clonedMaterials]);

  useWalkFocusHighlights(focusTargets);

  useEffect(() => {
    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3();
    cloned.traverse((o) => {
      if (o instanceof THREE.Light) {
        o.visible = false;
      }
    });
    box.setFromObject(cloned);
    if (!box.isEmpty()) {
      const margin = 0.6;
      sceneTransient.walkBounds = {
        minX: box.min.x + margin,
        maxX: box.max.x - margin,
        minZ: box.min.z + margin,
        maxZ: box.max.z - margin,
      };
    }
    sceneTransient.walkObstacles = [];
    sceneTransient.interactPoint = null;
    sceneTransient.roomColliderRoot = stageGroupRef.current;
    return () => {
      sceneTransient.roomColliderRoot = null;
      sceneTransient.walkBounds = null;
      sceneTransient.walkObstacles = [];
    };
  }, [cloned]);

  // Floor surface at spawn (0, -0.95) sits at +0.054m in the exported GLB.
  return (
    <group ref={stageGroupRef} name="SnowberryHallStage" position={[0, FLOOR_Y - 0.054, 0]}>
      <primitive object={cloned} />
    </group>
  );
}

interface LoftAtlasEntry {
  id: string;
  file: string;
  intensityScale?: number;
  meshes: string[];
}

interface LoftManifest {
  roomBounds?: { min: [number, number, number]; max: [number, number, number] };
  sun?: { direction: [number, number, number]; colorHex?: string };
  lightmaps?: {
    shell?: { file: string; intensityScale: number; meshes: string[] };
    props?: { file: string; intensityScale: number; meshes: string[] };
    atlases?: LoftAtlasEntry[];
  };
  aoMaps?: {
    shell?: { file: string; recommendedIntensity: number; meshes: string[] };
    props?: { file: string; recommendedIntensity: number; meshes: string[] };
    atlases?: LoftAtlasEntry[];
  };
  colliders?: Array<{ id?: string; name?: string; min: [number, number, number]; max: [number, number, number] }>;
  walkSurfaces?: import('@/lib/sceneStore').WalkSurfaces;
}

function loadLinearUv1Tex(url: string): THREE.Texture {
  const tex = sharedTextureLoader.load(url);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.channel = 1;
  tex.needsUpdate = true;
  return tex;
}

interface FocusHighlightTarget {
  mat: THREE.MeshStandardMaterial;
  origEmissive: THREE.Color;
  origIntensity: number;
  targetColor: THREE.Color;
  targetIntensity: number;
}

const LOFT_FOCUS_INTERACT = new Set(['PROP_Backdrop']);
const LOFT_FOCUS_STATIONS = new Set([
  'SM_Gym_Treadmill',
  'SM_Gym_WeightBench',
  'SM_Gym_WorkoutMat',
  'SM_Prop_GamingDesk',
  'SM_Prop_GamingChair',
  'SM_Prop_VanityTable.001',
  'SM_Prop_Bed',
  'SM_Prop_Wardrobe_Unit',
  'SM_Prop_Sofa_Hallie',
  'SM_Prop_Sofa_Moby',
  'SM_Prop_FloorLamp.001',
]);

/** Smoothly ramps emissive uniforms on a pre-collected list of cloned materials during Free Walk Focus Mode.
 *  Zero traversal, zero allocations, and zero material shader recompiles on press/release. */
function useWalkFocusHighlights(targets: FocusHighlightTarget[]) {
  const blendRef = useRef(0);
  useFrame((_, delta) => {
    if (targets.length === 0) return;
    const active = useGymStore.getState().walkMode && useStudioRigStore.getState().focusActive;
    const goal = active ? 1 : 0;
    const prev = blendRef.current;
    if (prev === goal) return;
    const dt = Math.min(delta, 0.05);
    let next = THREE.MathUtils.damp(prev, goal, 4.5, dt);
    if (Math.abs(next - goal) < 0.002) next = goal;
    blendRef.current = next;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (next === 0) {
        t.mat.emissive.copy(t.origEmissive);
        t.mat.emissiveIntensity = t.origIntensity;
      } else {
        t.mat.emissive.copy(t.origEmissive).lerp(t.targetColor, next);
        t.mat.emissiveIntensity = THREE.MathUtils.lerp(t.origIntensity, t.targetIntensity, next);
      }
    }
  });
}

function LoftApartmentStage() {
  const { gl, scene } = useThree();
  const { scene: loft } = useGLTF(LOFT_STAGE_URL);
  const { cloned, clonedMaterials, focusTargets } = useMemo(() => {
    const c = loft.clone(true);
    const mats: THREE.Material[] = [];
    const targets: FocusHighlightTarget[] = [];
    const noShadow = new Set(['Window_Glass', 'SM_Arch_Gym_PartitionGlass', 'SM_Arch_Exterior_Horizon', 'SM_Arch_Cove_LED']);
    c.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material) {
        const isInteract = LOFT_FOCUS_INTERACT.has(o.name);
        const isStation = LOFT_FOCUS_STATIONS.has(o.name);
        const track = (clonedMat: THREE.Material) => {
          mats.push(clonedMat);
          if ((isInteract || isStation) && clonedMat instanceof THREE.MeshStandardMaterial) {
            targets.push({
              mat: clonedMat,
              origEmissive: clonedMat.emissive.clone(),
              origIntensity: clonedMat.emissiveIntensity,
              targetColor: new THREE.Color(isInteract ? '#ff6ec7' : '#c084fc'),
              targetIntensity: isInteract ? 1.8 : 1.05,
            });
          }
        };
        if (Array.isArray(o.material)) {
          const clonedArr = o.material.map((m) => m.clone());
          clonedArr.forEach(track);
          o.material = clonedArr;
        } else {
          const clonedMat = o.material.clone();
          track(clonedMat);
          o.material = clonedMat;
        }
        if (!noShadow.has(o.name)) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      }
    });
    return { cloned: c, clonedMaterials: mats, focusTargets: targets };
  }, [loft]);

  useEffect(() => {
    return () => {
      for (const m of clonedMaterials) m.dispose();
    };
  }, [clonedMaterials]);

  useWalkFocusHighlights(focusTargets);

  const stageGroupRef = useRef<THREE.Group>(null);
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const bakedMapsRef = useRef<Array<{ mat: THREE.MeshStandardMaterial; lmInt: number; aoInt: number }>>([]);
  const bakedLighting = useGraphicsSettings((s) => s.bakedLighting);
  const shadowQuality = useGraphicsSettings((s) => s.shadowQuality);
  const shadowSpec = SHADOW_QUALITY_SPEC[shadowQuality];
  const gradeAmbient = useCharacter((s) => s.grade.ambient);
  const lightingIntensity = useCharacter((s) => s.lighting.intensity);
  const envMode = useCharacter((s) => s.envMode);
  const envIntensity = useCharacter((s) => s.envIntensity);
  const hdrSource = useHdr((s) => s.source);

  // Sync baked Cycles lightmap/AO intensities with the Graphics "Baked Lighting" toggle.
  useEffect(() => {
    for (const entry of bakedMapsRef.current) {
      if (entry.mat.lightMap) entry.mat.lightMapIntensity = bakedLighting ? entry.lmInt : 0;
      if (entry.mat.aoMap) entry.mat.aoMapIntensity = bakedLighting ? entry.aoInt : 0;
      entry.mat.needsUpdate = true;
    }
  }, [bakedLighting]);

  // Sync Loft sun shadow map size & enabled state with Shadow Quality.
  useEffect(() => {
    const sun = sunLightRef.current;
    if (!sun) return;
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
    sun.shadow.mapSize.set(shadowSpec.mapSize, shadowSpec.mapSize);
    sun.shadow.needsUpdate = true;
  }, [shadowSpec.mapSize, shadowSpec.enabled]);

  // Scale room IBL intensity with Ambient Light & Lighting Key Intensity sliders.
  useEffect(() => {
    scene.environmentIntensity = 0.8 * Math.max(0.2, 1 + gradeAmbient / 12) * envIntensity;
  }, [scene, gradeAmbient, envIntensity]);

  // Soft daylight sky background + room-accurate HDR IBL (only when default 'studio' mode & no custom HDRI)
  useEffect(() => {
    let cancelled = false;
    const prevBg = scene.background;
    const prevEnv = scene.environment;
    const prevEnvInt = scene.environmentIntensity;
    scene.background = new THREE.Color('#d8e6f5');

    let envRT: THREE.WebGLRenderTarget | null = null;
    if (envMode === 'studio' && !hdrSource) {
      new HDRLoader().load(
        `${LOFT_BASE_URL}/loft_env_ibl.hdr`,
        (hdrTex) => {
          if (cancelled) {
            hdrTex.dispose();
            return;
          }
          hdrTex.mapping = THREE.EquirectangularReflectionMapping;
          const pmrem = new THREE.PMREMGenerator(gl);
          envRT = pmrem.fromEquirectangular(hdrTex);
          pmrem.dispose();
          hdrTex.dispose();
          scene.environment = envRT.texture;
          const cur = useCharacter.getState();
          scene.environmentIntensity = 0.8 * Math.max(0.2, 1 + cur.grade.ambient / 12) * cur.envIntensity;
        },
        undefined,
        () => {
          // Fallback: keep existing environment if HDR fails to load
        },
      );
    }

    return () => {
      cancelled = true;
      scene.background = prevBg;
      if (envRT && scene.environment === envRT.texture) {
        scene.environment = prevEnv;
      }
      scene.environmentIntensity = prevEnvInt;
      envRT?.dispose();
    };
  }, [gl, scene, envMode, hdrSource]);

  useEffect(() => {
    let cancelled = false;
    const loadedTextures: THREE.Texture[] = [];

    // Default walkable bounds (two-story duplex loft) & Studio Backdrop interact point while manifest loads
    sceneTransient.walkBounds = { minX: -11.65, maxX: 10.15, minZ: -5.65, maxZ: 6.25 };
    sceneTransient.interactPoint = [-9.0, -2.8];
    sceneTransient.roomColliderRoot = stageGroupRef.current;

    fetch(`${LOFT_BASE_URL}/room_manifest.json`)
      .then((r) => (r.ok ? (r.json() as Promise<LoftManifest>) : null))
      .then((manifest) => {
        if (cancelled || !manifest) return;

        if (manifest.roomBounds) {
          const PLAYER_R = 0.35;
          sceneTransient.walkBounds = {
            minX: manifest.roomBounds.min[0] + PLAYER_R,
            maxX: manifest.roomBounds.max[0] - PLAYER_R,
            minZ: manifest.roomBounds.min[2] + PLAYER_R,
            maxZ: manifest.roomBounds.max[2] - PLAYER_R,
          };
        }

        sceneTransient.walkSurfaces = manifest.walkSurfaces ?? null;

        if (manifest.colliders) {
          const PLAYER_R = 0.28;
          sceneTransient.walkObstacles = manifest.colliders
            .filter((c) => !(c.id ?? c.name ?? '').startsWith('SM_Arch_Wall_'))
            .map((c) => ({
              minX: c.min[0] - PLAYER_R,
              maxX: c.max[0] + PLAYER_R,
              minZ: c.min[2] - PLAYER_R,
              maxZ: c.max[2] + PLAYER_R,
              minY: c.min[1],
              maxY: c.max[1],
            }));
        }

        const shellLm = manifest.lightmaps?.shell ?? manifest.lightmaps?.atlases?.find((a) => a.id === 'shell');
        const propsLm = manifest.lightmaps?.props ?? manifest.lightmaps?.atlases?.find((a) => a.id === 'props');
        const shellAo = manifest.aoMaps?.shell ?? manifest.aoMaps?.atlases?.find((a) => a.id === 'shell');
        const propsAo = manifest.aoMaps?.props ?? manifest.aoMaps?.atlases?.find((a) => a.id === 'props');

        const shellSet = new Set(shellLm?.meshes ?? []);
        const propsSet = new Set(propsLm?.meshes ?? []);

        const shellLmTex = shellLm ? loadLinearUv1Tex(`${LOFT_BASE_URL}/${shellLm.file}`) : null;
        const propsLmTex = propsLm ? loadLinearUv1Tex(`${LOFT_BASE_URL}/${propsLm.file}`) : null;
        const shellAoTex = shellAo ? loadLinearUv1Tex(`${LOFT_BASE_URL}/${shellAo.file}`) : null;
        const propsAoTex = propsAo ? loadLinearUv1Tex(`${LOFT_BASE_URL}/${propsAo.file}`) : null;

        for (const t of [shellLmTex, propsLmTex, shellAoTex, propsAoTex]) {
          if (t) loadedTextures.push(t);
        }

        const trackedBaked: Array<{ mat: THREE.MeshStandardMaterial; lmInt: number; aoInt: number }> = [];
        const bakedOn = useGraphicsSettings.getState().bakedLighting;
        cloned.traverse((o) => {
          if (!(o instanceof THREE.Mesh) || !o.material) return;
          if (!o.geometry?.getAttribute('uv1')) return;
          const isShell = shellSet.has(o.name);
          const isProp = propsSet.has(o.name);
          if (!isShell && !isProp) return;

          const lmTex = isShell ? shellLmTex : propsLmTex;
          const lmInt = isShell ? (shellLm?.intensityScale ?? 1) * 0.55 : (propsLm?.intensityScale ?? 1) * 0.55;
          const aoTex = isShell ? shellAoTex : propsAoTex;
          const aoInt = isShell ? 1.0 : 0.95;

          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const mat of mats) {
            if (mat instanceof THREE.MeshStandardMaterial) {
              if (lmTex) {
                mat.lightMap = lmTex;
                mat.lightMapIntensity = bakedOn ? lmInt : 0;
              }
              if (aoTex) {
                mat.aoMap = aoTex;
                mat.aoMapIntensity = bakedOn ? aoInt : 0;
              }
              if (lmTex || aoTex) trackedBaked.push({ mat, lmInt, aoInt });
              mat.needsUpdate = true;
            }
          }
        });
        bakedMapsRef.current = trackedBaked;
      })
      .catch(() => {
        // Manifest optional fallback already set above
      });

    return () => {
      cancelled = true;
      bakedMapsRef.current = [];
      for (const t of loadedTextures) t.dispose();
      sceneTransient.roomColliderRoot = null;
      sceneTransient.walkBounds = null;
      sceneTransient.walkObstacles = [];
      sceneTransient.walkSurfaces = null;
    };
  }, [cloned]);

  return (
    <group ref={stageGroupRef} name="LoftApartmentStage" position={[0, FLOOR_Y, 0]}>
      <primitive object={cloned} />
      <hemisphereLight args={['#e8f0ff', '#d8c8b4', 0.65 * Math.max(0.2, 1 + gradeAmbient / 10)]} />
      <directionalLight
        ref={sunLightRef}
        position={[-4.4, 4.1, 8.0]}
        intensity={1.35 * lightingIntensity}
        color="#ffe4c4"
        castShadow={shadowSpec.enabled}
        shadow-mapSize={[shadowSpec.mapSize, shadowSpec.mapSize]}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-camera-near={0.5}
        shadow-camera-far={24}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-radius={4}
      />
    </group>
  );
}

function ProceduralBedroomStage() {
  const { gl, scene } = useThree();
  const stageGroupRef = useRef<THREE.Group>(null);
  const bakedLighting = useGraphicsSettings((s) => s.bakedLighting);
  const shadowQuality = useGraphicsSettings((s) => s.shadowQuality);
  const shadowSpec = SHADOW_QUALITY_SPEC[shadowQuality];

  const { rootGroup, materials, geometries, emptyLightmap } = useMemo(() => {
    const emptyLm = createEmptyLightmap();
    const mats = createBedroomMaterials(emptyLm, gl.capabilities.getMaxAnisotropy());
    const data = buildBedroomData(512);
    const grpRoot = new THREE.Group();
    grpRoot.name = 'ProceduralBedroomMeshes';
    const geos: THREE.BufferGeometry[] = [];
    for (const grp of data.groups) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(grp.positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(grp.normals, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(grp.uv0, 2));
      geo.setAttribute('uv1', new THREE.BufferAttribute(grp.uv1, 2));
      geo.computeBoundingSphere();
      geos.push(geo);
      const mesh = new THREE.Mesh(geo, mats.map[grp.material]);
      mesh.name = grp.material;
      mesh.castShadow = grp.castShadow;
      mesh.receiveShadow = grp.receiveShadow;
      grpRoot.add(mesh);
    }
    return { rootGroup: grpRoot, materials: mats, geometries: geos, emptyLightmap: emptyLm };
  }, [gl]);

  // Dispose procedural geometries & materials cleanly on unmount
  useEffect(() => {
    return () => {
      for (const g of geometries) g.dispose();
      materials.dispose();
      emptyLightmap.dispose();
    };
  }, [geometries, materials, emptyLightmap]);

  // Load Rust path-traced RGBE lightmap, indoor PMREM environment & set walkable bounds
  useEffect(() => {
    let cancelled = false;
    let bakedTex: THREE.DataTexture | null = null;
    const prevBg = scene.background;
    const prevEnv = scene.environment;
    const prevEnvInt = scene.environmentIntensity;
    scene.background = new THREE.Color(0x090b10);

    // Lightweight indoor PMREM env (warm overhead/bedside/desk + cool evening window)
    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x141720);
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const panelMats: THREE.MeshBasicMaterial[] = [];
    const addPanel = (hex: number, intensity: number, pos: [number, number, number], scl: [number, number, number]) => {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(intensity) });
      const mesh = new THREE.Mesh(boxGeo, m);
      mesh.position.set(...pos);
      mesh.scale.set(...scl);
      envScene.add(mesh);
      panelMats.push(m);
    };
    addPanel(0xffe6c4, 1.8, [0, 3.0, 0], [1.6, 0.05, 1.6]);      // warm overhead
    addPanel(0xffb56b, 2.4, [-2.2, 1.1, -2.0], [0.7, 0.7, 0.7]); // bedside lamp
    addPanel(0xffd8a8, 1.5, [2.2, 1.3, 0.1], [0.6, 0.6, 0.6]);   // desk lamp
    addPanel(0x7fb0eb, 1.2, [-3.0, 1.7, 0.0], [0.05, 1.8, 2.0]); // cool evening window
    addPanel(0x3a322c, 0.6, [0, -2.5, 0], [6, 0.05, 6]);         // warm floor bounce
    const envRT = pmrem.fromScene(envScene, 0.05);
    boxGeo.dispose();
    for (const m of panelMats) m.dispose();
    pmrem.dispose();
    scene.environment = envRT.texture;
    scene.environmentIntensity = 1.0;

    const hw = BEDROOM_ROOM.width * 0.5 - 0.45;
    const hd = BEDROOM_ROOM.depth * 0.5 - 0.45;
    sceneTransient.walkBounds = { minX: -hw, maxX: hw, minZ: -hd, maxZ: hd };
    sceneTransient.walkObstacles = [];
    sceneTransient.walkSurfaces = null;
    sceneTransient.interactPoint = null;
    sceneTransient.roomColliderRoot = stageGroupRef.current;

    loadBakedLightmap('/assets/stage/procedural_bedroom/lightmap.bin')
      .then((tex) => {
        if (cancelled) {
          tex?.dispose();
          return;
        }
        if (tex) {
          bakedTex = tex;
          const giOn = useGraphicsSettings.getState().bakedLighting;
          for (const m of materials.lightmapped) {
            m.lightMap = tex;
            m.lightMapIntensity = giOn ? 1.0 : 0;
            m.needsUpdate = true;
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      scene.background = prevBg;
      if (scene.environment === envRT.texture) scene.environment = prevEnv;
      scene.environmentIntensity = prevEnvInt;
      envRT.dispose();
      bakedTex?.dispose();
      sceneTransient.roomColliderRoot = null;
      sceneTransient.walkBounds = null;
      sceneTransient.walkObstacles = [];
    };
  }, [gl, scene, materials]);

  // Sync baked GI toggle
  useEffect(() => {
    for (const m of materials.lightmapped) {
      if (m.lightMap) {
        m.lightMapIntensity = bakedLighting ? 1.0 : 0;
        m.needsUpdate = true;
      }
    }
  }, [bakedLighting, materials]);

  return (
    <group ref={stageGroupRef} name="ProceduralBedroomStage" position={[0, FLOOR_Y, 0]}>
      <primitive object={rootGroup} />
      <pointLight
        color="#ffe1b5"
        intensity={6.2}
        distance={7.2}
        decay={2}
        position={[0, BEDROOM_ROOM.height - 0.14, 0]}
        castShadow={shadowSpec.enabled}
        shadow-mapSize={[shadowSpec.mapSize, shadowSpec.mapSize]}
        shadow-bias={-0.0007}
        shadow-normalBias={0.025}
      />
      <pointLight color="#ffad58" intensity={3.4} distance={4.6} decay={2} position={[-1.8, 0.85, -1.74]} />
      <pointLight color="#ffd09a" intensity={1.85} distance={3.2} decay={2} position={[1.94, 1.04, 0.04]} />
      <pointLight color="#78aee8" intensity={0.42} distance={2.2} decay={2} position={[1.94, 1.04, -0.46]} />
    </group>
  );
}

/**
 * Blender 5.3 Material Preview (`studio.exr`) look-alike stage for `/test`:
 * - Clean neutral-grey Blender viewport background (`#3d3d3d`) + subtle floor grid
 * - High-dynamic-range 360° studio softbox PMREM dome (overhead softbox, warm
 *   front-right key panel, cool front-left fill panel, crisp rear rim strip,
 *   neutral dark floor bounce) driving 100% of skin/hair/cloth shading.
 */
function BlenderMaterialPreviewStage() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const prevBg = scene.background;
    const prevEnv = scene.environment;
    const prevEnvInt = scene.environmentIntensity;

    scene.background = new THREE.Color('#3d3d3d');

    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#8c9098');

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const panelMats: THREE.MeshBasicMaterial[] = [];
    const addPanel = (
      hex: number,
      intensity: number,
      pos: [number, number, number],
      scl: [number, number, number],
      rot?: [number, number, number],
    ) => {
      const m = new THREE.MeshBasicMaterial({
        color: new THREE.Color(hex).multiplyScalar(intensity),
      });
      const mesh = new THREE.Mesh(boxGeo, m);
      mesh.position.set(...pos);
      mesh.scale.set(...scl);
      if (rot) mesh.rotation.set(...rot);
      envScene.add(mesh);
      panelMats.push(m);
    };

    // Blender studio.exr-inspired 360° softbox dome (full bright diffuse irradiance + crisp speculars)
    addPanel(0xfffaf4, 4.2, [0, 4.0, 0.5], [4.6, 0.05, 4.6]);                         // broad overhead softbox
    addPanel(0xfff6ee, 5.5, [3.2, 1.8, 2.8], [2.8, 3.0, 0.05], [0, -0.7, 0]);         // warm-neutral front-right key
    addPanel(0xe6f0ff, 3.2, [-3.4, 1.4, 2.2], [2.8, 2.6, 0.05], [0, 0.85, 0]);        // soft cool front-left fill
    addPanel(0xffffff, 4.0, [-1.4, 2.2, -3.5], [3.4, 1.8, 0.05], [0, 0.35, 0]);       // rear hair/shoulder rim strip
    addPanel(0xfff4e8, 2.4, [1.8, 2.0, -3.2], [2.4, 1.6, 0.05], [0, -0.45, 0]);       // secondary right rim
    addPanel(0x9a9da4, 1.8, [0, -3.0, 0], [10, 0.05, 10]);                            // bright neutral grey studio bounce

    const envRT = pmrem.fromScene(envScene, 0.035);
    boxGeo.dispose();
    for (const m of panelMats) m.dispose();
    pmrem.dispose();

    scene.environment = envRT.texture;
    scene.environmentIntensity = 1.65;

    return () => {
      scene.background = prevBg;
      if (scene.environment === envRT.texture) scene.environment = prevEnv;
      scene.environmentIntensity = prevEnvInt;
      envRT.dispose();
    };
  }, [gl, scene]);

  return (
    <group name="BlenderMaterialPreviewStage" position={[0, FLOOR_Y, 0]}>
      <color attach="background" args={['#3d3d3d']} />
      <hemisphereLight args={['#fffaf6', '#b8bcc4', 0.85]} />
      <gridHelper args={[24, 24, '#565656', '#484848']} position={[0, 0.001, 0]} />
    </group>
  );
}

export function BackgroundStage({ mode }: BackgroundStageProps) {
  const { scene } = useThree();

  useEffect(() => {
    scene.fog = null;
    if (mode !== 'blender-preview') {
      scene.background = null;
    }
    return () => {
      scene.background = null;
    };
  }, [scene, mode]);

  return (
    <Suspense fallback={<StudioPool />}>
      {mode === 'snowberry-hall' ? (
        <SnowberryHallStage />
      ) : mode === 'bedroom' ? (
        <ProceduralBedroomStage />
      ) : mode === 'blender-preview' ? (
        <BlenderMaterialPreviewStage />
      ) : (
        <LoftApartmentStage />
      )}
    </Suspense>
  );
}

useGLTF.preload(LOFT_STAGE_URL);
