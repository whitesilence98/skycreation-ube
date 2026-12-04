/**
 * Minimal NPC "brain": idle-only (per fallback decision — walking retarget was
 * too risky against the live-cloned skeleton's rest pose, deferred to when
 * walk assets are revisited). Reacts to player proximity by greeting once.
 */
export type NpcState = 'idle' | 'greet';

export interface NpcBrain {
  state: NpcState;
  /** True once the toast has fired for the current approach, so it does not repeat every frame. */
  greeted: boolean;
}

export const GREET_RADIUS = 2.0;
/** Hysteresis so the NPC doesn't flicker in/out of greet right at the boundary. */
const UNGREET_RADIUS = GREET_RADIUS + 0.6;

export function createNpcBrain(): NpcBrain {
  return { state: 'idle', greeted: false };
}

export function stepNpcBrain(brain: NpcBrain, distanceToPlayer: number): NpcBrain {
  if (brain.state === 'idle' && distanceToPlayer < GREET_RADIUS) {
    return { state: 'greet', greeted: false };
  }
  if (brain.state === 'greet' && distanceToPlayer > UNGREET_RADIUS) {
    return { state: 'idle', greeted: false };
  }
  return brain;
}
