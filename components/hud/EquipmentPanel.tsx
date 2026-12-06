'use client';

import { useMemo, type MouseEvent } from 'react';
import { useCharacter } from '@/lib/store';
import { EQUIP_SLOT_LABEL, type EquipSlot } from '@/lib/equipment';
import { assetOptions } from '@/lib/manifestSelect';
import { convertUrl } from '@/lib/mo2/client';
import { cn } from '@/lib/cn';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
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

const SLOT_ORDER: { slot: EquipSlot; label: string }[] = [
  { slot: 'top', label: 'TOP' },
  { slot: 'bottom', label: 'BOTTOM' },
  { slot: 'outfit', label: 'FULL BODY' },
  { slot: 'feet', label: 'FOOTWEAR' },
  { slot: 'hands', label: 'GLOVES' },
  { slot: 'accessories', label: 'ACCESSORIES' },
  { slot: 'bra', label: 'BRA' },
  { slot: 'panties', label: 'PANTIES' },
  { slot: 'stockings', label: 'STOCKINGS' },
];

export function EquipmentPanel({ manifest }: { manifest: Mo2Manifest | null }) {
  const equipment = useCharacter((s) => s.equipment);
  const equipSlot = useCharacter((s) => s.equipSlot);
  const catalogues = useCharacter((s) => s.assetCatalogues);
  const setWorkspace = useCharacter((s) => s.setWorkspace);
  const curated = useMemo(() => assetOptions(manifest, 'clothingMesh') as ClothingItem[], [manifest]);
  const archive = useMemo(() => (catalogues.clothingMesh ?? []) as ClothingItem[], [catalogues.clothingMesh]);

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
    for (const item of curated) add(item);
    for (const item of archive) add(item);
    return list;
  }, [curated, archive]);

  const itemFor = (id: string | undefined) =>
    id
      ? allClothing.find(
          (item) =>
            item.id === id ||
            item.weightVariants?.w0 === id ||
            item.weightVariants?.w1 === id,
        )
      : undefined;

  const nameFor = (id: string | undefined) => {
    const item = itemFor(id);
    return item ? cleanGarmentName(item.label || item.file) : id ? 'Equipped item' : undefined;
  };

  const selectSlot = (slot: EquipSlot) => {
    useCharacter.getState().setEquipSlot(slot);
    setWorkspace('wardrobe');
  };

  const unequipSlot = (slot: EquipSlot, event?: MouseEvent) => {
    event?.preventDefault();
    event?.stopPropagation();
    const state = useCharacter.getState();
    state.setEquip({ [slot]: null });
    if (slot === 'outfit') state.setAssets({ clothingMesh: null });
  };

  return (
    <section className="w-full space-y-2 select-none" aria-label="Wardrobe Equipment">
      {SLOT_ORDER.map(({ slot, label }) => {
        const wornId = equipment[slot];
        const wornItem = itemFor(wornId);
        const wornName = nameFor(wornId);
        const isActive = equipSlot === slot;

        return (
          <div
            key={slot}
            role="button"
            tabIndex={0}
            onClick={() => selectSlot(slot)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                selectSlot(slot);
              }
            }}
            onContextMenu={(e) => unequipSlot(slot, e)}
            aria-pressed={isActive}
            aria-label={`${EQUIP_SLOT_LABEL[slot]} slot: ${wornName ?? 'Empty Slot'}`}
            className={cn(
              'p-2 rounded bg-surface-container flex items-center gap-2.5 cursor-pointer transition-colors',
              isActive
                ? 'border-2 border-primary'
                : 'border border-outline-variant hover:bg-surface-container-high',
            )}
          >
            {wornItem ? (
              <div className="w-10 h-10 rounded-sm overflow-hidden border border-outline-variant bg-surface shrink-0 flex items-center justify-center">
                <GarmentThumbnail
                  id={wornItem.weightVariants?.w0 ?? wornItem.id}
                  meshUrl={
                    wornItem.weightVariants
                      ? convertUrl({ kind: 'clothingMesh', id: wornItem.weightVariants.w0, mode: 'mesh' })
                      : undefined
                  }
                  label={wornName ?? label}
                  slot={slot}
                  iconClassName="w-4 h-4 text-primary"
                />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-sm bg-surface border border-outline-variant flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-on-surface-variant fill-none stroke-current stroke-[1.5]" aria-hidden="true">
                  <path d="M5 12h14" strokeLinecap="round" />
                </svg>
              </div>
            )}

            <div className="min-w-0 flex-1">
              <span
                className={cn(
                  'block font-mono text-[10px]',
                  isActive ? 'text-primary' : 'text-on-surface-variant',
                )}
              >
                {label}
              </span>
              {wornName ? (
                <span className="block font-label text-[12px] text-on-surface truncate">
                  {wornName}
                </span>
              ) : (
                <span className="block font-body text-[12px] text-on-surface-variant">
                  Empty Slot
                </span>
              )}
            </div>

            {wornId && (
              <button
                type="button"
                aria-label={`Unequip ${EQUIP_SLOT_LABEL[slot]}`}
                onClick={(e) => unequipSlot(slot, e)}
                className="w-7 h-7 rounded-sm flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high shrink-0"
              >
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.5]" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
