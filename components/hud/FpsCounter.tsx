'use client';

import { useRenderStats } from '@/lib/perf';

export function FpsCounter() {
  const fps = useRenderStats((s) => s.fps);
  if (!fps) return null;

  return (
    <div
      aria-label="Frames per second"
      className="fixed top-2.5 left-1/2 -translate-x-1/2 z-50 pointer-events-none select-none font-mono text-3xl sm:text-4xl font-bold tabular-nums leading-none tracking-tight text-emerald-400 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]"
    >
      {fps}
    </div>
  );
}
