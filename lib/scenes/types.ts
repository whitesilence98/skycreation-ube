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
    }
  | {
      kind: 'interact';
      /** Mirrors the GLB `interactType` custom property (sit, lie, workout, pickup, screen_toggle). */
      interactType: string;
      label: string;
    }
  | {
      kind: 'customize';
      category: 'hair' | 'outfit';
      label: string;
      cameraOffset: [number, number, number];
      lookAt: [number, number, number];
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

export interface SceneSpawnPoint {
  position: [number, number, number];
  yaw: number;
}

/** An extra GLB mounted alongside `glbUrl` (ceilings, interactables). */
export interface SceneExtraStage {
  url: string;
  /** Identifier used by `toggleGroup` to hide/show this stage. */
  group: string;
  /** Authored floor height inside this GLB, same meaning as `roomFloorY`. */
  floorY?: number;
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
  /** Additional spawn points; one is picked per scene entry when present. */
  extraSpawns?: readonly SceneSpawnPoint[];
  /** Extra GLBs mounted alongside `glbUrl`. */
  extraStages?: readonly SceneExtraStage[];
  /** `group` id in `extraStages` that the ceiling toggle hides. */
  toggleGroup?: string;
  walkBounds: SceneBounds;
  /** Physical interior wall bounds for camera spring-arm collision (defaults to walkBounds). */
  cameraWallBounds?: SceneBounds;
  colliders: readonly SceneColliderBox[];
  hotspots: readonly SceneHotspot[];
  accentLights?: readonly SceneAccentLight[];
  defaultEnvMode?: EnvMode;
  thumbnailSwatch: string;
  /** Background NPC: idle in place, turns to face + greets the player on approach. */
  npcSpawn?: {
    position: [number, number, number];
    yaw: number;
  };
}
