'use client';

import { useEffect } from 'react';
import {
  useDialogueGameModeSync,
  useDialogueStore,
} from '@/lib/dialogue/dialogueStore';

export function DialogueOverlay() {
  useDialogueGameModeSync();

  const isOpen = useDialogueStore((s) => s.isOpen);
  const speaker = useDialogueStore((s) => s.speaker);
  const text = useDialogueStore((s) => s.text);
  const choices = useDialogueStore((s) => s.choices);
  const canContinue = useDialogueStore((s) => s.canContinue);
  const choose = useDialogueStore((s) => s.choose);
  const advance = useDialogueStore((s) => s.advance);
  const closeDialogue = useDialogueStore((s) => s.closeDialogue);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDialogue();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeDialogue]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-label={speaker ? `Dialogue with ${speaker}` : 'Dialogue'}
      className="pointer-events-auto fixed inset-x-0 bottom-6 z-50 mx-auto w-[min(92vw,640px)] px-3"
    >
      <div className="rounded-sm border border-white/10 bg-[#16171d]/92 p-4 text-white shadow-2xl backdrop-blur-md">
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <span className="inline-flex items-center rounded-sm border border-[#dfba73]/40 bg-[#1f2026]/90 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-[#eac87f]">
            {speaker || 'NPC'}
          </span>
          <button
            type="button"
            onClick={closeDialogue}
            className="min-h-[28px] rounded-sm px-2 text-xs text-white/60 transition-colors hover:bg-white/5 hover:text-white"
          >
            Esc · Close
          </button>
        </div>

        <div className="scrollbar-none mb-3.5 max-h-40 overflow-y-auto text-sm leading-relaxed text-white/95">
          {text}
        </div>

        {choices.length > 0 ? (
          <div className="scrollbar-none flex max-h-44 flex-col gap-1.5 overflow-y-auto">
            {choices.map((choice) => (
              <button
                key={choice.index}
                type="button"
                onClick={() => choose(choice.index)}
                className="flex min-h-[36px] w-full items-center justify-between rounded-sm border border-white/10 bg-[#1f2026]/80 px-3.5 py-2 text-left text-xs text-white/90 transition-all hover:border-[#dfba73]/50 hover:bg-[#272830] hover:text-white"
              >
                <span>{choice.text}</span>
                <span className="ml-2 text-xs text-[#eac87f]">›</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={advance}
              className="min-h-[36px] rounded-sm border border-[#dfba73]/50 bg-[#1f2026]/90 px-4 py-1.5 text-xs font-medium text-[#eac87f] transition-all hover:border-[#eac87f] hover:bg-[#272830]"
            >
              {canContinue ? 'Continue' : 'Close'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
