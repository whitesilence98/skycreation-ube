'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useCharacter } from '@/lib/store';
import { useGymStore } from '@/lib/gymStore';

const VALID_LOFT_ZONES = new Set([
  'studio',
  'gym',
  'desk-vanity',
  'lounge',
  'wardrobe',
  'overview',
]);

export default function LoftZonePage() {
  const params = useParams<{ zone: string }>();
  const router = useRouter();
  const hydrated = useCharacter((s) => s.hydrated);
  const zone = typeof params?.zone === 'string' ? params.zone.toLowerCase() : '';

  useEffect(() => {
    if (!hydrated) return;
    if (!VALID_LOFT_ZONES.has(zone)) {
      router.replace('/loft');
      return;
    }
    const char = useCharacter.getState();
    if (char.backgroundMode !== 'loft') char.setBackgroundMode('loft');
    const gym = useGymStore.getState();
    if (gym.activeStationId !== zone || gym.walkMode) {
      gym.setActiveStation(zone);
    }
  }, [hydrated, zone, router]);

  return null;
}
