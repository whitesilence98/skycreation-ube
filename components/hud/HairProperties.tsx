'use client';

import React from 'react';
import { useCharacter } from '@/lib/store';
import { BracketSlider } from '@/components/hud/common/BracketSlider';
import { ColorStudio2D, type ColorSwatchItem } from '@/components/hud/common/ColorStudio2D';
import { cn } from '@/lib/cn';
import { HAIR_LIMITS, HAIR_OFFSET_METRES } from '@/lib/hair/settings';
import {
  CRANIUM_SHRINK_LIMITS,
  CRANIUM_BAND_LIMITS,
  CRANIUM_BAND_LABELS,
  CRANIUM_BAND_ORDER,
} from '@/lib/hair/craniumShrink';

export const HAIR_PALETTE_SWATCHES: ColorSwatchItem[] = [
  { name: 'Raven Black', hex: '#110e0c' },
  { name: 'Espresso', hex: '#1c1512' },
  { name: 'Dark Chestnut', hex: '#2b1d16' },
  { name: 'Mocha Brown', hex: '#3d281e' },
  { name: 'Warm Chocolate', hex: '#523829' },
  { name: 'Auburn Bronze', hex: '#633722' },
  { name: 'Deep Copper', hex: '#7b3d22' },
  { name: 'Spiced Rust', hex: '#8c482c' },
  { name: 'Caramel Amber', hex: '#9e673a' },
  { name: 'Honey Blonde', hex: '#b5834f' },
  { name: 'Golden Wheat', hex: '#cca368' },
  { name: 'Ash Blonde', hex: '#a6977e' },
  { name: 'Platinum Ice', hex: '#d9d0c1' },
  { name: 'Silver Frost', hex: '#9ea2a6' },
  { name: 'Charcoal Grey', hex: '#403d3c' },
  { name: 'Chromatic Rainbow', hex: 'chromatic' },
];

