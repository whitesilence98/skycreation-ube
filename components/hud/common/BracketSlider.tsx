'use client';

import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

export interface BracketSliderProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  display?: string;
  unit?: string;
  disabled?: boolean;
  title?: string;
  onChange: (v: number) => void;
  onChangeStart?: () => void;
  onChangeEnd?: () => void;
}

export function BracketSlider({
  label,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  display,
  unit = '%',
  disabled = false,
  title,
  onChange,
  onChangeStart,
  onChangeEnd,
}: BracketSliderProps) {
  const isNormalized = max <= 1 && min >= -1;
  const displayValue = Math.round(value * (isNormalized ? 100 : 1));
  const [draft, setDraft] = useState(String(displayValue));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) {
      setDraft(String(displayValue));
    }
  }, [displayValue, editing]);

  const span = max - min || 1;
  const clampedValue = Math.max(min, Math.min(max, value));
  const pct = Math.max(0, Math.min(100, ((clampedValue - min) / span) * 100));
  const readout = display ?? `${displayValue}${unit}`;

  const commitDraft = () => {
    setEditing(false);
    const parsed = Number(draft.replace(/%/g, '').trim());
    if (!Number.isFinite(parsed)) {
      setDraft(String(displayValue));
      return;
    }
    const clampedPct = Math.max(-1000, Math.min(1000, parsed));
    const nextVal = isNormalized ? clampedPct / 100 : clampedPct;
    onChange(nextVal);
    setDraft(String(Math.round(clampedPct)));
  };

  return (
    <div
      className={cn('block w-full space-y-1.5 select-none', disabled && 'opacity-40 cursor-not-allowed')}
      title={title}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-body text-[12px] text-on-surface-variant truncate">{label}</span>
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="text"
            inputMode="decimal"
            disabled={disabled}
            aria-label={`${label} value`}
            value={editing ? draft : String(displayValue)}
            onFocus={(e) => {
              setEditing(true);
              setDraft(String(displayValue));
              e.currentTarget.select();
            }}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setEditing(false);
                setDraft(String(displayValue));
                e.currentTarget.blur();
              }
            }}
            className="w-[54px] rounded-sm border border-white/10 bg-[#16171d]/90 px-1.5 py-0.5 text-right font-mono text-[11px] tabular-nums text-on-surface transition-colors focus:border-[#D6B884] focus:outline-none disabled:cursor-not-allowed"
          />
          {unit && <span className="font-mono text-[10px] text-on-surface-variant/80">{unit}</span>}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={clampedValue}
        disabled={disabled}
        aria-label={label}
        aria-valuetext={readout}
        onPointerDown={() => {
          if (!disabled) onChangeStart?.();
        }}
        onPointerUp={() => {
          if (!disabled) onChangeEnd?.();
        }}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-range w-full cursor-pointer disabled:cursor-not-allowed"
        style={{
          background: `linear-gradient(to right, #D6B884 0%, #D6B884 ${pct}%, rgba(255,255,255,0.12) ${pct}%, rgba(255,255,255,0.12) 100%)`,
        }}
      />
    </div>
  );
}
