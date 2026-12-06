'use client';

import React from 'react';
import { useCharacter, type Workspace } from '@/lib/store';
import { cn } from '@/lib/cn';

export function ToolStrip() {
  const workspace = useCharacter((s) => s.workspace);
  const setWorkspace = useCharacter((s) => s.setWorkspace);
  const previewMode = useCharacter((s) => s.previewMode);
  const setPreviewMode = useCharacter((s) => s.setPreviewMode);
  const cameraFraming = useCharacter((s) => s.cameraFraming);
  const setCameraFraming = useCharacter((s) => s.setCameraFraming);
  const resetCameraView = useCharacter((s) => s.resetCameraView);

  const toggleWorkspace = (id: Workspace) => {
    setWorkspace(workspace === id ? 'edit' : id);
  };

  const btnClass = (active: boolean) =>
    cn(
      'w-7 h-7 rounded-full flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
      active
        ? 'bg-surface-container-high text-primary border border-primary'
        : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high',
    );

  return (
    <aside
      aria-label="Camera and Studio Controls"
      className="pointer-events-auto fixed right-3 top-1/2 -translate-y-1/2 z-20 w-[36px] py-2 rounded-full bg-surface-container-low/80 backdrop-blur-[18px] border border-outline-variant flex flex-col items-center gap-1 select-none"
    >
      {/* Camera Framing: Full */}
      <button
        type="button"
        title="Full Body Camera"
        aria-label="Full body camera"
        aria-pressed={cameraFraming === 'full'}
        onClick={() => setCameraFraming('full')}
        className={btnClass(cameraFraming === 'full')}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]" aria-hidden>
          <circle cx="12" cy="6" r="3" />
          <path d="M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" />
        </svg>
      </button>

      {/* Camera Framing: Upper */}
      <button
        type="button"
        title="Upper Body Camera"
        aria-label="Upper body camera"
        aria-pressed={cameraFraming === 'upper'}
        onClick={() => setCameraFraming('upper')}
        className={btnClass(cameraFraming === 'upper')}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]" aria-hidden>
          <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>

      {/* Camera Framing: Face */}
      <button
        type="button"
        title="Face Close-Up Camera"
        aria-label="Face close-up camera"
        aria-pressed={cameraFraming === 'face'}
        onClick={() => setCameraFraming('face')}
        className={btnClass(cameraFraming === 'face')}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]" aria-hidden>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
      </button>

      {/* Reset Camera View */}
      <button
        type="button"
        title="Reset Camera View"
        aria-label="Reset camera view"
        onClick={resetCameraView}
        className={btnClass(false)}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]" aria-hidden>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M3 3v5h5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div className="w-4 border-t border-outline-variant my-0.5" />

      {/* Lighting (HDR) */}
      <button
        type="button"
        title="Studio Lighting (HDR)"
        aria-label="Studio lighting presets"
        aria-pressed={workspace === 'hdr'}
        onClick={() => toggleWorkspace('hdr')}
        className={btnClass(workspace === 'hdr')}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]" aria-hidden>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      </button>

      {/* Graphics / ENB */}
      <button
        type="button"
        title="Graphics & ENB"
        aria-label="Graphics and ENB settings"
        aria-pressed={workspace === 'graphics'}
        onClick={() => toggleWorkspace('graphics')}
        className={btnClass(workspace === 'graphics')}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3v18M3 12h18" />
        </svg>
      </button>

      {/* Camera Settings Drawer */}
      <button
        type="button"
        title="Camera Settings"
        aria-label="Camera settings"
        aria-pressed={workspace === 'camera'}
        onClick={() => toggleWorkspace('camera')}
        className={btnClass(workspace === 'camera')}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]" aria-hidden>
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" strokeLinejoin="round" />
          <circle cx="12" cy="13" r="4" />
        </svg>
      </button>

      {/* Poses Quick Drawer */}
      <button
        type="button"
        title="Poses & Animation"
        aria-label="Poses and animation"
        aria-pressed={workspace === 'poses'}
        onClick={() => toggleWorkspace('poses')}
        className={btnClass(workspace === 'poses')}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]" aria-hidden>
          <circle cx="12" cy="5" r="2.5" />
          <path d="M12 8v6M8 10l4 2 4-2M12 14l-3 7M12 14l3 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {/* Hide UI (Preview Mode) */}
      <button
        type="button"
        title="Hide UI (Preview)"
        aria-label="Toggle clean preview mode"
        aria-pressed={previewMode}
        onClick={() => setPreviewMode(!previewMode)}
        className={btnClass(previewMode)}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]" aria-hidden>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
    </aside>
  );
}