export function HairProperties() {
  const hair = useCharacter((s) => s.hair);
  const setHair = useCharacter((s) => s.setHair);
  const linkBrowToHair = useCharacter((s) => s.linkBrowToHair);
  const setLinkBrowToHair = useCharacter((s) => s.setLinkBrowToHair);
  const showScalp = useCharacter((s) => s.showScalp);
  const setShowScalp = useCharacter((s) => s.setShowScalp);
  const craniumShrinkMm = useCharacter((s) => s.craniumShrinkMm);
  const setCraniumShrinkMm = useCharacter((s) => s.setCraniumShrinkMm);
  const craniumBands = useCharacter((s) => s.craniumBands);
  const setCraniumBand = useCharacter((s) => s.setCraniumBand);
  const resetCraniumBands = useCharacter((s) => s.resetCraniumBands);
  const showToast = useCharacter((s) => s.showToast);

  const hairTone = hair.tone || '#b5834f';
  const hairAlpha = hair.alpha ?? 1.0;
  const hairGloss = hair.gloss ?? 0.5;
  const hairOffset = hair.hairOffset ?? 0;
  /* The slider reads in millimetres, which is what the user sees move; the
     stored value stays in neutral slider units so presets survive a retune of
     `HAIR_OFFSET_METRES`. A unit is 1.5 mm, so an integer step can land on a
     half millimetre. */
  const offsetMm = hairOffset * HAIR_OFFSET_METRES * 1000;

  return (
    <div className="flex flex-col gap-3 pt-1">
      {/* ── Subheader with Quick Actions ── */}
      <div className="flex items-center justify-between border-b border-[#f2dcae]/14 pb-1">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-[#fffdfa]">
          HAIR PROPERTIES
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const next = !linkBrowToHair;
              setLinkBrowToHair(next);
              showToast?.(next ? '✦ BROW COLOR LINKED TO HAIR' : '✧ BROW COLOR UNLINKED (CUSTOM)');
            }}
            title={
              linkBrowToHair
                ? 'Brows synchronize with hair color. Click to unlock custom brow color.'
                : 'Brows are custom. Click to link brow color to hair.'
            }
            className={cn(
              'flex items-center gap-1 border px-1.5 py-0.5 text-[9px] font-mono tracking-wider transition-colors',
              linkBrowToHair
                ? 'border-[#fff8ea] bg-[#f2dcae]/15 text-[#fff8ea]'
                : 'border-[#463a2e] text-[#bdb5a6] hover:border-[#7a6952] hover:text-[#d8c9ad]',
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                linkBrowToHair ? 'bg-[#fff8ea] shadow-[0_0_4px_#fff8ea]' : 'bg-[#bbb2a3]/40',
              )}
            />
            <span>{linkBrowToHair ? 'BROWS LINKED' : 'BROWS UNLINKED'}</span>
          </button>
          <button
            type="button"
            onClick={() => setHair({ tone: '#ffffff' })}
            title="Reset to original authored hair texture"
            className={cn(
              'border px-1.5 py-0.5 text-[9px] font-mono tracking-wider transition-colors',
              hairTone.toLowerCase() === '#ffffff'
                ? 'border-[#fff8ea] bg-[#f2dcae]/20 text-[#f0e6d4]'
                : 'border-[#463a2e] text-[#bdb5a6] hover:border-[#7a6952] hover:text-[#d8c9ad]',
            )}
          >
            [ORIGINAL]
          </button>
        </div>
      </div>

      {/* 2D SV Box, Hue/Tone Bars, 16 Swatches, RGB & HEX */}
      <ColorStudio2D
        color={hairTone}
        onChange={(hex) => setHair({ tone: hex })}
        swatches={HAIR_PALETTE_SWATCHES}
        swatchCols={8}
      />

      {/* Fit + fine-tuning: HEIGHT, OPACITY, GLOSS */}
      <div className="flex flex-col gap-2 pt-0.5">
        <BracketSlider
          label="HAIR HEIGHT"
          value={hairOffset}
          min={HAIR_LIMITS.hairOffset[0]}
          max={HAIR_LIMITS.hairOffset[1]}
          step={1}
          display={offsetMm === 0 ? 'NEUTRAL' : `${offsetMm > 0 ? '+' : ''}${offsetMm.toFixed(1)}mm`}
          onChange={(v) => setHair({ hairOffset: v })}
        />
        <BracketSlider
          label="HAIR OPACITY"
          value={hairAlpha}
          min={0.05}
          max={1.0}
          step={0.01}
          onChange={(v) => setHair({ alpha: v })}
        />
        <BracketSlider
          label="HAIR GLOSS"
          value={hairGloss}
          min={0.0}
          max={1.0}
          step={0.01}
          onChange={(v) => setHair({ gloss: v })}
        />
        <button
          type="button"
          onClick={() => {
            const next = !showScalp;
            setShowScalp(next);
            showToast?.(next ? 'Hairline & scalp cap visible' : 'Hairline & scalp cap hidden');
          }}
          className={cn(
            'mt-1 flex w-full items-center justify-between border px-2.5 py-1.5 rounded-sm text-[11px] font-mono tracking-wider transition-colors',
            showScalp
              ? 'border-[#fff8ea] bg-[#f2dcae]/15 text-[#fffdf6]'
              : 'border-white/10 bg-black/30 text-[#8a8793] hover:border-white/30 hover:text-white'
          )}
        >
          <span className="flex items-center gap-2">
            <span
              className={cn(
                'h-2 w-2 rounded-full transition-colors',
                showScalp ? 'bg-[#fff8ea] shadow-[0_0_5px_#fff8ea]' : 'bg-neutral-600'
              )}
            />
            SCALP CAP
          </span>
          <span className="text-[10px] font-semibold uppercase text-[#f7e6c4]">
            {showScalp ? 'VISIBLE' : 'HIDDEN'}
          </span>
        </button>
        <BracketSlider
          label="CRANIUM SHRINK"
          value={craniumShrinkMm}
          min={CRANIUM_SHRINK_LIMITS.min}
          max={CRANIUM_SHRINK_LIMITS.max}
          step={CRANIUM_SHRINK_LIMITS.step}
          display={craniumShrinkMm === 0 ? 'OFF' : `-${craniumShrinkMm}mm`}
          onChange={setCraniumShrinkMm}
        />
        {/* Six band edges of the cranium mask, live. Metres in state, mm on the
            readout so the numbers match how the shrink itself is dialled in. */}
        {CRANIUM_BAND_ORDER.map((key) => {
          const [min, max] = CRANIUM_BAND_LIMITS[key];
          const mm = craniumBands[key] * 1000;
          return (
            <BracketSlider
              key={key}
              label={CRANIUM_BAND_LABELS[key]}
              value={craniumBands[key]}
              min={min}
              max={max}
              step={0.001}
              display={`${mm >= 0 ? '+' : ''}${mm.toFixed(0)}mm`}
              onChange={(v) => setCraniumBand(key, v)}
            />
          );
        })}
        <button
          type="button"
          onClick={() => {
            resetCraniumBands();
            showToast?.('Cranium mask bands reset');
          }}
          className="mt-1 flex w-full items-center justify-center border border-white/10 bg-black/30 px-2.5 py-1.5 rounded-sm text-[11px] font-mono tracking-wider text-[#8a8793] transition-colors hover:border-[#fff8ea]/60 hover:text-white min-h-6"
        >
          RESET CRANIUM BANDS
        </button>
      </div>
    </div>
  );
}
