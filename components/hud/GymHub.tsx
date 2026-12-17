'use client';

import { useEffect, useRef, useState } from 'react';
import { useCharacter } from '@/lib/store';
import { useGymStore } from '@/lib/gymStore';
import { useDialogueStore } from '@/lib/dialogue/dialogueStore';
import { audioManager } from '@/lib/audio/audioManager';

/**
 * Minimal dropdown-only floating hub for the interactive Workout Gym stage.
 * Lets the user jump LYRA onto any tagged gym equipment (matching 3D click
 * behavior) and toggle the animated gym door.
 */
export function GymHub() {
  const backgroundMode = useCharacter((s) => s.backgroundMode);
  const setBackgroundMode = useCharacter((s) => s.setBackgroundMode);
  const stations = useGymStore((s) => s.stations);
  const activeStationId = useGymStore((s) => s.activeStationId);
  const setActiveStation = useGymStore((s) => s.setActiveStation);
  const doorOpen = useGymStore((s) => s.doorOpen);
  const toggleDoor = useGymStore((s) => s.toggleDoor);
  const walkMode = useGymStore((s) => s.walkMode);

  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(() => audioManager.isMuted());
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const isGym = backgroundMode === 'gym';
  const isSnowberry = backgroundMode === 'snowberry-hall';
  const isLoft = backgroundMode === 'loft';
  const activeLabel = walkMode
    ? isLoft
      ? 'Loft Apartment'
      : isGym
        ? 'Workout Gym'
        : isSnowberry
          ? 'Snowberry Hall'
          : 'Photo Studio'
    : isLoft
      ? 'Loft Apartment'
      : isGym
        ? stations.find((s) => s.id === activeStationId)?.label ?? 'Door Spawn'
        : isSnowberry
          ? 'Snowberry Hall'
          : 'Photo Studio';

  return (
    <div
      ref={rootRef}
      className={
        walkMode
          ? 'pointer-events-auto fixed top-3 left-3 z-[60]'
          : 'pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 z-[60]'
      }
    >
      <button
        type="button"
        onClick={() => {
          audioManager.playSfx('ui_click');
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        className={
          walkMode
            ? 'h-8 px-2.5 rounded-sm bg-[#16171d]/80 hover:bg-[#22232c]/95 backdrop-blur-md border border-white/10 hover:border-[#dfba73]/50 text-[11px] tracking-wide text-white/95 flex items-center gap-2 shadow-lg transition-all cursor-pointer'
            : 'h-9 px-3.5 rounded-sm bg-[#16171d]/85 hover:bg-[#22232c]/95 backdrop-blur-md border border-white/10 hover:border-[#dfba73]/50 text-xs tracking-wide text-white/95 flex items-center gap-2.5 shadow-lg transition-all cursor-pointer'
        }
      >
        {!walkMode && (
          <>
            <span className="text-[11px] uppercase tracking-wider text-[#dfba73] font-semibold">
              {isGym ? 'Gym' : 'Room'}
            </span>
            <span className="text-white/30">·</span>
          </>
        )}
        <span className="font-medium">{activeLabel}</span>
        <span
          className={`text-[11px] text-white/60 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        >
          ▾
        </span>
      </button>

      {open && (
        <div
          role="menu"
          className="mt-1.5 w-60 max-h-96 overflow-y-auto scrollbar-none rounded-sm bg-[#16171d]/95 backdrop-blur-md border border-white/10 shadow-2xl py-1.5"
        >
          <div className="px-3 py-1 text-[10px] uppercase tracking-wider text-white/45">
            Switch Room
          </div>
          {(
            [
              { id: 'loft', label: 'Loft Apartment' },
              { id: 'studio-rig', label: 'Photo Studio' },
              { id: 'gym', label: 'Workout Gym' },
              { id: 'snowberry-hall', label: 'Snowberry Hall' },
            ] as const
          ).map((room) => {
            const active = backgroundMode === room.id;
            return (
              <button
                key={room.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  audioManager.playSfx('ui_click');
                  setBackgroundMode(room.id);
                  if (!useGymStore.getState().walkMode) {
                    useGymStore.getState().setWalkMode(true);
                  }
                  setOpen(false);
                }}
                className={`w-full min-h-[34px] px-3 py-1.5 text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#dfba73]/15 text-[#eac87f] font-medium'
                    : 'text-white/85 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span>{room.label}</span>
                {active && <span className="text-[10px] text-[#eac87f]">●</span>}
              </button>
            );
          })}

          {isGym && (
            <>
              <div className="my-1.5 border-t border-white/10" />
              <div className="px-3 py-1 text-[10px] uppercase tracking-wider text-white/45">
                Stand On Equipment
              </div>
              {stations.map((st) => {
                const active = !walkMode && st.id === activeStationId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActiveStation(st.id);
                      setOpen(false);
                    }}
                    className={`w-full min-h-[34px] px-3 py-1.5 text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#dfba73]/15 text-[#eac87f] font-medium'
                        : 'text-white/85 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <span>{st.label}</span>
                    {active && <span className="text-[10px] text-[#eac87f]">●</span>}
                  </button>
                );
              })}

              <div className="my-1.5 border-t border-white/10" />

              <button
                type="button"
                role="menuitem"
                onClick={() => toggleDoor()}
                className="w-full min-h-[34px] px-3 py-1.5 text-left text-xs text-white/85 hover:bg-white/5 hover:text-white flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>Gym Door</span>
                <span className="text-[11px] text-[#dfba73]">
                  {doorOpen ? 'Close' : 'Open'}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  audioManager.playSfx('ui_click');
                  useDialogueStore.getState().startDialogue('Gym Trainer');
                  setOpen(false);
                }}
                className="w-full min-h-[34px] px-3 py-1.5 text-left text-xs text-white/85 hover:bg-white/5 hover:text-white flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>Talk to Trainer</span>
                <span className="text-[11px] text-[#dfba73]">Ink</span>
              </button>
            </>
          )}

          <div className="my-1.5 border-t border-white/10" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const next = !muted;
              audioManager.setMuted(next);
              setMuted(next);
            }}
            className="w-full min-h-[34px] px-3 py-1.5 text-left text-xs text-white/85 hover:bg-white/5 hover:text-white flex items-center justify-between transition-colors cursor-pointer"
          >
            <span>Sound</span>
            <span className="text-[11px] text-white/60">
              {muted ? 'Muted' : 'On'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
