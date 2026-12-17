/**
 * lib/animations/idleFidget.ts
 *
 * Weighted-random idle fidget scheduler for the SDB SVFI feminine idle pack
 * (`public/assets/animations/svfi_idles.glb`).
 *
 * `svfi_base_idle` is the primary looping base idle. Every ~10–18 s, one
 * variation from `SVFI_FIDGETS` is picked with weighted randomness (no
 * immediate repeat, lower weight on the more noticeable kicks) and cross-faded
 * smoothly in and out.
 */

export const SVFI_PACK_URL = '/assets/animations/svfi_idles.glb';
export const SVFI_BASE_IDLE_ID = 'svfi_base_idle';
export const IDLE_FADE_SECONDS = 0.35;

export interface IdleFidgetEntry {
  id: string;
  weight: number;
}

export const SVFI_FIDGETS: readonly IdleFidgetEntry[] = [
  { id: 'svfi_both_hands_hip', weight: 1.0 },
  { id: 'svfi_right_hand_hip', weight: 1.0 },
  { id: 'svfi_left_hand_hip', weight: 1.0 },
  { id: 'svfi_right_hand_behind', weight: 1.0 },
  { id: 'svfi_left_hand_behind', weight: 1.0 },
  { id: 'svfi_right_kick', weight: 0.5 },
  { id: 'svfi_left_kick', weight: 0.5 },
];

const MIN_BASE_IDLE_SECONDS = 10;
const MAX_BASE_IDLE_SECONDS = 18;

/** Randomized wait duration before triggering the next idle fidget. */
export function nextBaseIdleDelaySeconds(rng: () => number = Math.random): number {
  return MIN_BASE_IDLE_SECONDS + rng() * (MAX_BASE_IDLE_SECONDS - MIN_BASE_IDLE_SECONDS);
}

/**
 * Pick the next idle fidget clip ID using weighted random selection,
 * avoiding immediate repeats when more than one candidate is available.
 */
export function pickNextIdleFidget(
  availableIds: { has(id: string): boolean },
  lastId: string | null,
  rng: () => number = Math.random,
): string | null {
  const loaded = SVFI_FIDGETS.filter((f) => availableIds.has(f.id));
  if (loaded.length === 0) return null;
  const pool = loaded.length > 1 && lastId ? loaded.filter((f) => f.id !== lastId) : loaded;
  const total = pool.reduce((acc, f) => acc + f.weight, 0);
  if (total <= 0) return pool[0].id;
  let roll = rng() * total;
  for (const entry of pool) {
    roll -= entry.weight;
    if (roll <= 0) return entry.id;
  }
  return pool[pool.length - 1].id;
}
