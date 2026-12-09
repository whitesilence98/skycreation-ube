import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { FRAMING_SPECS, goldenRatioOffset } from '@/lib/camera';
import { getAnchorWorldY } from '@/lib/scene/anchors';
import { useCharacter, type ToneMappingId } from '@/lib/store';

export interface PortraitCaptureOptions {
  /** Output square resolution in pixels (default 1024). */
  size?: number;
  /** Hide studio stage and clear with alpha=0 for a transparent PNG (default true). */
  transparent?: boolean;
  /** 'portrait' auto-frames head & shoulders; 'current' shoots from the live viewport camera. */
  mode?: 'portrait' | 'current';
}

const TONE_MAPPING_MODE: Record<ToneMappingId, ToneMappingMode> = {
  neutral: ToneMappingMode.NEUTRAL,
  agx: ToneMappingMode.AGX,
  aces: ToneMappingMode.ACES_FILMIC,
  cineon: ToneMappingMode.CINEON,
};

const HIDDEN_STAGE_NAMES = new Set([
  'StudioPoolStage',
  'StudioFloorReflector',
  'face-gizmo',
  'mesh-overlay',
]);

interface CachedCapturePipeline {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  composer: EffectComposer;
  renderPass: RenderPass;
  toneMappingEffect: ToneMappingEffect;
  size: number;
}

let cached: CachedCapturePipeline | null = null;

function getOrCreatePipeline(size: number, scene: THREE.Scene): CachedCapturePipeline {
  if (!cached) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);

    const camera = new THREE.PerspectiveCamera(FRAMING_SPECS.face.fov, 1, 0.1, 8);
    const composer = new EffectComposer(renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 4,
    });
    const renderPass = new RenderPass(scene, camera);
    const toneMappingEffect = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const effectPass = new EffectPass(camera, toneMappingEffect);

    composer.addPass(renderPass);
    composer.addPass(effectPass);

    cached = {
      canvas,
      renderer,
      camera,
      composer,
      renderPass,
      toneMappingEffect,
      size,
    };
  }

  if (cached.size !== size) {
    cached.canvas.width = size;
    cached.canvas.height = size;
    cached.renderer.setSize(size, size, false);
    cached.composer.setSize(size, size);
    cached.size = size;
  }

  cached.renderPass.mainScene = scene;
  return cached;
}

/**
 * Renders a face-only portrait of the live Three.js scene using an offscreen
 * canvas + EffectComposer so the main viewport never flickers or moves.
 */
export async function capturePortrait(
  scene: THREE.Scene,
  opts: PortraitCaptureOptions = {},
  sourceCamera?: THREE.Camera,
): Promise<string | null> {
  const size = opts.size ?? 1024;
  const transparent = opts.transparent ?? true;
  const mode = opts.mode ?? 'portrait';

  const pipeline = getOrCreatePipeline(size, scene);
  const { camera, renderer, composer, toneMappingEffect, canvas } = pipeline;

  // Sync tone mapping mode with user's active display transform
  const toneMappingId = useCharacter.getState().toneMapping;
  toneMappingEffect.mode = TONE_MAPPING_MODE[toneMappingId] ?? ToneMappingMode.ACES_FILMIC;

  if (mode === 'current' && sourceCamera) {
    camera.position.copy(sourceCamera.position);
    camera.quaternion.copy(sourceCamera.quaternion);
    if (sourceCamera instanceof THREE.PerspectiveCamera) {
      camera.fov = sourceCamera.fov;
      camera.near = sourceCamera.near;
      camera.far = sourceCamera.far;
    }
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  } else {
    // Frame head-and-shoulders portrait using live head bone world position (pose & height independent)
    const anchors = getAnchorWorldY(scene);
    const headBone = scene.getObjectByName('NPC Head [Head]');
    const headPos = new THREE.Vector3(0, anchors.headY, 0);
    if (headBone) {
      headBone.getWorldPosition(headPos);
    }

    const standoff = 1.05;
    const fov = FRAMING_SPECS.face.fov;
    const targetY = headPos.y - 0.05;

    camera.fov = fov;
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    camera.position.set(headPos.x, targetY + 0.02, headPos.z + standoff);
    camera.lookAt(headPos.x, targetY, headPos.z);
    camera.updateMatrixWorld();
  }

  const hidden: THREE.Object3D[] = [];
  const prevBackground = scene.background;
  const prevClearAlpha = renderer.getClearAlpha();

  try {
    scene.traverse((obj) => {
      if (!obj.visible) return;
      const isHelper =
        Boolean(obj.userData?.isHelper) ||
        Boolean((obj as THREE.Object3D & { isTransformControls?: boolean }).isTransformControls);
      const isStageRig = obj.name === 'StudioRigStage' || Boolean(obj.userData?.interactType);

      if (isHelper || (transparent && (HIDDEN_STAGE_NAMES.has(obj.name) || isStageRig))) {
        hidden.push(obj);
        obj.visible = false;
      }
    });

    if (transparent) {
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
    } else {
      renderer.setClearColor('#121216', 1);
    }

    composer.render();
    return canvas.toDataURL('image/png');
  } catch (err) {
    console.error('[offscreenCapture] Portrait capture failed:', err);
    return null;
  } finally {
    for (const obj of hidden) {
      obj.visible = true;
    }
    scene.background = prevBackground;
    renderer.setClearAlpha(prevClearAlpha);
  }
}
