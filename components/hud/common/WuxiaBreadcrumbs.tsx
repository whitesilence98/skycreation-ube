'use client';

import React from 'react';
import { cn } from '@/lib/cn';

export interface WuxiaBreadcrumbsProps {
  category: string;
  subCategory?: string | null;
  onBack: () => void;
  className?: string;
}

/**
 * Reusable Wuxia Breadcrumb Header for Level 2 Drill-Down screens:
 * Category › Sub-Category with accessible back navigation and Escape support.
 */
export function WuxiaBreadcrumbs({
  category,
  subCategory,
  onBack,
  className,
}: WuxiaBreadcrumbsProps) {
  return (
    <nav
      className={cn('flex items-center justify-between gap-1.5 text-[12px] font-label select-none', className)}
      aria-label="Breadcrumb navigation"
    >
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[24px] items-center gap-1 py-1 px-1.5 -ml-1.5 rounded text-on-surface-variant transition-colors hover:text-on-surface focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary"
        title={`Return to ${category}`}
        aria-label={`Return to ${category}`}
      >
        <span className="text-[13px]">‹</span>
        <span>{category}</span>
        {subCategory && (
          <>
            <span className="text-on-surface-variant" aria-hidden>
              ›
            </span>
            <span className="text-on-surface font-medium truncate" aria-current="page">
              {subCategory}
            </span>
          </>
        )}
      </button>
      <kbd className="font-mono text-[10px] text-on-surface-variant px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant shrink-0">
        Esc
      </kbd>
    </nav>
  );
}
