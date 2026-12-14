'use client';

import { useEffect } from 'react';
import { useGymStore } from '@/lib/gymStore';
import { audioManager } from './audioManager';

/**
 * Subscribes to Gym store state transitions and triggers SFX via `audioManager`.
 */
export function useGymAudio(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;

    const unsubDoor = useGymStore.subscribe(
      (s) => s.doorOpen,
      (doorOpen, prevDoorOpen) => {
        if (doorOpen !== prevDoorOpen) {
          audioManager.playSfx(doorOpen ? 'door_open' : 'door_close');
        }
      },
    );

    const unsubStation = useGymStore.subscribe(
      (s) => s.activeStationId,
      (stationId, prevStationId) => {
        if (stationId && stationId !== prevStationId) {
          audioManager.playSfx('station_select');
        }
      },
    );

    return () => {
      unsubDoor();
      unsubStation();
    };
  }, [enabled]);
}
