'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { GameSceneShell } from '@/components/scenes/GameSceneShell';
import { DEFAULT_SCENE_ID, getSceneDefinition } from '@/lib/scenes/registry';

function idFromSearch(search: string): string {
  return getSceneDefinition(new URLSearchParams(search).get('s'))?.id ?? DEFAULT_SCENE_ID;
}

/**
 * Single `/scene` route. Active scene lives in React state; the URL (`?s=<id>`)
 * is a mirror written with `history.pushState` so Back/Forward work without a
 * Next navigation unmounting the WebGL canvas.
 */
export function SceneEntry() {
  const params = useSearchParams();
  const fromUrl = idFromSearch(`?${params.toString()}`);
  const [sceneId, setSceneId] = useState(fromUrl);

  useEffect(() => {
    setSceneId(idFromSearch(window.location.search));
  }, [fromUrl]);

  useEffect(() => {
    const onPop = () => setSceneId(idFromSearch(window.location.search));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const selectScene = useCallback((next: string) => {
    setSceneId((current) => {
      if (next === current) return current;
      window.history.pushState(null, '', `/scene?s=${encodeURIComponent(next)}`);
      return next;
    });
  }, []);

  return <GameSceneShell sceneId={sceneId} onSelectScene={selectScene} />;
}
