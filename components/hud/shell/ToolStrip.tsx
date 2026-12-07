'use client';

import React from 'react';
import { useCharacter, type Workspace } from '@/lib/store';
import { useStudioRigStore } from '@/lib/studioRigStore';
import { cn } from '@/lib/cn';

export function ToolStrip() {
  const workspace = useCharacter((s) => s.workspace);
  const setWorkspace = useCharacter((s) => s.setWorkspace);
  const previewMode = useCharacter((s) => s.previewMode);
  const setPreviewMode = useCharacter((s) => s.setPreviewMode);
  const cameraFraming = useCharacter((s) => s.cameraFraming);
  const setCameraFraming = useCharacter((s) => s.setCameraFraming);
  const resetCameraView = useCharacter((s) => s.resetCameraView);
  const studioPropsEditMode = useStudioRigStore((s) => s.editMode);
  const toggleStudioPropsEditMode = useStudioRigStore((s) => s.toggleEditMode);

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

      {/* Studio Props Mode Toggle (gates prop editing + widens camera FOV) */}
      <button
        type="button"
        title="Studio Props Mode (Wide FOV)"
        aria-label="Toggle Studio Props edit mode"
        aria-pressed={studioPropsEditMode}
        onClick={toggleStudioPropsEditMode}
        className={btnClass(studioPropsEditMode)}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]" aria-hidden>
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" strokeLinejoin="round" />
          <path d="M3.27 6.96L12 12.01l8.73-5.05M12 22.08V12" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {/* Studio Settings (opens centered Studio Settings modal) */}
      <button
        type="button"
        title="Studio Settings"
        aria-label="Open Studio Settings"
        aria-pressed={
          workspace === 'settings' ||
          workspace === 'hdr' ||
          workspace === 'graphics' ||
          workspace === 'camera'
        }
        onClick={() =>
          setWorkspace(
            workspace === 'settings' ||
              workspace === 'hdr' ||
              workspace === 'graphics' ||
              workspace === 'camera'
              ? 'edit'
              : 'settings',
          )
        }
        className={btnClass(
          workspace === 'settings' ||
            workspace === 'hdr' ||
            workspace === 'graphics' ||
            workspace === 'camera',
        )}
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]" aria-hidden>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" strokeLinecap="round" strokeLinejoin="round" />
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
