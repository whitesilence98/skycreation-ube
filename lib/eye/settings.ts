/**
 * lib/eye/settings.ts
 *
 * Pure data structures, limits, pattern registry, and coercion for the custom
 * AAA GLB eyeball rig (`public/assets/eyes/eyes_aaa.glb`).
 * Kept free of Three.js/DOM imports so headless `vm` check scripts and session
 * persistence can import it safely.
 */

export type GlbEyeModelId = 'reiko' | 'davlet';

export interface EyeSettings {
  useGlbEye: boolean;
  eyeModel: GlbEyeModelId;
  reikoVariantId: string;
  patternId: string;
  irisColorL: string;
  irisColorR: string;
  heterochromia: boolean;
  /** Uniform iris scale around UV (0.5, 0.5). */
  irisSize: number;
  /** Boundary-pinned pupil dilation exponent (> 1 dilates, < 1 constricts). */
  pupilSize: number;
  /** Vertical gaze angle in degrees (+ up, - down). */
  gazePitch: number;
  /** Horizontal gaze angle in degrees (+ character left, - character right). */
  gazeYaw: number;
  /** Cornea smoothness (0 = matte, 1 = wet glass). */
  corneaGloss: number;
  scleraTint: string;
  /** Emissive iris boost (0 = natural, up to 2 = luminous fantasy). */
  irisGlow: number;
  /** Track the active camera with a natural breakaway angle. */
  lookAtCamera: boolean;
  /** Subtle ballistic micro-saccades so idle eyes feel alive. */
  microSaccades: boolean;
}

export const EYE_LIMITS = {
  irisSize: [0.55, 1.3],
  pupilSize: [0.6, 1.5],
  gazePitch: [-15, 15],
  gazeYaw: [-15, 15],
  corneaGloss: [0, 1],
  irisGlow: [0, 2],
} as const;

export interface EyePatternDef {
  id: string;
  label: string;
  url: string;
  /** True for pre-colored photorealistic textures (auto-resets tint to #ffffff on pick). */
  precolored?: boolean;
}

export interface ReikoEyeVariantDef {
  id: string;
  label: string;
  albedoUrl: string;
}

export const REIKO_EYE_VARIANTS: readonly ReikoEyeVariantDef[] = [
  { id: 'reiko-default', label: 'Reiko Classic', albedoUrl: '/assets/eyes/reiko/reiko-eye-albedo.webp' },
  { id: 'reiko-albedo1', label: 'Reiko Variant 1', albedoUrl: '/assets/eyes/reiko/reiko-eye-albedo1.webp' },
  { id: 'reiko-albedo2', label: 'Reiko Variant 2', albedoUrl: '/assets/eyes/reiko/reiko-eye-albedo2.webp' },
  { id: 'reiko-albedo3', label: 'Reiko Variant 3', albedoUrl: '/assets/eyes/reiko/reiko-eye-albedo3.webp' },
] as const;

export const EYE_PATTERNS: readonly EyePatternDef[] = [
  { id: 'davlet-05', label: 'Steel Blue', url: '/assets/eyes/davlet/davlet-05.webp', precolored: true },
  { id: 'davlet-10', label: 'Warm Amber', url: '/assets/eyes/davlet/davlet-10.webp', precolored: true },
  { id: 'davlet-brown', label: 'Dark Brown', url: '/assets/eyes/davlet/davlet-brown.webp', precolored: true },
  { id: 'davlet-green', label: 'Forest Green', url: '/assets/eyes/davlet/davlet-green.webp', precolored: true },
  { id: 'davlet-hazel', label: 'Golden Hazel', url: '/assets/eyes/davlet/davlet-hazel.webp', precolored: true },
  { id: 'davlet-iceblue', label: 'Ice Blue', url: '/assets/eyes/davlet/davlet-iceblue.webp', precolored: true },
  { id: 'davlet-grey', label: 'Storm Grey', url: '/assets/eyes/davlet/davlet-grey.webp', precolored: true },
  { id: 'davlet-violet', label: 'Amethyst', url: '/assets/eyes/davlet/davlet-violet.webp', precolored: true },
  { id: 'davlet-tintable', label: 'Custom Tint', url: '/assets/eyes/davlet/davlet-tintable.webp' },
] as const;

