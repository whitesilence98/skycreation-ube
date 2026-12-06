'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useCharacter } from '@/lib/store';
import {
  EQUIP_SLOT_LABEL,
  equipSlotOf,
  type EquipSlot,
} from '@/lib/equipment';
import { assetOptions } from '@/lib/manifestSelect';
import { matchesQuery, convertUrl } from '@/lib/mo2/client';
import { cn } from '@/lib/cn';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import type { CatalogueEntry } from '@/lib/mo2/types';
import { GarmentThumbnail } from '@/components/hud/GarmentThumbnail';

interface ClothingItem {
  id: string;
  label?: string;
  file: string;
  rel?: string;
  mod?: string;
  equipSlot?: string;
  pairedTextureId?: string;
  available?: boolean;
  weightVariants?: { w0: string; w1: string };
  weightKey?: string;
  weightDefault?: number;
  meshUrl?: string;
}

function cleanGarmentName(name: string): string {
  return name
    .replace(/\.nif$/i, '')
    .replace(/_[01]$/, '')
    .replace(/^\[UBE 2\.0\]\s*/i, '')
    .replace(/^FB_/i, '')
    .replace(/_/g, ' ')
    .trim();
}

interface WardrobeDrawerProps {
  manifest: Mo2Manifest | null;
  onClose?: () => void;
}

