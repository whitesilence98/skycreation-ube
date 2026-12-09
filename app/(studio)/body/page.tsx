'use client';

import { useEffect } from 'react';
import { useCharacter } from '@/lib/store';

export default function BodyPage() {
  const hydrated = useCharacter((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) return;
    const char = useCharacter.getState();
    if (char.appMode !== 'studio') char.setAppMode('studio');
    if (char.studioStep !== 'body') char.setStudioStep('body');
  }, [hydrated]);

  return null;
}
