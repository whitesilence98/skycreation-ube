'use client';

import { useCharacter, type StudioPage } from '@/lib/store';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { WuxiaTopNavBar, type TopNavTab } from '@/components/hud/common/WuxiaTopNavBar';

export function TopBar({ manifest: _manifest }: { manifest: Mo2Manifest | null }) {
  const name = useCharacter((s) => s.name);
  const preview = useCharacter((s) => s.previewMode);
  const primaryTab = useCharacter((s) => s.primaryTab);
  const isOutfit = primaryTab === 'EQUIPMENT';
  const isHair = primaryTab === 'HAIR';
  const isMakeup = primaryTab === 'FACE';
  const isFace = primaryTab === 'FACE SHAPE';
  const isBody = primaryTab === 'BODY';
  const isPreset = primaryTab === 'PRESET';
  const studioPage = useCharacter((s) => s.studioPage);

  const studioTabs: TopNavTab[] = [
    { id: 'default', label: isOutfit ? 'Wardrobe' : 'Customization' },
    { id: 'expressions', label: 'Expressions' },
    { id: 'ube_morphs', label: 'Morphs' },
    { id: 'sculpt', label: '3D Sculpt' },
    { id: 'head_base', label: 'Head & Base' },
    { id: 'body_paint', label: 'Body Paint' },
    ...(isHair || isMakeup ? [{ id: 'smart', label: 'Smart' }] : []),
  ];

  const validTab = studioTabs.some((t) => t.id === studioPage) ? studioPage : 'default';

  if (isPreset || isHair || isMakeup || isFace || isBody || isOutfit) {
    return (
      <WuxiaTopNavBar
        tabs={studioTabs}
        activeTab={validTab}
        onTabChange={(tabId) => {
          useCharacter.getState().setStudioPage(tabId as StudioPage);
        }}
        isCollapsed={preview}
      />
    );
  }

  // Default Header fallback
  return (
    <header className="creator-header">
      <div className="creator-header-title">
        <svg viewBox="0 0 24 24" className="creator-header-glyph" aria-hidden>
          <circle cx="12" cy="7.4" r="3.3" fill="currentColor" />
          <path d="M12 11.6c-3.6 0-6.2 2.2-6.6 6.2h13.2c-.4-4-3-6.2-6.6-6.2z" fill="currentColor" />
        </svg>
        <span className="creator-header-name font-display tracking-[0.16em] uppercase text-[#f2ecd9]">
          {name || 'Character Creator'}
        </span>
        <span className="creator-header-caption">{preview ? 'Preview Mode' : 'Sculpting Mode'}</span>
      </div>
    </header>
  );
}
