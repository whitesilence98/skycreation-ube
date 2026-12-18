'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useCharacter } from '@/lib/store';
import { useGymStore } from '@/lib/gymStore';
import type { BackgroundMode } from '@/lib/backgrounds';

const ROOM_SLUG_TO_MODE: Record<string, BackgroundMode> = {
  snowberry: 'snowberry-hall',
  'snowberry-hall': 'snowberry-hall',
  bedroom: 'bedroom',
};

export default function StandaloneRoomPage() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const hydrated = useCharacter((s) => s.hydrated);
  const roomId = typeof params?.roomId === 'string' ? params.roomId.toLowerCase() : '';

  useEffect(() => {
    if (!hydrated) return;
    const mode = ROOM_SLUG_TO_MODE[roomId];
    if (!mode) {
      router.replace('/loft');
      return;
    }
    const char = useCharacter.getState();
    if (char.backgroundMode !== mode) char.setBackgroundMode(mode);
    const gym = useGymStore.getState();
    if (!gym.walkMode) gym.setWalkMode(true);
  }, [hydrated, roomId, router]);

  return null;
}
