'use client';

import { useEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { EYE_LIMITS, eyePatternUrl, reikoAlbedoUrl, type EyeSettings } from '@/lib/eye/settings';
import { loadSharedEyeCubemap } from '@/lib/eye/cubemap';

const _invRigMat = new THREE.Matrix4();
const _localCam = new THREE.Vector3();
const MAX_PITCH_RAD = THREE.MathUtils.degToRad(EYE_LIMITS.gazePitch[1]);
const MAX_YAW_RAD = THREE.MathUtils.degToRad(EYE_LIMITS.gazeYaw[1]);
const BREAKAWAY_START_RAD = THREE.MathUtils.degToRad(45);
const BREAKAWAY_END_RAD = THREE.MathUtils.degToRad(60);
const MAX_VERGENCE_RAD = THREE.MathUtils.degToRad(1.5);

export const GLB_EYE_URLS = {
  reiko: '/assets/eyes/eyes_reiko.glb',
  davlet: '/assets/eyes/eyes_davlet.glb',
} as const;

const REIKO_BUMP_URL = '/assets/eyes/reiko/g8f-eye-bump.webp';

/** Shared across every effect run so THREE.Cache (lib/threeCache.ts) is
 *  actually hit instead of each run paying its own decode. */
const sharedTextureLoader = new THREE.TextureLoader();

/** Blender-baked Lost Judgment eye maps (scripts/build_reiko_eye_textures.cjs). */
const REIKO_EYE_MAPS = {
  albedo: '/assets/eyes/reiko/reiko-eye-albedo.webp',
  normal: '/assets/eyes/reiko/reiko-eye-normal.webp',
  roughness: '/assets/eyes/reiko/reiko-eye-roughness.webp',
  specular: '/assets/eyes/reiko/reiko-eye-specular.webp',
  lightmap: '/assets/eyes/reiko/reiko-eye-lightmap.webp',
} as const;

export interface EyeSocketTransform {
  /** Absolute live sphere centre in `rig.root` head-space (or null to keep GLB rest origin). */
  center: [number, number, number] | null;
  scale: number;
}

export interface GlbEyePartProps {
  rigRoot: THREE.Object3D | null | undefined;
  eye: EyeSettings;
  socketL: EyeSocketTransform;
  socketR: EyeSocketTransform;
  onCorneaGeometry?: (geo: THREE.BufferGeometry | null) => void;
  onDirty?: () => void;
}

interface SideIrisUniforms {
  uIrisScale: { value: number };
  uPupilScale: { value: number };
  uIrisTint: { value: THREE.Color };
}

/**
 * Renders either the Reiko G8F 4-part eyeball rig (`eyes_reiko.glb`) or the
 * Davlet photorealistic eyeball rig (`eyes_davlet.glb`), portaled into `rig.root`.
 */
export function GlbEyePart({
  rigRoot,
  eye,
  socketL,
  socketR,
  onCorneaGeometry,
  onDirty,
}: GlbEyePartProps) {
  const isReiko = eye.eyeModel === 'reiko';
  const glbUrl = isReiko ? GLB_EYE_URLS.reiko : GLB_EYE_URLS.davlet;
  const { scene } = useGLTF(glbUrl);

  const irisUniformsL = useMemo<SideIrisUniforms>(
    () => ({
      uIrisScale: { value: 0.78 },
      uPupilScale: { value: 1.0 },
      uIrisTint: { value: new THREE.Color('#ffffff') },
    }),
    [],
  );
  const irisUniformsR = useMemo<SideIrisUniforms>(
    () => ({
      uIrisScale: { value: 0.78 },
      uPupilScale: { value: 1.0 },
      uIrisTint: { value: new THREE.Color('#ffffff') },
    }),
    [],
  );

  // Reiko G8F radial iris/pupil warp shader (Irises-1 UV is centered at 0.5, 0.5 with r = 0.1785)
  const makeReikoIrisPatch = useMemo(
    () => (uniforms: SideIrisUniforms) => (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uIrisScale = uniforms.uIrisScale;
      shader.uniforms.uPupilScale = uniforms.uPupilScale;
      shader.fragmentShader = `uniform float uIrisScale;
uniform float uPupilScale;
${shader.fragmentShader}`;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec2 p = (vMapUv - vec2(0.5)) / max(uIrisScale, 0.01);
          float r = length(p);
          float nr = clamp(r / 0.1785, 0.0, 1.0);
          float warpedR = r < 0.1785 ? 0.1785 * pow(nr, max(uPupilScale, 0.1)) : r;
          vec2 irisUv = vec2(0.5) + (r > 1e-5 ? p * (warpedR / r) : vec2(0.0));
          vec4 sampledDiffuseColor = texture2D(map, irisUv);
          diffuseColor *= sampledDiffuseColor;
        #endif`,
      );
    },
    [],
  );

  // Davlet radial iris/pupil warp + limbal-masked tint shader
  const makeDavletIrisPatch = useMemo(
    () => (uniforms: SideIrisUniforms) => (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uIrisScale = uniforms.uIrisScale;
      shader.uniforms.uPupilScale = uniforms.uPupilScale;
      shader.uniforms.uIrisTint = uniforms.uIrisTint;
      shader.fragmentShader = `uniform float uIrisScale;
uniform float uPupilScale;
uniform vec3 uIrisTint;
${shader.fragmentShader}`;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec2 dUv = vMapUv - vec2(0.5);
          float rawR = length(dUv);
          float scaleBlend = smoothstep(0.36, 0.22, rawR);
          float effScale = mix(1.0, max(uIrisScale, 0.01), scaleBlend);
          vec2 p = dUv / effScale;
          float r = length(p);
          float nr = clamp(r / 0.24, 0.0, 1.0);
          float warpedR = r < 0.24 ? 0.24 * pow(nr, max(uPupilScale, 0.1)) : r;
          vec2 irisUv = vec2(0.5) + (r > 1e-5 ? p * (warpedR / r) : vec2(0.0));
          vec4 sampledDiffuseColor = texture2D(map, irisUv);
          float tintMask = smoothstep(0.245, 0.205, r);
          sampledDiffuseColor.rgb *= mix(vec3(1.0), uIrisTint, tintMask);
          diffuseColor *= sampledDiffuseColor;
        #endif`,
      );
    },
    [],
  );

  // Clone scene and build per-model materials matching their exact Blender look
  const rig = useMemo(() => {
    const cloned = scene.clone(true);
    const eyeL = cloned.getObjectByName('Eye_L') ?? null;
    const eyeR = cloned.getObjectByName('Eye_R') ?? null;
    const restPosL = eyeL ? eyeL.position.clone() : new THREE.Vector3(0.030285, 0.03319, 0.0614625);
    const restPosR = eyeR ? eyeR.position.clone() : new THREE.Vector3(-0.030285, 0.03319, 0.0614625);

    let irisMatL: THREE.MeshPhysicalMaterial | null = null;
    let irisMatR: THREE.MeshPhysicalMaterial | null = null;
    const scleraMats: THREE.MeshPhysicalMaterial[] = [];
    const corneaMats: THREE.MeshPhysicalMaterial[] = [];
    const pupilMats: THREE.MeshStandardMaterial[] = [];
    let corneaMeshL: THREE.Mesh | null = null;
    let corneaMeshR: THREE.Mesh | null = null;

    const setupSide = (root: THREE.Object3D | null, isLeft: boolean) => {
      if (!root) return;
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.frustumCulled = false;
        const isCornea = obj.name.toLowerCase().includes('cornea');
        obj.renderOrder = isCornea ? 3 : 2;
        obj.castShadow = false;

        if (isCornea) {
          if (isLeft) corneaMeshL = obj;
          else corneaMeshR = obj;
          if (!isReiko) {
            // Davlet is single-surface glossy; hide cornea shell visually (clearance-only)
            obj.visible = false;
            return;
          }
          // Reiko G8F: crystal-clear wet cornea dome matching (BS) Cornea BSDF 1.1
          obj.visible = true;
          const corneaMat = new THREE.MeshPhysicalMaterial({
            color: '#000000',
            transparent: true,
            opacity: 1.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            roughness: 0.01,
            metalness: 0.0,
            ior: 1.45,
            specularIntensity: 1.0,
            clearcoat: 1.0,
            clearcoatRoughness: 0.01,
            envMapIntensity: 0.85,
          });
          corneaMats.push(corneaMat);
          obj.material = corneaMat;
          return;
        }

        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        const nextList = list.map((m) => {
          if (!m || !(m instanceof THREE.MeshStandardMaterial)) return m;

          if (isReiko && m.name === 'Mat_Eye') {
            // Lost Judgment game eye: Blender-baked albedo + tangent normal (exact match of Blender look)
            const eMat = new THREE.MeshPhysicalMaterial({
              color: '#ffffff',
              map: m.map,
              normalMap: m.normalMap,
              normalScale: new THREE.Vector2(1, 1),
              roughness: 1,
              metalness: 0.0,
              ior: 1.45,
              // ponytail: no clearcoat/env sheen — the cornea dome owns the wet highlight.
              // A second specular layer over the baked albedo washed the deep-brown iris
              // to grey. Upgrade path: bake a limbal ring into the albedo.
              clearcoat: 0.0,
              envMapIntensity: 0.18,
            });
            scleraMats.push(eMat);
            if (isLeft) irisMatL = eMat;
            else irisMatR = eMat;
            return eMat;
          }

          if (isReiko) {
            if (m.name === 'Mat_Pupil') {
              const pMat = new THREE.MeshStandardMaterial({
                color: '#050505',
                roughness: 0.25,
                metalness: 0.0,
              });
              pupilMats.push(pMat);
              return pMat;
            }
            if (m.name === 'Mat_Sclera') {
              const sMat = new THREE.MeshPhysicalMaterial({
                color: '#ffffff',
                map: m.map,
                roughness: 0.16,
                metalness: 0.0,
                ior: 1.275,
                clearcoat: 0.55,
                clearcoatRoughness: 0.06,
                envMapIntensity: 0.45,
                bumpScale: 0.0008,
              });
              scleraMats.push(sMat);
              return sMat;
            }
            // Mat_Iris (Reiko concave iris disc with Luna Eye D)
            const iMat = new THREE.MeshPhysicalMaterial({
              color: '#ffffff',
              map: m.map,
              roughness: 0.18,
              metalness: 0.0,
              ior: 1.275,
              envMapIntensity: 0.35,
              bumpScale: 0.0012,
            });
            iMat.onBeforeCompile = makeReikoIrisPatch(isLeft ? irisUniformsL : irisUniformsR);
            iMat.customProgramCacheKey = () => 'glbEyeIris-reiko-v1';
            iMat.needsUpdate = true;
            if (isLeft) irisMatL = iMat;
            else irisMatR = iMat;
            return iMat;
          }

          // Davlet seamless single-surface glossy MeshPhysicalMaterial
          const phys = new THREE.MeshPhysicalMaterial({
            color: '#ffffff',
            map: m.map,
            normalMap: m.normalMap,
            normalScale: new THREE.Vector2(0.8, 0.8),
            roughness: 0.04,
            metalness: 0.0,
            ior: 1.45,
            specularIntensity: 1.0,
            clearcoat: 1.0,
            clearcoatRoughness: 0.02,
            envMapIntensity: 1.15,
          });
          phys.onBeforeCompile = makeDavletIrisPatch(isLeft ? irisUniformsL : irisUniformsR);
          phys.customProgramCacheKey = () => 'glbEyeIris-davlet-v4';
          phys.needsUpdate = true;
          if (isLeft) irisMatL = phys;
          else irisMatR = phys;
          return phys;
        });

        obj.material = Array.isArray(obj.material) ? nextList : nextList[0];
      });
    };

    setupSide(eyeL, true);
    setupSide(eyeR, false);

    return {
      cloned,
      eyeL,
      eyeR,
      restPosL,
      restPosR,
      irisMatL: irisMatL as THREE.MeshPhysicalMaterial | null,
      irisMatR: irisMatR as THREE.MeshPhysicalMaterial | null,
      scleraMats,
      corneaMats,
      pupilMats,
      corneaMeshL: corneaMeshL as THREE.Mesh | null,
      corneaMeshR: corneaMeshR as THREE.Mesh | null,
    };
  }, [scene, isReiko, makeReikoIrisPatch, makeDavletIrisPatch, irisUniformsL, irisUniformsR]);

  // Share the static eye cubemap across cornea, iris, and sclera materials
  useEffect(() => {
    let cancelled = false;
    void loadSharedEyeCubemap().then((cubeTex) => {
      if (cancelled || !cubeTex) return;
      for (const m of rig.corneaMats) {
        m.envMap = cubeTex;
        m.needsUpdate = true;
      }
      for (const m of rig.scleraMats) {
        m.envMap = cubeTex;
        m.needsUpdate = true;
      }
      if (rig.irisMatL) {
        rig.irisMatL.envMap = cubeTex;
        rig.irisMatL.needsUpdate = true;
      }
      if (rig.irisMatR) {
        rig.irisMatR.envMap = cubeTex;
        rig.irisMatR.needsUpdate = true;
      }
      onDirty?.();
    });
    return () => {
      cancelled = true;
    };
  }, [rig, onDirty]);

  // Load Reiko G8F 2K bump map (g8fbaseeyesb_1007) onto Reiko iris + sclera
  const bumpTexRef = useRef<THREE.Texture | null>(null);
  useEffect(() => {
    if (!isReiko || rig.scleraMats.some((m) => m === rig.irisMatL)) return;
    let cancelled = false;
    const loader = sharedTextureLoader;
    loader.load(REIKO_BUMP_URL, (tex) => {
      if (cancelled) {
        tex.dispose();
        return;
      }
      tex.flipY = false;
      tex.needsUpdate = true;
      bumpTexRef.current?.dispose();
      bumpTexRef.current = tex;
      for (const m of rig.scleraMats) {
        m.bumpMap = tex;
        m.needsUpdate = true;
      }
      if (rig.irisMatL) {
        rig.irisMatL.bumpMap = tex;
        rig.irisMatL.needsUpdate = true;
      }
      if (rig.irisMatR) {
        rig.irisMatR.bumpMap = tex;
        rig.irisMatR.needsUpdate = true;
      }
      onDirty?.();
    });
    return () => {
      cancelled = true;
    };
  }, [isReiko, rig, eye.reikoVariantId, onDirty]);

  // Swap Davlet iris pattern texture when in Davlet mode
  const reikoMapsRef = useRef<THREE.Texture[]>([]);
  useEffect(() => {
    const eyeMats = [rig.irisMatL, rig.irisMatR].filter(
      (m): m is THREE.MeshPhysicalMaterial => !!m && rig.scleraMats.includes(m),
    );
    if (!isReiko || eyeMats.length === 0) return;
    let cancelled = false;
    const loader = sharedTextureLoader;
    const load = (url: string, srgb: boolean) =>
      new Promise<THREE.Texture>((resolve, reject) => {
        loader.load(
          url,
          (tex) => {
            tex.flipY = false;
            tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            tex.anisotropy = 8;
            tex.needsUpdate = true;
            resolve(tex);
          },
          undefined,
          reject,
        );
      });
    const activeReikoAlbedoUrl = reikoAlbedoUrl(eye.reikoVariantId);
    Promise.all([
      load(activeReikoAlbedoUrl, true),
      load(REIKO_EYE_MAPS.normal, false),
      load(REIKO_EYE_MAPS.roughness, false),
      load(REIKO_EYE_MAPS.specular, false),
      load(REIKO_EYE_MAPS.lightmap, true),
    ])
      .then(([albedo, normal, rough, spec, light]) => {
        if (cancelled) {
          for (const t of [albedo, normal, rough, spec, light]) t.dispose();
          return;
        }
        for (const t of reikoMapsRef.current) t.dispose();
        reikoMapsRef.current = [albedo, normal, rough, spec, light];
        for (const m of eyeMats) {
          m.map = albedo;
          m.normalMap = normal;
          m.normalScale.set(1, 1);
          m.roughnessMap = rough;
          m.roughness = 1;
          // cornea dome already supplies the wet sheen; a 2nd spec layer washed it out
          m.specularIntensity = 0.15;
          m.aoMap = light;
          m.aoMapIntensity = 0.35;
          m.vertexColors = false;
          m.needsUpdate = true;
        }
        onDirty?.();
      })
      .catch((err) => console.warn('[GlbEyePart] Reiko eye maps failed to load', err));
    return () => {
      cancelled = true;
    };
  }, [isReiko, rig, eye.reikoVariantId, onDirty]);

  // Swap Davlet iris pattern texture when in Davlet mode
  const patternUrl = eyePatternUrl(eye.patternId);
  const patternTexRef = useRef<THREE.Texture | null>(null);
  useEffect(() => {
    if (isReiko) return;
    let cancelled = false;
    const loader = sharedTextureLoader;
    loader.load(
      patternUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.flipY = false;
        tex.needsUpdate = true;
        const prev = patternTexRef.current;
        patternTexRef.current = tex;
        if (rig.irisMatL) {
          rig.irisMatL.map = tex;
          rig.irisMatL.needsUpdate = true;
        }
        if (rig.irisMatR) {
          rig.irisMatR.map = tex;
          rig.irisMatR.needsUpdate = true;
        }
        if (prev && prev !== tex) prev.dispose();
        onDirty?.();
      },
      undefined,
      (err) => {
        console.warn('[GlbEyePart] Could not load iris pattern:', patternUrl, err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [isReiko, patternUrl, rig, onDirty]);

  // Live-update shader uniforms, colors, glow, cornea gloss, gaze, and socket alignment
  useEffect(() => {
    irisUniformsL.uIrisScale.value = eye.irisSize;
    irisUniformsL.uPupilScale.value = eye.pupilSize;
    irisUniformsR.uIrisScale.value = eye.irisSize;
    irisUniformsR.uPupilScale.value = eye.pupilSize;

    const colL = new THREE.Color(eye.irisColorL);
    const colR = new THREE.Color(eye.heterochromia ? eye.irisColorR : eye.irisColorL);
    irisUniformsL.uIrisTint.value.copy(colL);
    irisUniformsR.uIrisTint.value.copy(colR);

    const reikoBaked = isReiko && !!rig.irisMatL && rig.scleraMats.includes(rig.irisMatL);
    if (rig.irisMatL) {
      rig.irisMatL.color.copy(isReiko && !reikoBaked ? colL : new THREE.Color('#ffffff'));
      rig.irisMatL.emissive.copy(eye.irisGlow > 0.001 ? colL : new THREE.Color(0x000000));
      rig.irisMatL.emissiveIntensity = eye.irisGlow;
    }
    if (rig.irisMatR) {
      rig.irisMatR.color.copy(isReiko && !reikoBaked ? colR : new THREE.Color('#ffffff'));
      rig.irisMatR.emissive.copy(eye.irisGlow > 0.001 ? colR : new THREE.Color(0x000000));
      rig.irisMatR.emissiveIntensity = eye.irisGlow;
    }

    const scleraCol = new THREE.Color(eye.scleraTint);
    for (const m of rig.scleraMats) {
      if (m === rig.irisMatL || m === rig.irisMatR) continue;
      m.color.copy(scleraCol);
    }

    if (isReiko) {
      const cRough = Math.max(0.01, 0.25 - eye.corneaGloss * 0.24);
      const cEnv = 0.15 + eye.corneaGloss * 0.85;
      for (const m of rig.corneaMats) {
        m.roughness = cRough;
        m.clearcoatRoughness = Math.max(0.01, cRough * 0.5);
        m.envMapIntensity = cEnv;
      }
    } else {
      const roughness = Math.max(0.02, 0.45 - eye.corneaGloss * 0.43);
      const clearcoatRoughness = Math.max(0.01, roughness * 0.4);
      const envIntensity = 0.35 + eye.corneaGloss * 0.95;
      for (const m of [rig.irisMatL, rig.irisMatR]) {
        if (!m) continue;
        m.roughness = roughness;
        m.clearcoatRoughness = clearcoatRoughness;
        m.envMapIntensity = envIntensity;
      }
    }

    const pitchRad = -THREE.MathUtils.degToRad(eye.gazePitch);
    const yawRad = THREE.MathUtils.degToRad(eye.gazeYaw);
    /* Recess Reiko eyeballs slightly (-1.2 mm on Z) so the head mesh's inner
       tear-duct fold sits cleanly in front of the sclera without clipping. */
    const zOffset = isReiko ? -0.0012 : 0;

    if (rig.eyeL) {
      if (socketL.center) {
        rig.eyeL.position.set(socketL.center[0], socketL.center[1], socketL.center[2] + zOffset);
      } else {
        rig.eyeL.position.copy(rig.restPosL);
        rig.eyeL.position.z += zOffset;
      }
      rig.eyeL.scale.setScalar(socketL.scale);
      rig.eyeL.rotation.order = 'YXZ';
      rig.eyeL.rotation.set(pitchRad, yawRad, 0);
    }
    if (rig.eyeR) {
      if (socketR.center) {
        rig.eyeR.position.set(socketR.center[0], socketR.center[1], socketR.center[2] + zOffset);
      } else {
        rig.eyeR.position.copy(rig.restPosR);
        rig.eyeR.position.z += zOffset;
      }
      rig.eyeR.scale.setScalar(socketR.scale);
      rig.eyeR.rotation.order = 'YXZ';
      rig.eyeR.rotation.set(pitchRad, yawRad, 0);
    }

    onDirty?.();
  }, [eye, isReiko, socketL, socketR, rig, irisUniformsL, irisUniformsR, onDirty]);

  /* Live NPC gaze state: ballistic micro-saccades + smoothed look-at-camera
     with breakaway angle and close-up vergence. */
  const gazeStateRef = useRef({
    saccadeYaw: 0,
    saccadePitch: 0,
    targetSaccadeYaw: 0,
    targetSaccadePitch: 0,
    holdTimer: 1.8,
    camYaw: 0,
    camPitch: 0,
    vergence: 0,
  });

  useFrame((state, delta) => {
    if (!rig.eyeL && !rig.eyeR) return;
    const dt = Math.min(delta, 0.05);
    const gs = gazeStateRef.current;

    // 1. Ballistic micro-saccades (~50 ms snap, 1.5..4.0 s hold)
    if (eye.microSaccades) {
      gs.holdTimer -= dt;
      if (gs.holdTimer <= 0) {
        gs.holdTimer = 1.5 + Math.random() * 2.5;
        gs.targetSaccadeYaw = THREE.MathUtils.degToRad((Math.random() * 2 - 1) * 2.5);
        gs.targetSaccadePitch = THREE.MathUtils.degToRad((Math.random() * 2 - 1) * 1.5);
      }
      const snap = 1 - Math.exp(-dt / 0.05);
      gs.saccadeYaw += (gs.targetSaccadeYaw - gs.saccadeYaw) * snap;
      gs.saccadePitch += (gs.targetSaccadePitch - gs.saccadePitch) * snap;
    } else {
      gs.saccadeYaw = 0;
      gs.saccadePitch = 0;
    }

    // 2. Look-at-Camera with 45..60 deg breakaway & close-up vergence
    let targetCamYaw = 0;
    let targetCamPitch = 0;
    let targetVergence = 0;
    if (eye.lookAtCamera) {
      _invRigMat.copy(rigRoot.matrixWorld).invert();
      _localCam.copy(state.camera.position).applyMatrix4(_invRigMat);
      const eyeMidY = rig.eyeL ? rig.eyeL.position.y : 0.033;
      const eyeMidZ = rig.eyeL ? rig.eyeL.position.z : 0.061;
      const dx = _localCam.x;
      const dy = _localCam.y - eyeMidY;
      const dz = _localCam.z - eyeMidZ;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 0.05) {
        const horiz = Math.hypot(dx, dz);
        const angleOffForward = Math.acos(THREE.MathUtils.clamp(dz / dist, -1, 1));
        const weight =
          1 -
          THREE.MathUtils.smoothstep(
            angleOffForward,
            BREAKAWAY_START_RAD,
            BREAKAWAY_END_RAD,
          );
        if (weight > 0.001) {
          const rawYaw = Math.atan2(dx, dz);
          const rawPitch = Math.atan2(dy, horiz);
          targetCamYaw = THREE.MathUtils.clamp(rawYaw, -MAX_YAW_RAD, MAX_YAW_RAD) * weight;
          targetCamPitch = THREE.MathUtils.clamp(rawPitch, -MAX_PITCH_RAD, MAX_PITCH_RAD) * weight;
          if (dist < 0.6) {
            targetVergence = MAX_VERGENCE_RAD * (1 - dist / 0.6) * weight;
          }
        }
      }
    }
    const trackEase = 1 - Math.exp(-dt / 0.08);
    gs.camYaw += (targetCamYaw - gs.camYaw) * trackEase;
    gs.camPitch += (targetCamPitch - gs.camPitch) * trackEase;
    gs.vergence += (targetVergence - gs.vergence) * trackEase;

    const basePitch = -THREE.MathUtils.degToRad(eye.gazePitch);
    const baseYaw = THREE.MathUtils.degToRad(eye.gazeYaw);
    const finalPitch = THREE.MathUtils.clamp(
      basePitch - gs.camPitch - gs.saccadePitch,
      -MAX_PITCH_RAD,
      MAX_PITCH_RAD,
    );
    const finalYaw = THREE.MathUtils.clamp(
      baseYaw + gs.camYaw + gs.saccadeYaw,
      -MAX_YAW_RAD,
      MAX_YAW_RAD,
    );

    if (rig.eyeL) {
      rig.eyeL.rotation.order = 'YXZ';
      rig.eyeL.rotation.set(finalPitch, finalYaw - gs.vergence, 0);
    }
    if (rig.eyeR) {
      rig.eyeR.rotation.order = 'YXZ';
      rig.eyeR.rotation.set(finalPitch, finalYaw + gs.vergence, 0);
    }
  });

  // Build combined head-space cornea BufferGeometry for eyelid blink clearance
  useEffect(() => {
    if (!onCorneaGeometry) return;
    const parts: Array<{ mesh: THREE.Mesh; pos: THREE.Vector3; scale: number }> = [];
    if (rig.corneaMeshL) {
      parts.push({
        mesh: rig.corneaMeshL,
        pos: socketL.center ? new THREE.Vector3(...socketL.center) : rig.restPosL.clone(),
        scale: socketL.scale,
      });
    }
    if (rig.corneaMeshR) {
      parts.push({
        mesh: rig.corneaMeshR,
        pos: socketR.center ? new THREE.Vector3(...socketR.center) : rig.restPosR.clone(),
        scale: socketR.scale,
      });
    }
    if (parts.length === 0) {
      onCorneaGeometry(null);
      return;
    }

    let totalVerts = 0;
    for (const p of parts) {
      const attr = p.mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (attr) totalVerts += attr.count;
    }
    const merged = new Float32Array(totalVerts * 3);
    let offset = 0;
    for (const p of parts) {
      const attr = p.mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!attr) continue;
      for (let i = 0; i < attr.count; i++) {
        merged[offset++] = attr.getX(i) * p.scale + p.pos.x;
        merged[offset++] = attr.getY(i) * p.scale + p.pos.y;
        merged[offset++] = attr.getZ(i) * p.scale + p.pos.z;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(merged, 3));
    onCorneaGeometry(geo);
    return () => {
      geo.dispose();
    };
  }, [rig, socketL, socketR, onCorneaGeometry]);

  // Dispose cloned materials & loaded textures on unmount/model swap
  useEffect(() => {
    return () => {
      rig.irisMatL?.dispose();
      rig.irisMatR?.dispose();
      for (const m of rig.scleraMats) m.dispose();
      for (const m of rig.corneaMats) m.dispose();
      for (const m of rig.pupilMats) m.dispose();
      patternTexRef.current?.dispose();
      patternTexRef.current = null;
      bumpTexRef.current?.dispose();
      bumpTexRef.current = null;
      for (const t of reikoMapsRef.current) t.dispose();
      reikoMapsRef.current = [];
    };
  }, [rig]);

  if (!rigRoot) return null;
  return createPortal(<primitive object={rig.cloned} name="GlbEyes" />, rigRoot);
}
