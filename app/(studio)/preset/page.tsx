'use client';

import { useEffect } from 'react';
import { useCharacter } from '@/lib/store';

export default function PresetPage() {
  const hydrated = useCharacter((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) return;
    const char = useCharacter.getState();
    if (char.appMode !== 'studio') char.setAppMode('studio');
    if (char.studioStep !== 'preset') char.setStudioStep('preset');
  }, [hydrated]);

  return null;
}
