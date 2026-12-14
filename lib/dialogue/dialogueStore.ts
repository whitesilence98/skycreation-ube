'use client';

import { useEffect } from 'react';
import { create } from 'zustand';
import { Story } from 'inkjs';
import { useGameMode } from '../gameModeStore';

export interface DialogueChoice {
  index: number;
  text: string;
}

export interface DialogueState {
  isOpen: boolean;
  speaker: string;
  text: string;
  choices: DialogueChoice[];
  canContinue: boolean;
  story: Story | null;
  startDialogue: (speaker: string, storyJson?: Record<string, unknown>) => void;
  choose: (index: number) => void;
  advance: () => void;
  closeDialogue: () => void;
}

export const GYM_TRAINER_STORY: Record<string, unknown> = {
  inkVersion: 21,
  root: [
    [
      '^Welcome to the studio gym! Ready to get moving, or want a quick tour of the floor?',
      '\n',
      [
        'ev',
        { '^->': '0.2.$r1' },
        { 'temp=': '$r' },
        'str',
        { '->': '.^.s' },
        [{ '#n': '$r1' }],
        '/str',
        '/ev',
        { '*': '0.c-0', flg: 18 },
        { s: ['^Start a workout', { '->': '$r', var: true }, null] },
      ],
      [
        'ev',
        { '^->': '0.3.$r1' },
        { 'temp=': '$r' },
        'str',
        { '->': '.^.s' },
        [{ '#n': '$r1' }],
        '/str',
        '/ev',
        { '*': '0.c-1', flg: 18 },
        { s: ['^Show me the equipment', { '->': '$r', var: true }, null] },
      ],
      [
        'ev',
        { '^->': '0.4.$r1' },
        { 'temp=': '$r' },
        'str',
        { '->': '.^.s' },
        [{ '#n': '$r1' }],
        '/str',
        '/ev',
        { '*': '0.c-2', flg: 18 },
        { s: ['^Just looking around', { '->': '$r', var: true }, null] },
      ],
      {
        'c-0': [
          'ev',
          { '^->': '0.c-0.$r2' },
          '/ev',
          { 'temp=': '$r' },
          { '->': '0.2.s' },
          [{ '#n': '$r2' }],
          '\n',
          '^Great energy! Let us warm up on the treadmill first, then hit the dumbbell rack for three clean sets.',
          '\n',
          'end',
          { '#f': 5 },
        ],
        'c-1': [
          'ev',
          { '^->': '0.c-1.$r2' },
          '/ev',
          { 'temp=': '$r' },
          { '->': '0.3.s' },
          [{ '#n': '$r2' }],
          '\n',
          '^We have a cardio treadmill on the west side, an open stretching mat in the center, and free weights along the east rack.',
          '\n',
          'end',
          { '#f': 5 },
        ],
        'c-2': [
          'ev',
          { '^->': '0.c-2.$r2' },
          '/ev',
          { 'temp=': '$r' },
          { '->': '0.4.s' },
          [{ '#n': '$r2' }],
          '\n',
          '^Take your time. Come find me whenever you want to start a session.',
          '\n',
          'end',
          { '#f': 5 },
        ],
      },
    ],
    'done',
    { '#f': 1 },
  ],
  listDefs: {},
};

type GameModeSend = ReturnType<typeof useGameMode>['send'];
let gameModeSend: GameModeSend | null = null;

/**
 * Mount once inside a React component (e.g. DialogueOverlay) so store actions
 * stay synced with `useGameMode` from `lib/gameModeStore.ts`.
 */
export function useDialogueGameModeSync() {
  const { send } = useGameMode();
  useEffect(() => {
    gameModeSend = send;
    return () => {
      if (gameModeSend === send) {
        gameModeSend = null;
      }
    };
  }, [send]);
}

function readNextStep(story: Story): {
  text: string;
  choices: DialogueChoice[];
  canContinue: boolean;
} {
  let text = '';
  if (story.canContinue) {
    text = (story.Continue() ?? '').trim();
  }
  const choices: DialogueChoice[] = story.currentChoices.map((choice) => ({
    index: choice.index,
    text: choice.text.trim(),
  }));
  return {
    text,
    choices,
    canContinue: story.canContinue,
  };
}

export const useDialogueStore = create<DialogueState>((set, get) => ({
  isOpen: false,
  speaker: '',
  text: '',
  choices: [],
  canContinue: false,
  story: null,

  startDialogue(speaker: string, storyJson: Record<string, unknown> = GYM_TRAINER_STORY) {
    const story = new Story(storyJson);
    const step = readNextStep(story);
    gameModeSend?.({ type: 'talkToNpc', npcId: speaker });
    set({
      isOpen: true,
      speaker,
      story,
      text: step.text,
      choices: step.choices,
      canContinue: step.canContinue,
    });
  },

  choose(index: number) {
    const { story } = get();
    if (!story) return;
    story.ChooseChoiceIndex(index);
    const step = readNextStep(story);
    set({
      text: step.text,
      choices: step.choices,
      canContinue: step.canContinue,
    });
  },

  advance() {
    const { story, canContinue } = get();
    if (!story) return;
    if (canContinue) {
      const step = readNextStep(story);
      set({
        text: step.text,
        choices: step.choices,
        canContinue: step.canContinue,
      });
    } else {
      get().closeDialogue();
    }
  },

  closeDialogue() {
    if (get().isOpen) {
      gameModeSend?.({ type: 'dialogueEnded' });
    }
    set({
      isOpen: false,
      speaker: '',
      text: '',
      choices: [],
      canContinue: false,
      story: null,
    });
  },
}));
