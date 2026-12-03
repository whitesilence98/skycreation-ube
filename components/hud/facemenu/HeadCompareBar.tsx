'use client';

import React, { useEffect, useMemo } from 'react';
import { useCharacter } from '@/lib/store';
import { headTopology } from '@/lib/head/topologies';
import { cn } from '@/lib/cn';

/** The only fields the bar reads off a head row. `mod` is optional because a
 *  manifest-authored head does not carry one. */
export interface HeadChoice {
  id: string;
  label: string;
  file: string;
  mod?: string;
}

/**
 * Two pinned heads and one button that pushes either of them live.
 *
 * The live head stays `assetSelection.headMesh`; a flip goes through
 * `setAssets`, so the neck seam, face rebase and morph re-application all take
 * the same path as picking a head in the list below.
 *
 * Both slots are clamped to `entries`. A stored id the current pack does not
 * offer (a head removed from the archive, or one this catalogue never listed)
 * would otherwise leave the `<select>` showing its first option while the
 * badge and the flip button still used the stale id — the badge would name one
 * mesh and the flip would load another.
 */
export function HeadCompareBar({ entries }: { entries: HeadChoice[] }) {
  const a = useCharacter((s) => s.headCompareA);
  const b = useCharacter((s) => s.headCompareB);
  const setCompare = useCharacter((s) => s.setHeadCompare);
  const setAssets = useCharacter((s) => s.setAssets);
  const live = useCharacter((s) => s.assetSelection.headMesh ?? null);

  const offered = useMemo(() => new Set(entries.map((e) => e.id)), [entries]);
  const pinnedA = a && offered.has(a) ? a : null;
  const pinnedB = b && offered.has(b) ? b : null;

  /* Seed the slots with the first two heads so the bar is usable on first open.
     Only ever fills an empty or stale slot — a valid pin is never overwritten. */
  useEffect(() => {
    if (!entries.length) return;
    if (!pinnedA) setCompare('a', entries[0].id);
    if (!pinnedB) {
      const other = entries.find((e) => e.id !== (pinnedA ?? entries[0].id));
      if (other) setCompare('b', other.id);
    }
  }, [entries, pinnedA, pinnedB, setCompare]);

  /* `null` live means "the pack's own default head", which is the A slot's
     mesh; treat it as A so the first press moves to B rather than re-selecting
     what is already drawn. */
  const isA = live === pinnedA || (live === null && pinnedA === entries[0]?.id);
  const isB = !isA && Boolean(live) && live === pinnedB;
  const target = isA ? pinnedB : pinnedA;

  /* Whichever slot is live decides the caption; with neither live (a stored id
     from another pack) fall back to the slot the button would leave for. */
  const liveTopo = headTopology(isA ? pinnedA : isB ? pinnedB : target);

  const slot = (side: 'a' | 'b', id: string | null, active: boolean) => {
    const topo = headTopology(id);
    return (
      <label className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center justify-between font-mono text-[10px] tracking-wider uppercase">
          <span className={active ? 'text-[#fff8ea]' : 'text-[#c9b796]'}>
            {side === 'a' ? 'A' : 'B'}
            {active && <span className="ml-1 text-[10px] text-[#9dc79d]">LIVE</span>}
          </span>
          {topo && (
            <span
              className={cn(
                'font-mono text-[10px]',
                topo.seamDeltas ? 'text-[#9dc79d]' : 'text-[#c9a06a]',
              )}
              title={`${topo.family} · ${topo.verts.toLocaleString()} vertices`}
            >
              {topo.verts.toLocaleString()}
            </span>
          )}
        </span>
        <select
          aria-label={`Head ${side.toUpperCase()}`}
          value={id ?? ''}
          onChange={(e) => setCompare(side, e.target.value || null)}
          className={cn(
            'h-7 min-h-[24px] w-full truncate rounded-sm border bg-black/50 px-1.5 text-[10px] font-mono outline-none focus:border-[#fff8ea]',
            active ? 'border-[#fff8ea] text-white' : 'border-white/20 text-[#c9c5ba]',
          )}
        >
          {entries.map((e) => (
            <option key={e.id} value={e.id} className="bg-[#12100d] text-[#e8d4af]">
              {e.label || e.file}
            </option>
          ))}
        </select>
      </label>
    );
  };

  return (
    <div className="flex flex-col gap-1.5 rounded-sm border border-white/10 bg-[#181920]/80 p-2.5">
      <div className="flex items-end gap-1.5">
        {slot('a', pinnedA, isA)}
        <button
          type="button"
          aria-label={`Apply head ${isA ? 'B' : 'A'}`}
          title={`Apply head ${isA ? 'B' : 'A'}`}
          disabled={!target}
          onClick={() => target && setAssets({ headMesh: target })}
          className="flex h-7 min-h-[24px] w-8 shrink-0 items-center justify-center rounded-sm border border-white/20 bg-black/40 text-sm text-[#e8d4af] transition-colors hover:border-[#fff8ea] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#fff8ea] disabled:opacity-40"
        >
          <span aria-hidden>⇄</span>
        </button>
        {slot('b', pinnedB, isB)}
      </div>
      <p className="font-mono text-[10px] leading-tight text-[#8c8891]">
        {liveTopo?.seamDeltas
          ? 'Neck taper active · 11761-indexed deltas'
          : 'Ring-0 collar only · no baked taper'}
      </p>
    </div>
  );
}
