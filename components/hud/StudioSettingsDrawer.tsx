'use client';

import { HdrPanel } from '@/components/hud/HdrPanel';
import { GraphicsPanel } from '@/components/hud/GraphicsPanel';
import { CameraPanel } from '@/components/hud/CameraPanel';
import type { Workspace } from '@/lib/store';
import { cn } from '@/lib/cn';

interface StudioSettingsDrawerProps {
  workspace: Workspace;
  onSelectTab: (tab: 'hdr' | 'graphics' | 'camera') => void;
  onClose: () => void;
}

const TABS: { id: 'hdr' | 'graphics' | 'camera'; label: string }[] = [
  { id: 'hdr', label: 'Lighting' },
  { id: 'graphics', label: 'Graphics' },
  { id: 'camera', label: 'Camera' },
];

export function StudioSettingsDrawer({
  workspace,
  onSelectTab,
  onClose,
}: StudioSettingsDrawerProps) {
  return (
    <aside
      aria-label="Studio Settings Drawer"
      className="fixed top-[68px] right-[60px] z-30 w-[288px] max-h-[calc(100vh-140px)] flex flex-col rounded-md bg-surface-container-low/85 backdrop-blur-[18px] border border-outline-variant overflow-hidden pointer-events-auto"
    >
      <div
        role="tablist"
        aria-label="Studio settings sections"
        className="grid grid-cols-3 border-b border-outline-variant bg-surface shrink-0"
      >
        {TABS.map((t) => {
          const active = workspace === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onSelectTab(t.id)}
              className={cn(
                'min-h-10 px-1 font-mono text-[10px] transition-colors',
                active
                  ? 'text-on-surface border-b-2 border-primary'
                  : 'text-on-surface-variant hover:text-on-surface',
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-none p-3">
        {workspace === 'hdr' && <HdrPanel onClose={onClose} />}
        {workspace === 'graphics' && <GraphicsPanel onClose={onClose} />}
        {workspace === 'camera' && <CameraPanel onClose={onClose} />}
      </div>
    </aside>
  );
}
