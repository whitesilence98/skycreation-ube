'use client';

import React from 'react';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import type { StudioPage } from '@/lib/store';
import { WuxiaExpressionsPanel } from '@/components/hud/facemenu/WuxiaExpressionsPanel';
import { WuxiaUbeMorphsPanel } from '@/components/hud/facemenu/WuxiaUbeMorphsPanel';
import { WuxiaSculptBrushPanel } from '@/components/hud/facemenu/WuxiaSculptBrushPanel';
import { WuxiaFeaturesPanel } from '@/components/hud/features/WuxiaFeaturesPanel';
import { WuxiaHeadBasePanel } from '@/components/hud/facemenu/WuxiaHeadBasePanel';
import { WuxiaBodyPaintPanel } from '@/components/hud/facemenu/WuxiaBodyPaintPanel';
import type { EditorCategory } from '@/lib/faceControls';

export function FaceMenuScreen({
  page,
  category: _category,
  manifest,
}: {
  page: Exclude<StudioPage, 'default' | 'smart'>;
  category: EditorCategory;
  manifest: Mo2Manifest | null;
}) {
  return (
    <div className="w-full select-none text-on-surface pointer-events-auto">
      {page === 'expressions' && <WuxiaExpressionsPanel />}
      {page === 'ube_morphs' && <WuxiaUbeMorphsPanel />}
      {page === 'sculpt' && <WuxiaSculptBrushPanel />}
      {page === 'features' && <WuxiaFeaturesPanel />}
      {page === 'head_base' && <WuxiaHeadBasePanel manifest={manifest} />}
      {page === 'body_paint' && <WuxiaBodyPaintPanel />}
    </div>
  );
}
