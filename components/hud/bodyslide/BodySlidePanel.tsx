'use client';

import { useState, useMemo, useCallback } from 'react';
import { useCharacter } from '@/lib/store';
import { ANATOMY_BY_ID, type AnatomyParamId } from '@/lib/anatomy/params';
import { BracketSlider } from '@/components/hud/common/BracketSlider';
import { HudSlider } from '@/components/hud/HudSlider';
import { useBodySlideStore } from '@/lib/bodyslide/store';
import { NECOCO_CATEGORIES, type BodySlideCategory, type BodySlideSliderDef } from '@/lib/bodyslide/categories';
import { beginPhysiqueEdit, endPhysiqueEdit, recordPhysiqueStep } from '@/lib/bodyslide/physiqueHistory';
import { cn } from '@/lib/cn';

/** Skeleton scale sliders preserved at the top of BodySlide (RaceMenu / bodyScale parity). */
const SKELETON_PROPORTIONS: { id: AnatomyParamId; label: string }[] = [
  { id: 'body.heightCm', label: 'HEIGHT' },
  { id: 'body.headScale', label: 'HEAD SCALE' },
  { id: 'body.armLength', label: 'ARM LENGTH' },
  { id: 'body.legLength', label: 'LEG LENGTH' },
  { id: 'body.shoulderWidth', label: 'SHOULDER WIDTH' },
];

export interface BodySlidePanelProps {
  activeSection?: string | null;
  categoryFilter?: (cat: BodySlideCategory) => boolean;
  hideSkeletonHeader?: boolean;
}

const SECTION_CATEGORY_MAP: Record<string, string[]> = {
  boobs_breasts: ['1. Necoco Boob', 'Boobs'],
  nipples: ['Nipples'],
  upper_torso: ['Upper Torso', 'Upper Torso Muscles'],
  lower_torso: ['Lower Torso', 'Lower Torso Muscles'],
  hips_glutes: ['Hips', 'Glutes'],
  legs_calves: ['Legs and Feet', 'Legs and Feet Muscles'],
  back_shoulders: ['Back', 'Back Muscles', 'Shoulders and Arms', 'Arms+Shoulders Muscles'],
  necoco_specials: [
    '2. Necoco Sliders Overall',
    '3. Necoco Body',
    '4. Necoco Body Addons',
    'Necoco Sliders Other',
    'Xtrem Sliders',
    'Presets and Important stuff',
    'Lewd Zone',
  ],
};

