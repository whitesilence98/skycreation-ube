/** Shared camera rig constants for GameSceneViewport and SceneWalkController. */

export type CameraDistancePreset = 'close' | 'medium' | 'far';

export interface SceneCameraHudState {
  preset: CameraDistancePreset;
  focused: boolean;
  pointerLocked: boolean;
  shoulder: 'right' | 'left';
}

export const CAMERA_PRESET_ORDER: readonly CameraDistancePreset[] = ['close', 'medium', 'far'];

export const CAMERA_PRESETS: Record<
  CameraDistancePreset,
  { label: string; dist: number; shoulder: number; fov: number; heightBias: number }
> = {
  close: { label: 'Close', dist: 1.5, shoulder: 0.28, fov: 42, heightBias: 0.06 },
  medium: { label: 'Medium', dist: 2.1, shoulder: 0.24, fov: 46, heightBias: 0.14 },
  far: { label: 'Far', dist: 2.75, shoulder: 0.14, fov: 50, heightBias: 0.24 },
};

export const CAMERA_FOCUS_SPEC = {
  dist: 1.32,
  shoulder: 0.34,
  fov: 36,
  heightBias: 0.04,
} as const;

export const CAMERA_SPRINT_FOV_BOOST = 4.5;
export const CAMERA_PIVOT_Y = -0.28;
export const CAMERA_MIN_ARM_DIST = 0.65;
export const CAMERA_WALL_PADDING = 0.22;
export const CAMERA_FLOOR_Y_MIN = -1.24; // ~0.24m above SCENE_FLOOR_Y (-1.476)
export const CAMERA_CEILING_Y_MAX = 0.95; // inside ~2.5m tatami room ceiling

/** Asymmetric spring-arm hysteresis */
export const CAMERA_ARM_IN_RATE = 28; // fast pull-in on wall/prop hit
export const CAMERA_ARM_OUT_RATE = 4.2; // elastic recovery rate
export const CAMERA_HYSTERESIS_DEADZONE = 0.04;

export const CAMERA_POS_FOLLOW_RATE = 15;
export const CAMERA_LOOK_FOLLOW_RATE = 20;
export const CAMERA_AUTOCENTER_DELAY_MS = 1250;
export const CAMERA_AUTOCENTER_RATE = 1.9;
export const CAMERA_WHISKER_STRENGTH = 0.42;
export const CAMERA_COLLIDER_HEIGHT = 0.9; // waist-height props above SCENE_FLOOR_Y (-1.476)
export const CAMERA_SCENE_FLOOR_Y = -1.476;
