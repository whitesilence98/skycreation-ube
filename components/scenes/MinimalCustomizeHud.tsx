'use client';

import { useEffect, useMemo } from 'react';
import { useCharacter } from '@/lib/store';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import type { AssetCatalogues } from '@/lib/manifestSelect';
import { assetOptions } from '@/lib/manifestSelect';
import { equipSlotOf } from '@/lib/equipment';
import { findHairGroupForPartId, type HairGroup } from '@/lib/hair';
import { getCuratedHairGroups } from '@/lib/hairGlbRegistry';
import { ItemTile } from '@/components/hud/common/ItemTile';
import { GarmentThumbnail } from '@/components/hud/GarmentThumbnail';

interface ClothingRow {
  id: string;
  label?: string;
  file: string;
  equipSlot?: string;
  weightVariants?: { w0: string; w1: string };
}

/** Full outfits only — matches "icon only, no slot picker" for this minimal HUD. */
function useOutfitItems(manifest: Mo2Manifest | null, catalogues: AssetCatalogues): ClothingRow[] {
  return useMemo(() => {
    const curated = assetOptions(manifest, 'clothingMesh') as ClothingRow[];
    const archive = (catalogues.clothingMesh ?? []) as ClothingRow[];
    const seen = new Set<string>();
    const seenPairs = new Set<string>();
    const list: ClothingRow[] = [];
    const add = (item: ClothingRow) => {
      if (/_gnd\.nif$/i.test(item.file) || /_1\.nif$/i.test(item.file)) return;
      if (equipSlotOf(item) !== 'outfit') return;
      const pairKey = item.file.replace(/_[01]\.nif$/i, '').toLowerCase();
      if (seenPairs.has(pairKey) || seen.has(item.id)) return;
      seenPairs.add(pairKey);
      seen.add(item.id);
      list.push(item);
    };
    for (const c of curated) add(c);
    for (const a of archive) add(a);
    return list;
  }, [manifest, catalogues]);
}

export function MinimalCustomizeHud({
  category,
  label,
  manifest,
  catalogues,
  onClose,
}: {
  category: 'hair' | 'outfit';
  label: string;
  manifest: Mo2Manifest | null;
  catalogues: AssetCatalogues;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const assetSelection = useCharacter((s) => s.assetSelection);
  const equipment = useCharacter((s) => s.equipment);
  const setAssets = useCharacter((s) => s.setAssets);
  const setEquip = useCharacter((s) => s.setEquip);

  const hairGroups: HairGroup[] = useMemo(() => getCuratedHairGroups(), []);
  const activeHairGroup = useMemo(
    () => findHairGroupForPartId(hairGroups, assetSelection.hairMesh) ?? hairGroups[0],
    [hairGroups, assetSelection.hairMesh],
  );
  const outfitItems = useOutfitItems(manifest, catalogues);
  const wornOutfitId = equipment.outfit;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 font-mono text-[#fff8ea]">
      <div className="pointer-events-auto absolute top-4 left-4 text-[11px] font-semibold tracking-[0.2em] uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
        {label}
      </div>

      <button
        type="button"
        onClick={onClose}
        className="pointer-events-auto absolute top-4 right-4 rounded-[2px] border border-white/20 bg-black/40 px-3 py-1.5 text-[10px] uppercase tracking-wider hover:bg-black/60"
      >
        Esc
      </button>

      <div className="pointer-events-auto absolute bottom-6 left-4 flex max-w-[calc(100vw-2rem)] gap-2 overflow-x-auto scrollbar-none">
        {category === 'hair' &&
          hairGroups.map((g) => (
            <div key={g.id} className="h-14 w-14 flex-shrink-0">
              <ItemTile
                id={g.id}
                title=""
                ariaLabel={g.label}
                isSelected={activeHairGroup?.id === g.id}
                thumbnail={
                  (g.representative as any)?.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={(g.representative as any).thumbnailUrl}
                      alt={g.label}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-[9px] uppercase text-[#9f9da6]">{g.label.slice(0, 2)}</span>
                  )
                }
                onClick={() =>
                  setAssets({
                    hairMesh: g.id,
                    ...(g.pairedTextureId ? { hair: g.pairedTextureId } : {}),
                  })
                }
              />
            </div>
          ))}

        {category === 'outfit' &&
          outfitItems.map((item) => {
            const targetId = item.weightVariants?.w0 ?? item.id;
            const isSelected = wornOutfitId === targetId || wornOutfitId === item.id;
            return (
              <div key={item.id} className="h-14 w-14 flex-shrink-0">
                <ItemTile
                  id={item.id}
                  title=""
                  ariaLabel={item.label || item.file}
                  isSelected={isSelected}
                  thumbnail={<GarmentThumbnail id={targetId} label={item.label} slot="outfit" />}
                  onClick={() => {
                    setEquip({ outfit: targetId });
                    setAssets({ clothingMesh: targetId });
                  }}
                />
              </div>
            );
          })}
      </div>
    </div>
  );
}
