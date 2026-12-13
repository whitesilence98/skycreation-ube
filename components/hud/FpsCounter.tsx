'use client';

import { useRenderStats } from '@/lib/perf';

export function FpsCounter() {
  const fps = useRenderStats((s) => s.fps);
  if (!fps) return null;

  return (
    <div
      aria-label="Frames per second"
      className="fixed top-2 right-3 z-50 pointer-events-none select-none font-mono text-[11px] tabular-nums leading-none text-white/75 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
    >
      {fps}
    </div>
  );
}
