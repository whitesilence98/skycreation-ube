/**
 * The 3D backgrounds and stage environments the scene can mount.
 *
 * Kept free of three.js imports so that `lib/session.ts` and headless
 * check scripts can import this vocabulary in bare environments.
 */

export const BACKGROUND_MODES = [
  'loft',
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
    description: 'Expanded 22×12m baked pastel loft with studio bay, home gym, vanity, wardrobe & lounge',
    swatch: 'linear-gradient(135deg, #e2c2cb 0%, #c8b094 100%)',
  },
  {
    id: 'snowberry-hall',
    label: 'Snowberry Hall',
    sub: 'BAKED',
    description: 'Lighter baked salon & gallery hall for free-walk exploration',
    swatch: 'linear-gradient(135deg, #4b5663 0%, #171b21 100%)',
  },
] as const;
