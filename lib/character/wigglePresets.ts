import * as THREE from 'three';
import type { SoftGroup } from './softBodyDiscovery';

/**
 * Per-group spring presets.
 *
 * `velocity` is the fraction of remaining displacement closed per step - the
 * name and meaning come from `wiggle`, which lerps the bone toward its goal
 * rather than integrating a force, so it cannot overshoot.
 *
 * FIRST number = bounciness 0 (firm, old feel), second = bounciness 1 (loose,
 * the ask for more motion). A *lower* velocity trails longer, so the loose end
 * is the smaller number - inverted on purpose.
 *
 * `amp` is the travel budget in METRES at each end: 20 mm -> 55 mm chest,
 * 14 -> 38 glutes, 6 -> 16 belly.
 *
 * `massExp` damps velocity by skin mass (`/ (1 + k*0.3)`): a heavy part settles
 * more slowly, which is what makes the bust read as soft and the glute as firm.
 *
 * ponytail: three numbers per group, no per-bone tuning. Add a `SoftBone.tune`
 * override when one specific asset needs a different feel.
 */
export const GROUPS = {
  chest: { velocity: [0.3, 0.075], amp: [0.02, 0.055], massExp: 0.35 },
  glutes: { velocity: [0.28, 0.065], amp: [0.014, 0.038], massExp: 0.3 },
  belly: { velocity: [0.2, 0.05], amp: [0.006, 0.016], massExp: 0.25 },
} as const;

/**
 * Hard angular cap, in radians, for the joint swing.
 *
 * The metre budget alone is unsafe: a bone with a 30 mm rest offset can spend a
 * 55 mm budget only by rotating ~130 deg, which reads as a detached limb. Real
 * soft tissue peaks near 30 deg, so that is the ceiling.
 */
export const MAX_ANGLE: Record<SoftGroup, number> = {
  chest: 0.52,
  glutes: 0.44,
  belly: 0.28,
};

/** Heavier skin mass settles slower. */
export function velocityFor(group: SoftGroup, u: number, mass: number): number {
  const g = GROUPS[group];
  const base = THREE.MathUtils.lerp(g.velocity[0], g.velocity[1], u);
  /* log-scaled: mass spans ~1..400 across parts, linear is useless */
  const k = Math.log10(Math.max(1, mass)) * g.massExp;
  return THREE.MathUtils.clamp(base / (1 + k * 0.3), 0.02, 0.6);
}

/** Travel budget in metres for one bone at bounciness `u`. */
export function ampFor(group: SoftGroup, u: number): number {
  const g = GROUPS[group];
  return THREE.MathUtils.lerp(g.amp[0], g.amp[1], u);
}

/**
 * 2nd-order underdamped harmonic spring presets.
 * `stiffness` is spring constant (rad/s^2 equivalent in world-space),
 * `zeta` is damping ratio (< 1 = underdamped, so it actually bounces/oscillates).
 */
export const SPRING_GROUPS = {
  chest: { stiffness: [240, 115], zeta: [0.50, 0.24], massExp: 0.3 },
  glutes: { stiffness: [275, 140], zeta: [0.54, 0.28], massExp: 0.25 },
  belly: { stiffness: [215, 125], zeta: [0.60, 0.36], massExp: 0.2 },
} as const;

/** Spring stiffness and damping for a 2nd-order harmonic oscillator. */
export function springFor(
  group: SoftGroup,
  u: number,
  mass: number,
): { stiffness: number; damping: number } {
  const g = SPRING_GROUPS[group];
  const rawK = THREE.MathUtils.lerp(g.stiffness[0], g.stiffness[1], u);
  const zeta = THREE.MathUtils.lerp(g.zeta[0], g.zeta[1], u);
  const k = rawK / (1 + Math.log10(Math.max(1, mass)) * g.massExp * 0.25);
  const damping = 2 * zeta * Math.sqrt(k);
  return { stiffness: k, damping };
}
