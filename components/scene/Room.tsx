'use client';

import { useEffect } from 'react';
import type { BackgroundMode } from '@/lib/backgrounds';
import { BackgroundStage } from '@/components/scene/BackgroundStage';
import { resetSceneTransient, useScene } from '@/lib/sceneStore';

export interface RoomProps {
  id: BackgroundMode;
  customUrl?: string | null;
}

/**
 * Scene-graph room boundary (HUB_GAME_MIGRATION_PLAN Item 6).
 *
 * Each room owns its own props, lights, anchors, and transient render-loop
 * state. Switching `id` cleanly unmounts the previous room and resets
 * room-local transient values so future rooms (Spa, Salon, Wardrobe, etc.)
 * drop in without modifying `CharacterScene`.
 */
export function Room({ id, customUrl }: RoomProps) {
  useEffect(() => {
    useScene.getState().setActiveRoom(id);
    return () => {
      resetSceneTransient();
    };
  }, [id]);

  return (
    <group key={id} name={`Room_${id}`}>
      <BackgroundStage mode={id} customUrl={customUrl} />
    </group>
  );
}
