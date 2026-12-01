/**
 * lib/animations/authoredAnimation.ts
 *
 * Canonical catalog and type definitions for the Blender-authored XP32 clips
 * bundled in `public/assets/animations/animations.glb`.
 */

export type GlbAnimationCategory = 'Idle' | 'Walk' | 'Run';

export interface GlbAnimationMeta {
  id: GlbAnimationId;
  glbName: string;
  label: string;
  category: GlbAnimationCategory;
}

export type GlbAnimationId =
  | 'selfie'
  | 'mt_idle'
  | 'mt_walkforward'
  | 'mt_walkbackward'
  | 'mt_walkleft'
  | 'mt_walkright'
  | 'mt_walkforwardleft'
  | 'mt_walkforwardright'
  | 'mt_walkbackwardleft'
  | 'mt_walkbackwardright'
  | 'mt_runforward'
  | 'mt_RunBackward'
  | 'mt_RunLeft'
  | 'mt_RunRight'
  | 'mt_RunForwardLeft'
  | 'mt_RunForwardRight'
  | 'mt_RunBackwardLeft'
  | 'mt_RunBackwardRight';

/**
 * All 18 Blender-authored XP32 clips bundled inside
 * `public/assets/animations/animations.glb`.
 */
export const GLB_ANIMATION_CLIPS: readonly GlbAnimationMeta[] = [
  { id: 'selfie', glbName: 'Selfie', label: 'Selfie (XP32)', category: 'Idle' },
  { id: 'mt_idle', glbName: 'mt_idle', label: 'MT Idle (XP32)', category: 'Idle' },
  { id: 'mt_walkforward', glbName: 'mt_walkforward', label: 'Walk Forward', category: 'Walk' },
  { id: 'mt_walkbackward', glbName: 'mt_walkbackward', label: 'Walk Backward', category: 'Walk' },
  { id: 'mt_walkleft', glbName: 'mt_walkleft', label: 'Walk Left', category: 'Walk' },
  { id: 'mt_walkright', glbName: 'mt_walkright', label: 'Walk Right', category: 'Walk' },
  { id: 'mt_walkforwardleft', glbName: 'mt_walkforwardleft', label: 'Walk Forward Left', category: 'Walk' },
  { id: 'mt_walkforwardright', glbName: 'mt_walkforwardright', label: 'Walk Forward Right', category: 'Walk' },
  { id: 'mt_walkbackwardleft', glbName: 'mt_walkbackwardleft', label: 'Walk Backward Left', category: 'Walk' },
  { id: 'mt_walkbackwardright', glbName: 'mt_walkbackwardright', label: 'Walk Backward Right', category: 'Walk' },
  { id: 'mt_runforward', glbName: 'mt_runforward', label: 'Run Forward', category: 'Run' },
  { id: 'mt_RunBackward', glbName: 'mt_RunBackward', label: 'Run Backward', category: 'Run' },
  { id: 'mt_RunLeft', glbName: 'mt_RunLeft', label: 'Run Left', category: 'Run' },
  { id: 'mt_RunRight', glbName: 'mt_RunRight', label: 'Run Right', category: 'Run' },
  { id: 'mt_RunForwardLeft', glbName: 'mt_RunForwardLeft', label: 'Run Forward Left', category: 'Run' },
  { id: 'mt_RunForwardRight', glbName: 'mt_RunForwardRight', label: 'Run Forward Right', category: 'Run' },
  { id: 'mt_RunBackwardLeft', glbName: 'mt_RunBackwardLeft', label: 'Run Backward Left', category: 'Run' },
  { id: 'mt_RunBackwardRight', glbName: 'mt_RunBackwardRight', label: 'Run Backward Right', category: 'Run' },
];

const GLB_ANIMATION_ID_SET = new Set<string>(GLB_ANIMATION_CLIPS.map((c) => c.id));

export type AnimationId = 'rest' | GlbAnimationId;

export function isAnimationId(value: unknown): value is AnimationId {
  return value === 'rest' || (typeof value === 'string' && GLB_ANIMATION_ID_SET.has(value));
}

export function isFullBodyAnimation(id: AnimationId): boolean {
  return GLB_ANIMATION_ID_SET.has(id);
}

/**
 * Whether a background driver (room-life AI, tour exit, station close) may
 * replace the current animation.
 */
export function isAutoAnimation(id: string): boolean {
  return id === 'mt_idle';
}
