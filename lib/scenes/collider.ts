import * as THREE from 'three';
import type { SceneBounds, SceneColliderBox } from '@/lib/scenes/types';

function clampToBounds(
  x: number,
  z: number,
  bounds: SceneBounds,
  radius: number,
): [number, number] {
  return [
    Math.max(bounds.minX + radius, Math.min(bounds.maxX - radius, x)),
    Math.max(bounds.minZ + radius, Math.min(bounds.maxZ - radius, z)),
  ];
}

function collidesAt(
  x: number,
  z: number,
  colliders: readonly SceneColliderBox[],
  radius: number,
): boolean {
  for (const box of colliders) {
    const closestX = Math.max(box.minX, Math.min(x, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz < radius * radius) {
      return true;
    }
  }
  return false;
}

/**
 * Resolves player movement against scene walk bounds and axis-aligned colliders,
 * sliding cleanly along walls and furniture edges.
 */
export function resolveSceneCollision(
  prev: THREE.Vector3,
  next: THREE.Vector3,
  colliders: readonly SceneColliderBox[],
  bounds: SceneBounds,
  radius = 0.24,
): THREE.Vector3 {
  const [clampedX, clampedZ] = clampToBounds(next.x, next.z, bounds, radius);

  if (!collidesAt(clampedX, clampedZ, colliders, radius)) {
    return new THREE.Vector3(clampedX, next.y, clampedZ);
  }

  // Try sliding on X only
  if (!collidesAt(clampedX, prev.z, colliders, radius)) {
    return new THREE.Vector3(clampedX, next.y, prev.z);
  }

  // Try sliding on Z only
  if (!collidesAt(prev.x, clampedZ, colliders, radius)) {
    return new THREE.Vector3(prev.x, next.y, clampedZ);
  }

  return new THREE.Vector3(prev.x, next.y, prev.z);
}
