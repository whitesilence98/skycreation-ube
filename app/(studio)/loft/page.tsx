'use client';

import { useEffect } from 'react';
import { useCharacter } from '@/lib/store';
import { useGymStore } from '@/lib/gymStore';

export default function LoftHubPage() {
  const hydrated = useCharacter((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) return;
    const char = useCharacter.getState();
    if (char.backgroundMode !== 'loft') char.setBackgroundMode('loft');
    const gym = useGymStore.getState();
    if (!gym.walkMode) gym.setWalkMode(true);
  }, [hydrated]);

  return null;
}