export function BodySlidePanel({ activeSection, categoryFilter, hideSkeletonHeader }: BodySlidePanelProps = {}) {
  // BodySlide store
  const sliders = useBodySlideStore((s) => s.sliders);
  const setSlider = useBodySlideStore((s) => s.setSlider);
  const resetSlider = useBodySlideStore((s) => s.resetSlider);

  // Search query state
  const [searchQuery, setSearchQuery] = useState('');

  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const cat of NECOCO_CATEGORIES) {
      if (cat.defaultHidden) continue;
      // When categoryFilter is active, expand all filtered categories by default for instant access
      initial[cat.name] = categoryFilter ? true : (cat.name.startsWith('1 -') || cat.name.startsWith('2 -') || cat.name.includes('Boob'));
    }
    return initial;
  });

  const effectiveFilter = useMemo(() => {
    if (categoryFilter) return categoryFilter;
    if (activeSection && SECTION_CATEGORY_MAP[activeSection]) {
      const allowed = new Set(SECTION_CATEGORY_MAP[activeSection]);
      return (cat: BodySlideCategory) => allowed.has(cat.name);
    }
    return undefined;
  }, [activeSection, categoryFilter]);

  // Filter out defaultHidden (e.g. Hide Thigh) to leave the core categories, applied with effectiveFilter if provided
  const categories = useMemo(() => {
    const base = NECOCO_CATEGORIES.filter((c) => !c.defaultHidden);
    return effectiveFilter ? base.filter(effectiveFilter) : base;
  }, [effectiveFilter]);

  // Filtered categories based on search
  const filteredCategories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return categories;

    return categories
      .map((cat) => {
        const matchingSliders = cat.sliders.filter(
          (s) =>
            s.displayName.toLowerCase().includes(query) ||
            s.name.toLowerCase().includes(query),
        );
        return {
          ...cat,
          sliders: matchingSliders,
        };
      })
      .filter((cat) => cat.sliders.length > 0);
  }, [categories, searchQuery]);

  const toggleCategory = useCallback((catName: string) => {
    setExpandedCats((prev) => ({
      ...prev,
      [catName]: !prev[catName],
    }));
  }, []);

  const expandAll = useCallback(() => {
    const next: Record<string, boolean> = {};
    for (const c of categories) next[c.name] = true;
    setExpandedCats(next);
  }, [categories]);

  const collapseAll = useCallback(() => {
    const next: Record<string, boolean> = {};
    for (const c of categories) next[c.name] = false;
    setExpandedCats(next);
  }, [categories]);

  const resetCategorySliders = useCallback(
    (category: BodySlideCategory) => {
      recordPhysiqueStep(() => {
        for (const s of category.sliders) {
          resetSlider(s.name);
        }
      });
    },
    [resetSlider],
  );

  return (
    <div className="flex flex-col gap-3 text-[#fffdfa]">
      {/* ── High-Poly Vertex Morph Sliders ────────────────────────── */}
      <div className="flex flex-col gap-2">
        {/* Search & Collapse Controls */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search 220+ body morphs..."
              className="w-full rounded-[2px] border border-[#f2dcae]/20 bg-black/40 px-2 py-1 pl-6 font-mono text-[10px] text-[#fffdfa] placeholder:text-[#bdb5a6] transition-all focus:border-[#f2dcae]/60 focus:bg-black/60 focus:outline-none min-h-[26px]"
            />
            <span className="absolute left-2 top-1.5 text-[10px] text-[#bdb5a6]">⌕</span>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center text-[12px] text-[#bdb5a6] hover:text-[#fffdfa] transition-colors"
                title="Clear search"
              >
                ×
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 font-mono text-[10px]">
            <button
              type="button"
              onClick={expandAll}
              className="rounded-[2px] border border-[#f2dcae]/15 bg-black/30 px-1.5 py-1 text-[#cfc7b6] transition-all hover:border-[#f2dcae]/35 hover:text-[#fffdfa] min-h-[26px]"
              title="Expand all categories"
            >
              EXPAND
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="rounded-[2px] border border-[#f2dcae]/15 bg-black/30 px-1.5 py-1 text-[#cfc7b6] transition-all hover:border-[#f2dcae]/35 hover:text-[#fffdfa] min-h-[26px]"
              title="Collapse all categories"
            >
              COLLAPSE
            </button>
          </div>
        </div>

        {/* Categories Accordion */}
        <div className="flex flex-col gap-1.5">
          {filteredCategories.length === 0 ? (
            <div className="rounded-[2px] border border-[#f2dcae]/10 bg-black/30 p-3 text-center font-mono text-[10px] text-[#bdb5a6]">
              No morph sliders matching &quot;{searchQuery}&quot;
            </div>
          ) : (
            filteredCategories.map((cat) => {
              const isExpanded = expandedCats[cat.name] ?? (effectiveFilter ? true : false);
              // Check how many sliders in this category are non-zero / modified from default
              const catActiveCount = cat.sliders.filter((s) => {
                const current = sliders[s.name] ?? s.defaultValue ?? 0;
                const baseline = s.defaultValue ?? 0;
                return Math.abs(current - baseline) > 0.001;
              }).length;

              return (
                <div
                  key={cat.name}
                  className="rounded-[2px] border border-[#f2dcae]/15 bg-black/25 overflow-hidden transition-all"
                >
                  {/* Category Header */}
                  <div
                    onClick={() => toggleCategory(cat.name)}
                    className="flex cursor-pointer items-center justify-between px-2.5 py-1.5 font-mono text-[10px] transition-all hover:bg-[#f2dcae]/10 select-none min-h-[30px]"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#f2dcae] transition-transform">
                        {isExpanded ? '▼' : '▶'}
                      </span>
                      <span className="font-semibold uppercase tracking-wider text-[#e6decb]">
                        {formatCategoryName(cat.name)}
                      </span>
                      <span className="text-[10px] text-[#bdb5a6]">({cat.sliders.length})</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {catActiveCount > 0 && (
                        <span className="rounded-[2px] bg-[#f2dcae]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#fff8ea]">
                          {catActiveCount} active
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          resetCategorySliders(cat);
                        }}
                        className="min-h-[24px] px-1 text-[10px] text-[#bdb5a6] transition-colors hover:text-[#d09e88]"
                        title={`Reset ${cat.name} sliders`}
                      >
                        RESET
                      </button>
                    </div>
                  </div>

                  {/* Category Sliders List */}
                  {isExpanded && (
                    <div className="flex flex-col gap-1 border-t border-[#f2dcae]/10 bg-black/40 p-2">
                      {cat.sliders.map((s) => (
                        <MorphSliderRow key={s.name} slider={s} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/** Individual BodySlide Morph Slider Row */
function MorphSliderRow({ slider }: { slider: BodySlideSliderDef }) {
  const value = useBodySlideStore((s) => s.sliders[slider.name] ?? slider.defaultValue ?? 0);
  const setSlider = useBodySlideStore((s) => s.setSlider);
  const resetSlider = useBodySlideStore((s) => s.resetSlider);

  const min = slider.min ?? -100;
  const max = slider.max ?? 100;
  const rounded = Math.round(value);
  const display = `${rounded === 0 ? 0 : rounded}%`;

  return (
    <div
      onDoubleClick={() => recordPhysiqueStep(() => resetSlider(slider.name))}
      className="cursor-pointer mb-1.5"
      title={`Double-click to reset ${slider.displayName}`}
    >
      <BracketSlider
        label={slider.displayName}
        min={min}
        max={max}
        step={1}
        value={value}
        display={display}
        onChangeStart={beginPhysiqueEdit}
        onChange={(v) => setSlider(slider.name, v)}
        onChangeEnd={endPhysiqueEdit}
      />
    </div>
  );
}

/** Individual Skeleton Scale Slider Row (Height, Head Scale, etc.) */
function SkeletonSlider({ id, label }: { id: AnatomyParamId; label: string }) {
  const p = ANATOMY_BY_ID[id];
  const value = useCharacter((st) => st.anatomy[id] ?? p?.default ?? 0);
  if (!p) return null;
  const isHeight = id === 'body.heightCm';

  return (
    <div
      onDoubleClick={() => recordPhysiqueStep(() => useCharacter.getState().setAnatomy(id, p.default))}
      className="cursor-pointer mb-1.5"
    >
      <BracketSlider
        label={label}
        min={p.min}
        max={p.max}
        step={p.step}
        value={value}
        display={isHeight ? `${Math.round(value)} cm` : `${Math.round(value)}%`}
        onChangeStart={beginPhysiqueEdit}
        onChange={(v) => useCharacter.getState().setAnatomy(id, v)}
        onChangeEnd={endPhysiqueEdit}
      />
    </div>
  );
}

/** Human-friendly format for category names */
function formatCategoryName(raw: string): string {
  return raw
    .replace(/\s*\(Use this for Customizing\)/i, '')
    .replace(/\s*\(Use with Necoco Body\)/i, '')
    .trim();
}
