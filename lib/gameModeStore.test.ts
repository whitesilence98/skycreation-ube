/**
 * Runnable self-check for gameModeMachine. No framework — run with:
 *   npx tsx lib/gameModeStore.test.ts
 */
import { createActor } from 'xstate';
import { gameModeMachine } from './gameModeStore';

function assertEq<T>(actual: T, expected: T, label: string) {
  if (actual !== expected) {
    throw new Error(`FAIL ${label}: expected ${expected}, got ${actual}`);
  }
  console.log(`ok ${label}`);
}

const actor = createActor(gameModeMachine);
actor.start();

assertEq(actor.getSnapshot().value, 'explore', 'starts in explore');

actor.send({ type: 'talkToNpc', npcId: 'npc-1' });
assertEq(actor.getSnapshot().value, 'dialogue', 'talkToNpc -> dialogue');
assertEq(actor.getSnapshot().context.activeId, 'npc-1', 'activeId set to npc-1');

actor.send({ type: 'dialogueEnded' });
assertEq(actor.getSnapshot().value, 'explore', 'dialogueEnded -> explore');
assertEq(actor.getSnapshot().context.activeId, null, 'activeId cleared');

actor.send({ type: 'cutsceneTriggered', cutsceneId: 'intro' });
assertEq(actor.getSnapshot().value, 'cutscene', 'cutsceneTriggered -> cutscene');

// Made-up guard check: cutscenes ignore dialogue-only events.
actor.send({ type: 'dialogueEnded' });
assertEq(actor.getSnapshot().value, 'cutscene', 'cutscene ignores dialogueEnded');

actor.send({ type: 'cutsceneEnded' });
assertEq(actor.getSnapshot().value, 'explore', 'cutsceneEnded -> explore');

console.log('All gameModeMachine checks passed.');
