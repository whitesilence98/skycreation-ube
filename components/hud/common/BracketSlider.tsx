'use client';

import React from 'react';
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
  const span = max - min || 1;
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100));
  const readout = display ?? `${Math.round(value * (max <= 1 ? 100 : 1))}${unit}`;

  return (
    <label
      className={cn('block w-full space-y-1.5 select-none', disabled && 'opacity-40 cursor-not-allowed')}
      title={title}
    >
      <div className="flex items-center justify-between">
        <span className="font-body text-[12px] text-on-surface-variant">{label}</span>
        <span className="font-mono text-[11px] text-on-surface tabular-nums">{readout}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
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
    </label>
  );
}
