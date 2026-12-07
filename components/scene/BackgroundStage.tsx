'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF, MeshReflectorMaterial } from '@react-three/drei';
import type { BackgroundMode } from '@/lib/backgrounds';
import {
  useStudioRigStore,
  type StudioInteractType,
  type StudioItemState,
} from '@/lib/studioRigStore';

const STUDIO_RIG_URL = '/assets/stage/studio.glb';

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

  const items = useStudioRigStore((s) => s.items);
  const selectedId = useStudioRigStore((s) => s.selectedId);
  const registerItems = useStudioRigStore((s) => s.registerItems);
  const selectItem = useStudioRigStore((s) => s.selectItem);

  const rootMapRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const texCacheRef = useRef<Map<string, THREE.Texture>>(new Map());

  // 1. Discover interactable roots from glTF userData
  useEffect(() => {
    const map = new Map<string, THREE.Object3D>();
    const discovered: StudioItemState[] = [];
    cloned.traverse((o) => {
      const t = o.userData?.interactType;
      if (typeof t === 'string' && INTERACT_TYPES.has(t)) {
        map.set(o.name, o);
        const interactType = t as StudioInteractType;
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
  }, [cloned, registerItems]);

  // 2. Apply live visibility, light emitter params, surface colors/textures, and selection highlight
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    for (const [id, rootObj] of rootMapRef.current.entries()) {
      const state = items[id];
      if (!state) continue;
      rootObj.visible = state.visible;
      const isSelected = selectedId === id;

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
              mat.color.set(state.color);
              mat.roughness = state.roughness;
              if (state.supportsImage) {
                if (state.imageUrl) {
                  let tex = texCacheRef.current.get(state.imageUrl);
                  if (!tex) {
                    tex = loader.load(state.imageUrl);
                    tex.colorSpace = THREE.SRGBColorSpace;
                    tex.flipY = false;
                    texCacheRef.current.set(state.imageUrl, tex);
                  }
                  if (mat.map !== tex) {
                    mat.map = tex;
                    mat.needsUpdate = true;
                  }
                } else if (mat.map && mat.userData._customImageApplied) {
                  mat.map = mat.userData._origMap ?? null;
                  mat.userData._customImageApplied = false;
                  mat.needsUpdate = true;
                }
                if (state.imageUrl && !mat.userData._customImageApplied) {
                  mat.userData._origMap = mat.map;
                  mat.userData._customImageApplied = true;
                }
              }
            }

            // Softbox diffuser glow
            if (state.interactType === 'light' && mat.name.startsWith('MAT_Diffuser_')) {
              mat.emissive.set(state.color);
              mat.emissiveIntensity = state.visible ? Math.min(2.5, state.intensity * 1.1) : 0;
            } else {
              // Subtle smoke-grey highlight when selected
              mat.emissive.set(isSelected ? '#7a828e' : '#000000');
              mat.emissiveIntensity = isSelected ? 0.16 : 0;
            }
          }
        }
      });
    }
  }, [items, selectedId]);

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      const target = findInteractableRoot(e.object);
      if (!target) return;
      e.stopPropagation();
      if (!useStudioRigStore.getState().editMode) return;
      selectItem(target.name);
    },
    [selectItem],
  );

  const floorState = items['PROP_Floor'];
  const floorVisible = floorState ? floorState.visible : true;
  const floorRoughness = floorState ? floorState.roughness : 0.55;
  const floorColor = floorState ? floorState.color : '#8a8d94';
  const reflectionStrength = Math.max(0, (1 - floorRoughness) * 1.6);

  return (
    <group>
      <primitive object={cloned} position={[0, FLOOR_Y, 0]} onClick={handleClick} />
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

export function BackgroundStage(_props: BackgroundStageProps) {
  const { scene } = useThree();

  useEffect(() => {
    scene.fog = null;
    scene.background = null;
    return () => {
      scene.background = null;
    };
  }, [scene]);

  return (
    <Suspense fallback={<StudioPool />}>
      <StudioRigStage />
    </Suspense>
  );
}

useGLTF.preload(STUDIO_RIG_URL);
