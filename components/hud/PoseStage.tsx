'use client';

import { PosePanel } from '@/components/hud/PosePanel';
import type { Mo2Manifest } from '@/lib/head/faceTexture';

/**
 * `/preview` chrome: the pose controller and a way out.
 *
 * No TopBar, category rail, footer or tool strip — the scene behind this card
 * is already the editor's own, so there is nothing else to configure.
 *
 * `manifest` is accepted to match `Hud`'s call shape so a manifest-driven
 * control can be added later without touching the call site.
 */
export function PoseStage({ manifest }: { manifest: Mo2Manifest | null }) {
  void manifest;

  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {/* z-20: the panel below is full-width on a phone and would otherwise
          paint over the only way out. */}
      <div className="pointer-events-auto absolute left-4 top-4 z-20">
        <a
          href="/customize"
          className="flex min-h-[44px] items-center gap-2 rounded-sm border border-white/10 bg-[#12141a]/85 px-3.5 text-[11px] tracking-[0.06em] text-[#d5ccbb] backdrop-blur-md transition-colors hover:border-[#d4b483]/50 hover:text-[#f5ecd8] focus-visible:outline focus-visible:outline-[#eac87f]"
        >
          <span aria-hidden>←</span> BACK TO EDITOR
        </a>
      </div>

      {/* Scrolls within itself, so a 390 px phone never scrolls the page. */}
      <div className="pointer-events-auto absolute inset-y-0 right-0 flex w-full max-w-[420px] items-start overflow-y-auto px-3 py-4 scrollbar-none md:px-4">
        <PosePanel />
      </div>
    </div>
  );
  /* ponytail: no Escape-to-exit, no route hash. A pose studio is a
     destination, not a modal; add `#pose` to lib/appRouter.ts when a nav
     entry exists. */
}
