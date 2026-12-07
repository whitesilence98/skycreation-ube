'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { cn } from '@/lib/cn';
import { hexToRgb, rgbToHex, rgbToHsv, hsvToRgb } from '@/components/hud/common/ColorStudio2D';

export interface WuxiaColorPicker2DProps {
  color: string;
  onChange: (hex: string) => void;
  alpha?: number;
  onAlphaChange?: (alpha: number) => void;
  onReset?: () => void;
  /** Optional inline action rendered next to the reset button (e.g. Link Brow Color pill). */
  extraAction?: React.ReactNode;
  /** Optional header title (defaults to "Color Studio"). Pass null to hide header. */
  title?: string | null;
  className?: string;
}

const DEFAULT_RECENT_COLORS = ['#F2F4F8', '#D6B884', '#949CA9', '#252932'];

/**
 * Compact 2D Color Studio matching Stitch 02c_customize_hairstyle_color_studio:
 * - Header: "Color Studio" + live #HEX monospace readout
 * - Left: 12px x 200px vertical rainbow Hue bar with 14px circular ring thumb
 * - Right: 200px tall 2D Saturation / Value canvas with 16px target reticle
 * - Bottom: 4 circular recently-used swatches + optional extraAction + 28x28 Reset icon button
 */
export function WuxiaColorPicker2D({
  color,
  onChange,
  alpha,
  onAlphaChange,
  onReset,
  extraAction,
  title = 'Color Studio',
  className,
}: WuxiaColorPicker2DProps) {
  const [hsv, setHsv] = useState<[number, number, number]>(() => {
    const [r, g, b] = hexToRgb(color || '#B8BDC7');
    return rgbToHsv(r, g, b);
  });

  const [recentColors, setRecentColors] = useState<string[]>(DEFAULT_RECENT_COLORS);

  useEffect(() => {
    if (color) {
      const [r, g, b] = hexToRgb(color);
      setHsv(rgbToHsv(r, g, b));
    }
  }, [color]);

  const updateFromHsv = useCallback(
    (newHsv: [number, number, number]) => {
      setHsv(newHsv);
      const [newR, newG, newB] = hsvToRgb(newHsv[0], newHsv[1], newHsv[2]);
      const hex = rgbToHex(newR, newG, newB);
      onChange(hex);
    },
    [onChange],
  );

  const commitRecentColor = useCallback((hex: string) => {
    setRecentColors((prev) => {
      const upper = hex.toUpperCase();
      const filtered = prev.filter((c) => c !== upper);
      return [upper, ...filtered].slice(0, 4);
    });
  }, []);

  // 1. Vertical Hue Slider Dragging
  const vHueRef = useRef<HTMLDivElement>(null);
  const [draggingHue, setDraggingHue] = useState(false);

  const handleHuePointer = useCallback(
    (e: React.PointerEvent<HTMLDivElement> | PointerEvent) => {
      if (!vHueRef.current) return;
      const rect = vHueRef.current.getBoundingClientRect();
      const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
      const h = (y / rect.height) * 360;
      updateFromHsv([h, hsv[1], hsv[2]]);
    },
    [hsv, updateFromHsv],
  );

  useEffect(() => {
    if (!draggingHue) return;
    const onMove = (e: PointerEvent) => handleHuePointer(e);
    const onUp = () => {
      setDraggingHue(false);
      const [newR, newG, newB] = hsvToRgb(hsv[0], hsv[1], hsv[2]);
      commitRecentColor(rgbToHex(newR, newG, newB));
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingHue, handleHuePointer, hsv, commitRecentColor]);

  // 2. 2D Saturation / Value Canvas Dragging
  const svBoxRef = useRef<HTMLDivElement>(null);
  const [draggingSv, setDraggingSv] = useState(false);

  const handleSvPointer = useCallback(
    (e: React.PointerEvent<HTMLDivElement> | PointerEvent) => {
      if (!svBoxRef.current) return;
      const rect = svBoxRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
      const s = x / rect.width;
      const v = 1 - y / rect.height;
      updateFromHsv([hsv[0], s, v]);
    },
    [hsv, updateFromHsv],
  );

  useEffect(() => {
    if (!draggingSv) return;
    const onMove = (e: PointerEvent) => handleSvPointer(e);
    const onUp = () => {
      setDraggingSv(false);
      const [newR, newG, newB] = hsvToRgb(hsv[0], hsv[1], hsv[2]);
      commitRecentColor(rgbToHex(newR, newG, newB));
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingSv, handleSvPointer, hsv, commitRecentColor]);

  // 3. Vertical Alpha Slider Dragging (when onAlphaChange is provided)
  const vAlphaRef = useRef<HTMLDivElement>(null);
  const [draggingAlpha, setDraggingAlpha] = useState(false);

  const handleAlphaPointer = useCallback(
    (e: React.PointerEvent<HTMLDivElement> | PointerEvent) => {
      if (!vAlphaRef.current || !onAlphaChange) return;
      const rect = vAlphaRef.current.getBoundingClientRect();
      const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
      const nextAlpha = Math.round((1 - y / rect.height) * 100) / 100;
      onAlphaChange(Math.max(0.05, Math.min(1, nextAlpha)));
    },
    [onAlphaChange],
  );

  useEffect(() => {
    if (!draggingAlpha) return;
    const onMove = (e: PointerEvent) => handleAlphaPointer(e);
    const onUp = () => setDraggingAlpha(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingAlpha, handleAlphaPointer]);

  const pureHueRgb = hsvToRgb(hsv[0], 1, 1);
  const pureHueHex = rgbToHex(pureHueRgb[0], pureHueRgb[1], pureHueRgb[2]);
  const displayHex = (color || '#FFFFFF').toUpperCase();

  return (
    <div className={cn('space-y-3 select-none', className)}>
      {title !== null && (
        <div className="flex items-center justify-between">
          <span className="font-label text-label-lg text-on-surface">{title}</span>
          <span className="font-mono text-mono-xs text-on-surface-variant tabular-nums">
            {displayHex}
            {typeof alpha === 'number' ? ` · ${Math.round(alpha * 100)}%` : ''}
          </span>
        </div>
      )}

      {/* 12px Vertical Rainbow Hue Bar + Alpha Bar + Square Saturation/Value Canvas */}
      <div className="flex items-center justify-center gap-3">
        <div
          ref={vHueRef}
          onPointerDown={(e) => {
            setDraggingHue(true);
            handleHuePointer(e);
          }}
          className="relative h-[200px] w-3 shrink-0 cursor-pointer rounded-full border border-outline-variant"
          style={{
            background:
              'linear-gradient(to bottom, #ff4d4d 0%, #ffd24d 17%, #4dff6b 33%, #4dffff 50%, #4d79ff 67%, #d24dff 83%, #ff4d4d 100%)',
          }}
          role="slider"
          aria-label="Hair hue"
          aria-valuenow={Math.round(hsv[0])}
          aria-valuemin={0}
          aria-valuemax={360}
          tabIndex={0}
        >
          <span
            className="pointer-events-none absolute left-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-on-surface bg-surface"
            style={{ top: `${(hsv[0] / 360) * 100}%` }}
          />
        </div>

        {onAlphaChange && (
          <div
            ref={vAlphaRef}
            onPointerDown={(e) => {
              setDraggingAlpha(true);
              handleAlphaPointer(e);
            }}
            className="relative h-[200px] w-3 shrink-0 cursor-pointer rounded-full border border-outline-variant"
            style={{
              backgroundImage: `linear-gradient(to bottom, ${displayHex}, transparent), repeating-conic-gradient(#262a34 0% 25%, #14161c 0% 50%)`,
              backgroundSize: '100% 100%, 8px 8px',
            }}
            role="slider"
            aria-label="Color alpha"
            aria-valuenow={Math.round((alpha ?? 1) * 100)}
            aria-valuemin={5}
            aria-valuemax={100}
            tabIndex={0}
          >
            <span
              className="pointer-events-none absolute left-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-on-surface bg-surface"
              style={{ top: `${(1 - Math.max(0.05, Math.min(1, alpha ?? 1))) * 100}%` }}
            />
          </div>
        )}

        <div
          ref={svBoxRef}
          onPointerDown={(e) => {
            setDraggingSv(true);
            handleSvPointer(e);
          }}
          className="relative aspect-square w-full max-w-[200px] cursor-crosshair overflow-hidden rounded border border-outline-variant"
          style={{ backgroundColor: pureHueHex }}
          role="region"
          aria-label="Saturation and value picker"
        >
          <div
            className="absolute inset-0"
            style={{
              background: 'linear-gradient(to right, #F2F4F8, transparent)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background: 'linear-gradient(to bottom, transparent, #111318)',
            }}
          />
          <span
            className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-on-surface shadow-[0_0_4px_rgba(0,0,0,0.75)]"
            style={{
              left: `${hsv[1] * 100}%`,
              top: `${(1 - hsv[2]) * 100}%`,
            }}
          />
        </div>
      </div>

      {/* Saved Colors Swatches + Extra Action + Reset */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-1.5" aria-label="Saved colors">
          {recentColors.slice(0, 4).map((hex, idx) => {
            const isSelected = displayHex === hex.toUpperCase();
            return (
              <button
                key={`${hex}-${idx}`}
                type="button"
                onClick={() => {
                  const [r, g, b] = hexToRgb(hex);
                  setHsv(rgbToHsv(r, g, b));
                  onChange(hex);
                }}
                className={cn(
                  'h-5 w-5 rounded-full transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
                  isSelected
                    ? 'border-2 border-primary'
                    : 'border border-outline-variant hover:border-on-surface-variant',
                )}
                style={{ backgroundColor: hex }}
                title={`Apply ${hex}`}
                aria-label={`Recent color ${hex}`}
              />
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {extraAction}
          <button
            type="button"
            onClick={() => {
              if (onReset) {
                onReset();
              } else {
                onChange('#FFFFFF');
                const [r, g, b] = hexToRgb('#FFFFFF');
                setHsv(rgbToHsv(r, g, b));
              }
            }}
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-outline-variant bg-surface-container text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
            aria-label="Reset hair color"
            title="Reset hair color"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5 fill-none stroke-current"
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
