/**
 * lib/animations/authoredAnimation.ts
 *
 * Dynamic catalog and classification helpers for XP32 animation clips
 * loaded from `public/assets/animations/animations.glb` when present.
 */

export type GlbAnimationCategory = 'Idle' | 'Walk' | 'Run' | 'Other';

export interface GlbAnimationMeta {
  id: string;
  glbName: string;
  label: string;
  category: GlbAnimationCategory;
}

export type AnimationId = string;

export function classifyClipCategory(name: string): GlbAnimationCategory {
  const low = name.toLowerCase();
  if (low.includes('walk')) return 'Walk';
  if (low.includes('run') || low.includes('sprint')) return 'Run';
  if (low.includes('idle') || low.includes('selfie') || low.includes('stand') || low.includes('pose')) {
    return 'Idle';
  }
  return 'Other';
}

export function formatClipLabel(name: string): string {
  return name
    .replace(/^mt_/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function isAnimationId(value: unknown): value is AnimationId {
  return typeof value === 'string' && value.length > 0;
}

export function isFullBodyAnimation(id: AnimationId): boolean {
  return Boolean(id) && id !== 'rest';
}
