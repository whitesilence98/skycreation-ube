import { GEISHA_SCENE } from '@/lib/scenes/geisha';
import type { SceneDefinition } from '@/lib/scenes/types';

export const DEFAULT_SCENE_ID = 'geisha';

/**
 * Central registry of all playable 3D scenes.
 * Add future scenes by creating a `SceneDefinition` module and registering it here.
 */
export const SCENE_REGISTRY: Readonly<Record<string, SceneDefinition>> = {
  geisha: GEISHA_SCENE,
};

export const SCENE_LIST: readonly SceneDefinition[] = Object.values(SCENE_REGISTRY);

export function getSceneDefinition(sceneId?: string | null): SceneDefinition | null {
  if (!sceneId) return null;
  const key = sceneId.trim().toLowerCase();
  return Object.hasOwn(SCENE_REGISTRY, key) ? SCENE_REGISTRY[key] : null;
}