export const EYE_SWATCHES: Array<{ name: string; hex: string }> = [
  { name: 'Warm Hazel', hex: '#7a5a3a' },
  { name: 'Deep Amber', hex: '#a86b28' },
  { name: 'Forest Jade', hex: '#3d7055' },
  { name: 'Ice Azure', hex: '#548ec4' },
  { name: 'Storm Grey', hex: '#727c87' },
  { name: 'Amethyst', hex: '#7a5699' },
  { name: 'Crimson', hex: '#9e2a35' },
  { name: 'Silver Mist', hex: '#c8d0d8' },
];

export const DEFAULT_EYE: EyeSettings = {
  useGlbEye: true,
  eyeModel: 'reiko',
  reikoVariantId: 'reiko-default',
  patternId: 'davlet-05',
  irisColorL: '#ffffff',
  irisColorR: '#ffffff',
  heterochromia: false,
  irisSize: 0.78,
  pupilSize: 1.0,
  gazePitch: 0,
  gazeYaw: 0,
  corneaGloss: 1.0,
  scleraTint: '#ffffff',
  irisGlow: 0,
  lookAtCamera: true,
  microSaccades: true,
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function clampRange(v: unknown, [min, max]: readonly [number, number], fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function validHex(v: unknown, fallback: string): string {
  return typeof v === 'string' && HEX_RE.test(v) ? v : fallback;
}

export function eyePatternUrl(patternId: string): string {
  return (EYE_PATTERNS.find((p) => p.id === patternId) ?? EYE_PATTERNS[0]).url;
}

export function reikoAlbedoUrl(variantId?: string): string {
  return (REIKO_EYE_VARIANTS.find((v) => v.id === variantId) ?? REIKO_EYE_VARIANTS[0]).albedoUrl;
}

export function coerceEye(raw: unknown): EyeSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_EYE };
  const o = raw as Record<string, unknown>;
  const reikoVariantId =
    typeof o.reikoVariantId === 'string' && REIKO_EYE_VARIANTS.some((v) => v.id === o.reikoVariantId)
      ? o.reikoVariantId
      : DEFAULT_EYE.reikoVariantId;
  const patternId =
    typeof o.patternId === 'string' && EYE_PATTERNS.some((p) => p.id === o.patternId)
      ? o.patternId
      : DEFAULT_EYE.patternId;
  const irisColorL = validHex(o.irisColorL, DEFAULT_EYE.irisColorL);
  const heterochromia = typeof o.heterochromia === 'boolean' ? o.heterochromia : DEFAULT_EYE.heterochromia;
  const irisColorR = heterochromia
    ? validHex(o.irisColorR, irisColorL)
    : irisColorL;

  return {
    useGlbEye: true,
    eyeModel: 'reiko',
    reikoVariantId,
    patternId,
    irisColorL,
    irisColorR,
    heterochromia,
    irisSize: clampRange(o.irisSize, EYE_LIMITS.irisSize, DEFAULT_EYE.irisSize),
    pupilSize: clampRange(o.pupilSize, EYE_LIMITS.pupilSize, DEFAULT_EYE.pupilSize),
    gazePitch: clampRange(o.gazePitch, EYE_LIMITS.gazePitch, DEFAULT_EYE.gazePitch),
    gazeYaw: clampRange(o.gazeYaw, EYE_LIMITS.gazeYaw, DEFAULT_EYE.gazeYaw),
    corneaGloss: clampRange(o.corneaGloss, EYE_LIMITS.corneaGloss, DEFAULT_EYE.corneaGloss),
    scleraTint: validHex(o.scleraTint, DEFAULT_EYE.scleraTint),
    irisGlow: clampRange(o.irisGlow, EYE_LIMITS.irisGlow, DEFAULT_EYE.irisGlow),
    lookAtCamera: typeof o.lookAtCamera === 'boolean' ? o.lookAtCamera : DEFAULT_EYE.lookAtCamera,
    microSaccades: typeof o.microSaccades === 'boolean' ? o.microSaccades : DEFAULT_EYE.microSaccades,
  };
}
