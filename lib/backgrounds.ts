/**
 * The 3D backgrounds and stage environments the scene can mount.
 *
 * Kept free of three.js imports so that `lib/session.ts` and headless
 * check scripts can import this vocabulary in bare environments.
 */

export const BACKGROUND_MODES = [
  'loft',
  'studio-rig',
  'gym',
  'snowberry-hall',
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
    id: 'loft',
    label: 'Loft Apartment',
    sub: 'DEFAULT',
    description: 'Baked golden-hour luxury loft with studio bay, home gym, vanity, wardrobe & lounge',
    swatch: 'linear-gradient(135deg, #c29b6c 0%, #231e1a 100%)',
  },
  {
    id: 'studio-rig',
    label: 'Photo Studio',
    sub: 'STUDIO',
    description: 'Interactive softbox-and-backdrop photo studio rig (AO-baked GLB)',
    swatch: 'linear-gradient(135deg, #3a3528 0%, #121110 100%)',
  },
  {
    id: 'gym',
    label: 'Workout Gym',
    sub: 'INTERACTIVE',
    description: 'Interactive fitness studio with clickable equipment stations and animated door',
    swatch: 'linear-gradient(135deg, #5e4736 0%, #1d1a18 100%)',
  },
  {
    id: 'snowberry-hall',
    label: 'Snowberry Hall',
    sub: 'BAKED',
    description: 'Lighter baked salon & gallery hall for free-walk exploration',
    swatch: 'linear-gradient(135deg, #4b5663 0%, #171b21 100%)',
  },
] as const;
