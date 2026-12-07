/**
 * The 3D backgrounds and stage environments the scene can mount.
 *
 * Kept free of three.js imports so that `lib/session.ts` and headless
 * check scripts can import this vocabulary in bare environments.
 */

export const BACKGROUND_MODES = [
  'studio-rig',
] as const;

export type BackgroundMode = (typeof BACKGROUND_MODES)[number];

export interface BackgroundPresetSpec {
  id: BackgroundMode;
  label: string;
  sub: string;
  description: string;
  swatch: string;
}

export const BACKGROUND_PRESETS: readonly BackgroundPresetSpec[] = [
  {
    id: 'studio-rig',
    label: 'Photo Studio',
    sub: 'DEFAULT',
    description: 'Interactive softbox-and-backdrop photo studio rig (AO-baked GLB)',
    swatch: 'linear-gradient(135deg, #3a3528 0%, #121110 100%)',
  },
] as const;
