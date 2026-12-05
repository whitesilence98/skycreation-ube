'use client';

import { useCharacter } from '@/lib/store';
import { WuxiaImportButton } from '@/components/hud/common/WuxiaImportButton';
import { WuxiaExportDropdown } from '@/components/hud/common/WuxiaExportDropdown';
import type { Mo2Manifest } from '@/lib/head/faceTexture';

/**
 * Cam Lock / Import / Export trio, moved here from the top bar so every
 * footer variant carries the same utility row. Same pill styling as before
 * (zero restyle) — only the location changed.
 */
export function BottomBarUtilityActions({ manifest }: { manifest: Mo2Manifest | null }) {
  const cameraLockMode = useCharacter((s) => s.cameraLockMode);
  const toggleCameraLockMode = useCharacter((s) => s.toggleCameraLockMode);
  const isCamLocked = cameraLockMode === 'locked';

  return (
    <div className="flex items-center gap-3 sm:gap-5 select-none">
      <button
        type="button"
        onClick={toggleCameraLockMode}
        aria-pressed={isCamLocked}
        title={isCamLocked ? 'Tab Camera Lock ON — auto-frames & clamps per tab (click to unlock Free Cam)' : 'Free Cam ON — unrestricted 360° orbit (click to enable Tab Camera Lock)'}
        className={`pointer-events-auto flex items-center gap-1.5 text-xs transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#fff8ea] ${
          isCamLocked ? 'text-[#f7e6c4] hover:text-white' : 'text-[#cfcacf] hover:text-white'
        }`}
      >
        <span
          className={`flex h-[18px] items-center justify-center rounded-[2px] border px-1 font-mono text-[10px] font-medium ${
            isCamLocked
              ? 'border-[#f7e6c4]/50 bg-[#f7e6c4]/15 text-[#f7e6c4]'
              : 'border-white/20 bg-[#5f5a5e]/70 text-[#eae5dc]'
          }`}
          aria-hidden
        >
          {isCamLocked ? '🔒' : '🔓'}
        </span>
        <span className="hidden md:inline">{isCamLocked ? 'Cam Lock' : 'Free Cam'}</span>
      </button>
      <WuxiaImportButton manifest={manifest} />
      <WuxiaExportDropdown />
    </div>
  );
}
