'use client';

import { useEffect } from 'react';
import { useCharacter } from '@/lib/store';
import { useGymStore } from '@/lib/gymStore';

/**
 * Isolated `/test` route: mounts the exact same persistent LYRA character
 * inside a Blender 5.3 Material Preview stage (pure 360° studio HDRI + AgX,
 * zero competing multi-light stack) so we can compare character shading 1:1.
 */
export default function BlenderPreviewTestPage() {
  const hydrated = useCharacter((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) return;
    const char = useCharacter.getState();
    if (char.backgroundMode !== 'blender-preview') {
      char.setBackgroundMode('blender-preview');
    }
    const gym = useGymStore.getState();
    if (gym.walkMode) {
      gym.setWalkMode(false);
    }
  }, [hydrated]);

  return null;
}
