/**
 * lib/props/handProps.ts
 *
 * Catalog of handheld `.glb` props attached to XP32 hand bones during specific
 * animations. Extensible for future props (`sit_phone`, `sit_read_book`,
 * `sit_drink`, `pickup`, etc.).
 */

import type { AnimationId } from '@/lib/animations/authoredAnimation';

export interface HandPropSpec {
  /** Public URL to the standalone `.glb` prop (centered at origin, real-world metres). */
  url: string;
  /** XP32 bone name to follow rigidly (e.g. `NPC L Hand [LHnd]`). */
  boneName: string;
  /**
   * Rest-pose offset from the bone's world rest position in glTF Y-up metres
   * (captured in Blender via `phoneRest_yup - handRest_yup`).
   */
  restDeltaPosition: readonly [number, number, number];
  /**
   * Rest-pose orientation of the prop in glTF Y-up character space (`[x, y, z, w]`).
   */
  restQuaternion: readonly [number, number, number, number];
  /** Uniform or per-axis scale multiplier applied to the loaded GLB scene. */
  scale?: readonly [number, number, number];
}

/**
 * Active handheld prop per animation ID.
 * Animations not listed here hide any handheld prop.
 */
export const ANIMATION_HAND_PROPS: Partial<Record<AnimationId, HandPropSpec>> = {
  selfie: {
    url: '/assets/props/iphone16.glb',
    boneName: 'NPC L Hand [LHnd]',
    restDeltaPosition: [-0.00266, -0.11587, 0.06914],
    restQuaternion: [0.036955, -0.051981, 0.487748, 0.870652],
    scale: [0.95, 0.95, 0.95],
  },
};
