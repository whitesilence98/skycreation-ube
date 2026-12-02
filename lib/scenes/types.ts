import type { AnimationId } from '@/lib/animations/authoredAnimation';
import type { EnvMode } from '@/lib/envModes';
import type { EditorCategory } from '@/lib/faceControls';

export interface SceneColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SceneBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type SceneHotspotAction =
  | {
      kind: 'creator';
      category?: EditorCategory;
      label: string;
    }
  | {
      kind: 'pose';
      animationId: AnimationId;
      label: string;
    }
  | {
      kind: 'inspect';
      title: string;
      description: string;
      cameraOffset: [number, number, number];
      lookAt: [number, number, number];
    }
  | {
      kind: 'scene-switch';
      label: string;
    };

export interface SceneHotspot {
  id: string;
  label: string;
  hint?: string;
  /** World XZ position relative to floor level (y is offset above FLOOR_Y). */
  position: [number, number, number];
  /** Interaction trigger radius in meters. */
  radius: number;
  action: SceneHotspotAction;
}

export interface SceneAccentLight {
  position: [number, number, number];
  color: string;
  intensity: number;
  distance: number;
}

export interface SceneDefinition {
  id: string;
  title: string;
  subtitle: string;
  glbUrl: string;
  /** Authored floor height inside the GLB before aligning to character FLOOR_Y (-1.476m). */
  roomFloorY: number;
  hiddenNodes: readonly string[];
  spawn: {
    position: [number, number, number];
    yaw: number;
  };
  walkBounds: SceneBounds;
  /** Physical interior wall bounds for camera spring-arm collision (defaults to walkBounds). */
  cameraWallBounds?: SceneBounds;
  colliders: readonly SceneColliderBox[];
  hotspots: readonly SceneHotspot[];
  accentLights?: readonly SceneAccentLight[];
  defaultEnvMode?: EnvMode;
  thumbnailSwatch: string;
}
