'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { routeForStep } from '@/lib/appRouter';
import { editorCategory } from '@/lib/faceControls';
import { useCharacter, type StudioStep } from '@/lib/store';
import { cn } from '@/lib/cn';

const STEPS: ReadonlyArray<{ id: StudioStep; num: string; label: string }> = [
  { id: 'preset', num: '01', label: 'Preset' },
  { id: 'body', num: '02', label: 'Body' },
  { id: 'customize', num: '03', label: 'Customize' },
  { id: 'export', num: '04', label: 'Pose Studio' },
];

export function StudioStepper() {
  const router = useRouter();
  const studioStep = useCharacter((s) => s.studioStep);
  const currentIdx = STEPS.findIndex((s) => s.id === studioStep);

  const handleSelectStep = (step: StudioStep) => {
    const state = useCharacter.getState();
    router.push(routeForStep(step, editorCategory(state.primaryTab)));
    if (state.cameraLockMode === 'locked') {
      if (step === 'preset') state.setCameraFraming('mid');
      else if (step === 'body') state.setCameraFraming('body');
      else if (step === 'customize') state.setCameraFraming('auto');
      else if (step === 'export') state.setCameraFraming('body');
    }
  };

  return (
    <nav
      aria-label="Character creation steps"
      className="inline-flex items-center h-[36px] px-2.5 rounded-md bg-surface-container-low/85 backdrop-blur-[18px] border border-outline-variant gap-1.5 select-none"
    >
      {STEPS.map((step, idx) => {
        const active = step.id === studioStep;
        const completed = idx < currentIdx;
        return (
          <React.Fragment key={step.id}>
            {idx > 0 && (
              <span
                className={cn(
                  'w-4 h-px transition-colors',
                  idx <= currentIdx ? 'bg-primary/60' : 'bg-outline-variant',
                )}
                aria-hidden="true"
              />
            )}
            <button
              type="button"
              aria-current={active ? 'step' : undefined}
              onClick={() => handleSelectStep(step.id)}
              className={cn(
                'inline-flex items-center gap-1.5 min-h-[28px] px-2 rounded-sm transition-all',
                active
                  ? 'bg-surface-container border border-primary text-on-surface'
                  : completed
                    ? 'text-primary/90 hover:bg-surface-container hover:text-on-surface border border-transparent'
                    : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface border border-transparent',
              )}
            >
              <span
                className={cn(
                  'font-mono text-[10px] tabular-nums',
                  active ? 'text-primary' : completed ? 'text-primary/80' : 'text-on-surface-variant/70',
                )}
              >
                {step.num}
              </span>
              <span className="font-label text-[11px] font-medium whitespace-nowrap">
                {step.label}
              </span>
            </button>
          </React.Fragment>
        );
      })}
    </nav>
  );
}
