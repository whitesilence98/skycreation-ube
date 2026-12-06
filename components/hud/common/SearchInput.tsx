'use client';

import React from 'react';
import { cn } from '@/lib/cn';

export interface SearchInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  className,
  autoFocus = false,
}: SearchInputProps) {
  return (
    <div
      className={cn(
        'group flex min-h-8 w-full items-center gap-2 rounded border border-outline-variant bg-surface px-2.5 py-1 text-[12px] font-body leading-none transition-colors duration-150',
        'focus-within:border-primary',
        className,
      )}
    >
      {/* Magnifying Glass Icon */}
      <svg
        className="h-3.5 w-3.5 shrink-0 text-on-surface-variant transition-colors group-focus-within:text-primary"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>

      {/* Text Input */}
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onChange('');
          }
        }}
        placeholder={placeholder}
        autoFocus={autoFocus}
        spellCheck={false}
        className="w-full min-w-0 bg-transparent text-[12px] font-body text-on-surface outline-none placeholder:text-on-surface-variant"
      />

      {/* Clear Button when Query Exists */}
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => onChange('')}
          title="Clear search (Esc)"
          aria-label="Clear search"
          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-black/60 text-[10px] leading-none text-[#d2cab9] transition-colors hover:bg-[#f2dcae]/25 hover:text-[#fffdf6]"
        >
          ✕
        </button>
      )}
    </div>
  );
}
