'use client';

import dynamic from 'next/dynamic';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { resolveManifest } from '@/lib/manifestSelect';
import { parsePreset } from '@/lib/presetIO';
import { useAssetCatalogues } from '@/lib/mo2/useAssetCatalogues';
import { useCharacter } from '@/lib/store';
import type { Mo2Manifest } from '@/lib/head/faceTexture';

const CharacterScene = dynamic(
  () => import('@/components/scene/CharacterScene').then((m) => m.CharacterScene),
  { ssr: false },
);

/**
 * Read-only viewer for a published preset at `/p/[presetId]`.
 *
 * Loads the preset into the live `useCharacter` store on mount (the
 * pragmatic choice the brief calls for, over a parallel render path) and
 * renders the same `<CharacterScene>` the editor uses, with no HUD.
 */
export function PublicPresetViewer({ presetJson }: { presetJson: string }) {
  const [manifest, setManifest] = useState<Mo2Manifest | null>(null);
  const [label, setLabel] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const assetSelection = useCharacter((s) => s.assetSelection);
  const equipment = useCharacter((s) => s.equipment);
  const unrestrictedSlots = useCharacter((s) => s.unrestrictedSlots);
  const catalogues = useAssetCatalogues();

  useEffect(() => {
    try {
      const payload = parsePreset(presetJson);
      useCharacter.getState().loadPreset(payload);
      setLabel(payload.name ?? null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load this preset.');
    }
  }, [presetJson]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/mo2/manifest', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (!cancelled) setManifest(body as Mo2Manifest | null);
      })
      .catch(() => {
        if (!cancelled) setManifest(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const resolved = useMemo(
    () => resolveManifest(manifest, assetSelection, catalogues, equipment, { unrestrictedSlots }),
    [manifest, assetSelection, catalogues, equipment, unrestrictedSlots],
  );

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0e0f13]">
      <div className="fixed top-3 left-3 z-20 flex items-center gap-2">
        <span className="inline-flex items-center min-h-[36px] px-3 rounded-md bg-surface-container-low/85 backdrop-blur-[18px] border border-outline-variant font-mono text-[11px] text-on-surface">
          {label ?? 'Shared preset'}
        </span>
        {/* Studio is a single hash-routed page (`#/preset`, see lib/appRouter.ts) \u2014
            a literal "/preset" route doesn't exist, so a plain navigation to it. */}
        <a
          href="/#/preset"
          className="inline-flex items-center gap-2 min-h-[36px] px-3 rounded-md bg-surface-container-low/85 backdrop-blur-[18px] border border-outline-variant text-on-surface hover:bg-surface-container-high transition-colors font-label text-[12px] font-medium"
        >
          Fork to edit
        </a>
      </div>

      {loadError ? (
        <div className="fixed inset-0 flex items-center justify-center font-mono text-[12px] text-on-surface-variant">
          {loadError}
        </div>
      ) : manifest?.available ? (
        <Suspense fallback={null}>
          <CharacterScene manifest={resolved} onAssetsReady={() => {}} onIssue={() => {}} />
        </Suspense>
      ) : null}
    </main>
  );
}
