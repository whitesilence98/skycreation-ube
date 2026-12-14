'use client';

/**
 * Top-level game-mode state machine: Explore / Dialogue / Cutscene.
 *
 * Made-up states/events for now (no dialogue or cutscene feature exists
 * yet) — this exists so the FSM shape itself can be exercised and tested
 * before any real feature wires into it. Replace the made-up event names
 * (`talkToNpc`, `dialogueEnded`, `cutsceneTriggered`, `cutsceneEnded`,
 * `playerFled`) with whatever the real feature actually calls.
 */
import { createMachine, createActor, assign } from 'xstate';
import { useSyncExternalStore } from 'react';

export type GameMode = 'explore' | 'dialogue' | 'cutscene';

interface GameModeContext {
  /** Made-up: which NPC/cutscene id triggered the current non-explore mode. */
  activeId: string | null;
}

export const gameModeMachine = createMachine({
  id: 'gameMode',
  initial: 'explore',
  context: { activeId: null } as GameModeContext,
  states: {
    explore: {
      on: {
        talkToNpc: {
          target: 'dialogue',
          actions: assign({ activeId: ({ event }) => event.npcId }),
        },
        cutsceneTriggered: {
          target: 'cutscene',
          actions: assign({ activeId: ({ event }) => event.cutsceneId }),
        },
      },
    },
    dialogue: {
      on: {
        dialogueEnded: { target: 'explore', actions: assign({ activeId: null }) },
        playerFled: { target: 'explore', actions: assign({ activeId: null }) },
      },
    },
    cutscene: {
      // Made-up guard: cutscenes can't be interrupted by walking away, only
      // by their own completion event. Exercises `on` without a fled escape.
      on: {
        cutsceneEnded: { target: 'explore', actions: assign({ activeId: null }) },
      },
    },
  },
});

const actor = createActor(gameModeMachine);
actor.start();

/** React hook mirroring the old `useGameMode()` shape so call sites don't
 *  need to change: `mode` + `transition()`. Internally dispatches real
 *  xstate events instead of a raw `set()`. */
export function useGameMode() {
  const snapshot = useSyncExternalStore(
    (cb) => actor.subscribe(cb).unsubscribe,
    () => actor.getSnapshot(),
  );
  return {
    mode: snapshot.value as GameMode,
    activeId: snapshot.context.activeId,
    send: actor.send,
  };
}
