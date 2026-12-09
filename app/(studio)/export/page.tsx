'use client';

import { useEffect } from 'react';
import { useCharacter } from '@/lib/store';

export default function ExportPage() {
  const hydrated = useCharacter((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) return;
    const char = useCharacter.getState();
    if (char.appMode !== 'studio') char.setAppMode('studio');
    if (char.studioStep !== 'export') char.setStudioStep('export');
  }, [hydrated]);

  return null;
}
