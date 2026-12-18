'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCharacter } from '@/lib/store';
import { useGymStore } from '@/lib/gymStore';
import { audioManager } from '@/lib/audio/audioManager';

/**
 * Minimal dropdown-only floating hub for switching 3D rooms & toggling audio.
 */
export function GymHub() {
  const router = useRouter();
  const backgroundMode = useCharacter((s) => s.backgroundMode);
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

  const activeLabel =
    backgroundMode === 'snowberry-hall'
      ? 'Snowberry Hall'
      : backgroundMode === 'bedroom'
        ? 'Cozy Bedroom'
        : backgroundMode === 'blender-preview'
          ? 'Blender Preview'
          : 'Loft Apartment';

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
              Room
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
              { id: 'loft', label: 'Loft Apartment', href: '/loft' },
              { id: 'snowberry-hall', label: 'Snowberry Hall', href: '/rooms/snowberry' },
              { id: 'bedroom', label: 'Cozy Bedroom', href: '/rooms/bedroom' },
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
                  router.push(room.href);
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
