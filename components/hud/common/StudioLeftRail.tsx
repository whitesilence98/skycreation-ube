'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface StudioLeftRailProps {
  id?: string;
  ariaLabel: string;
  children: ReactNode;
  className?: string;
  hidden?: boolean;
  inert?: boolean;
}

/**
 * Shared frameless left-side rail used by all 4 studio steps
 * (Preset, Body, Customize, Pose Studio / Expressions).
 * Floats cleanly over the left viewport gradient scrim with no outer card box.
 */
export function StudioLeftRail({
  id,
  ariaLabel,
  children,
  className,
  hidden,
  inert,
}: StudioLeftRailProps) {
  return (
    <aside
      id={id}
      aria-label={ariaLabel}
      hidden={hidden}
      inert={inert}
      className={cn(
        'fixed top-[68px] bottom-[68px] left-3 z-20 w-[310px] max-w-[calc(100vw-24px)] flex flex-col overflow-hidden pointer-events-auto',
        className,
      )}
    >
      {children}
    </aside>
  );
}