export function WardrobeDrawer({ manifest, onClose: _onClose }: WardrobeDrawerProps) {
  const equipment = useCharacter((s) => s.equipment);
  const equipSlot = useCharacter((s) => s.equipSlot);
  const setEquip = useCharacter((s) => s.setEquip);
  const setAssets = useCharacter((s) => s.setAssets);
  const catalogues = useCharacter((s) => s.assetCatalogues);
  const unrestrictedSlots = useCharacter((s) => s.unrestrictedSlots);
  const toggleUnrestrictedSlots = useCharacter((s) => s.toggleUnrestrictedSlots);
  const showToast = useCharacter((s) => s.showToast);

  const [query, setQuery] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  const currentSlot: EquipSlot = equipSlot ?? 'top';

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [currentSlot]);

  const curated = useMemo(
    () => assetOptions(manifest, 'clothingMesh') as ClothingItem[],
    [manifest],
  );

  const archive = useMemo(
    () => (catalogues.clothingMesh ?? []) as ClothingItem[],
    [catalogues.clothingMesh],
  );

  const allClothing = useMemo(() => {
    const seen = new Set<string>();
    const seenWeightKeys = new Set<string>();
    const list: ClothingItem[] = [];

    const add = (item: ClothingItem) => {
      if (/_gnd\.nif$/i.test(item.file)) return;
      if (/_1\.nif$/i.test(item.file)) return;
      const pairKey = item.file.replace(/_[01]\.nif$/i, '').toLowerCase();
      if (seenWeightKeys.has(pairKey) || seen.has(item.id)) return;
      seenWeightKeys.add(pairKey);
      seen.add(item.id);
      list.push(item);
    };

    for (const c of curated) add(c);
    for (const a of archive) add(a);

    return list;
  }, [curated, archive]);

  const activeWornId = equipment[currentSlot];

  const slotGarments = useMemo(() => {
    return allClothing.filter((item) => {
      if (!unrestrictedSlots) {
        const itemSlot = equipSlotOf(item);
        if (itemSlot !== currentSlot) return false;
      }
      if (!query.trim()) return true;
      return matchesQuery(item as CatalogueEntry, query);
    });
  }, [allClothing, currentSlot, query, unrestrictedSlots]);

  const isEquipped = (item: ClothingItem) => {
    const worn = equipment[currentSlot];
    if (!worn) return false;
    if (worn === item.id) return true;
    if (item.weightVariants) {
      return worn === item.weightVariants.w0 || worn === item.weightVariants.w1;
    }
    return false;
  };

  const toggleGarment = (item: ClothingItem) => {
    const isWorn = isEquipped(item);
    const itemName = cleanGarmentName(item.label || item.file);
    if (isWorn) {
      setEquip({ [currentSlot]: null });
      if (currentSlot === 'outfit') setAssets({ clothingMesh: null });
      showToast(`Unequipped ${itemName}`);
    } else {
      const targetId = item.weightVariants?.w0 ?? item.id;
      setEquip({ [currentSlot]: targetId });
      if (currentSlot === 'outfit') setAssets({ clothingMesh: targetId });
      showToast(`Equipped ${itemName}`);
    }
  };

  const unequipCurrent = () => {
    setEquip({ [currentSlot]: null });
    if (currentSlot === 'outfit') setAssets({ clothingMesh: null });
    showToast(`Cleared ${EQUIP_SLOT_LABEL[currentSlot]}`);
  };

  return (
    <div className="flex h-full flex-col select-none text-on-surface">
      {/* Header (matches Stitch 02d) */}
      <div className="px-3 py-2.5 border-b border-outline-variant flex items-center justify-between shrink-0">
        <h2 className="font-title text-[14px] font-medium text-on-surface">
          Wardrobe · {EQUIP_SLOT_LABEL[currentSlot]}
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleUnrestrictedSlots}
            className={cn(
              'font-mono text-[10px] px-1.5 py-0.5 rounded-sm border transition-colors',
              unrestrictedSlots
                ? 'border-primary text-primary bg-surface-container-high'
                : 'border-outline-variant text-on-surface-variant hover:text-on-surface',
            )}
            title="Toggle between current slot only or all wardrobe items"
          >
            {unrestrictedSlots ? 'ALL' : 'SLOT'}
          </button>
          <span className="font-mono text-[10px] text-on-surface-variant">
            {slotGarments.length} ITEMS
          </span>
        </div>
      </div>

      {/* Scrollable Content */}
      <div ref={listRef} className="p-3 space-y-3 flex-1 overflow-y-auto scrollbar-none">
        {/* Search Input */}
        <label className="flex items-center gap-2 px-2.5 min-h-8 rounded bg-surface border border-outline-variant focus-within:border-primary">
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-on-surface-variant shrink-0 fill-none stroke-current stroke-[1.5]" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${EQUIP_SLOT_LABEL[currentSlot].toLowerCase()}...`}
            aria-label="Search wardrobe"
            className="w-full bg-transparent border-0 p-0 font-body text-[12px] text-on-surface placeholder:text-on-surface-variant focus:outline-none"
          />
        </label>

        {/* 3x3 Garment Thumbnail Grid */}
        <div className="grid grid-cols-3 gap-2">
          {/* Tile #1: None ⊘ */}
          <button
            type="button"
            aria-label="None"
            onClick={unequipCurrent}
            className={cn(
              'aspect-square rounded bg-surface-container flex flex-col items-center justify-center gap-1 transition-colors',
              !activeWornId
                ? 'border-2 border-primary text-on-surface'
                : 'border border-outline-variant text-on-surface-variant hover:bg-surface-container-high',
            )}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-none stroke-current stroke-[1.5]" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="m4.9 4.9 14.2 14.2" />
            </svg>
            <span className="font-mono text-[10px]">None</span>
          </button>

          {slotGarments.map((item) => {
            const isWorn = isEquipped(item);
            const label = cleanGarmentName(item.label || item.file);
            const itemSlot = equipSlotOf(item);

            return (
              <button
                key={item.id}
                type="button"
                aria-label={label}
                aria-pressed={isWorn}
                title={label}
                onClick={() => toggleGarment(item)}
                className={cn(
                  'aspect-square rounded bg-surface-container overflow-hidden flex flex-col items-center justify-center transition-colors',
                  isWorn
                    ? 'border-2 border-primary'
                    : 'border border-outline-variant hover:bg-surface-container-high',
                )}
              >
                <GarmentThumbnail
                  id={item.weightVariants?.w0 ?? item.id}
                  meshUrl={
                    item.weightVariants
                      ? convertUrl({ kind: 'clothingMesh', id: item.weightVariants.w0, mode: 'mesh' })
                      : undefined
                  }
                  label={label}
                  slot={unrestrictedSlots ? itemSlot : currentSlot}
                  iconClassName={cn('w-5 h-5', isWorn ? 'text-primary' : 'text-on-surface-variant')}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer: Save Outfit Set */}
      <div className="p-3 border-t border-outline-variant shrink-0">
        <button
          type="button"
          onClick={() => showToast('Outfit set saved')}
          className="w-full inline-flex items-center justify-center gap-2 min-h-10 px-3 rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high transition-colors"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 text-primary fill-none stroke-current stroke-[1.5]" aria-hidden="true">
            <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M12 7v6M9 10h6" strokeLinecap="round" />
          </svg>
          <span className="font-label text-[12px] font-medium">Save Outfit Set</span>
        </button>
      </div>
    </div>
  );
}
