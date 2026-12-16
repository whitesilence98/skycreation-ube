'use client';

import { useBodySlideStore } from '@/lib/bodyslide/store';
import { create } from 'zustand';
import {
  RESHADE_PRESETS,
  cloneReShadeSettings,
  type ReShadePresetId,
  type ReShadeSettings,
} from '@/lib/reshadePresets';
import {
  isAnimationId,
  isFullBodyAnimation,
  type AnimationId,
  type GlbAnimationMeta,
} from '@/lib/animations/authoredAnimation';
import { persist } from 'zustand/middleware';
import { ANATOMY_PARAMS, ANATOMY_COLOR_DEFS, ANATOMY_BY_ID, type AnatomySnapshot, type AnatomyMode, type AnatomyParamId, type AnatomyColorId, type AnatomyGroupId } from '@/lib/anatomy/params';
import { coerceAnatomy, coerceAsymmetry, coerceAnatomyColors, applyPresetValues } from '@/lib/anatomy/validate';
import { ANATOMY_PRESETS } from '@/lib/anatomy/presets';
import {
  NAME_DEFAULT,
  PRESETS,
  REGIONS,
  REGIONS_BY_ID,
  SLIDERS_BY_ID,
  presetSliderBank,
  type RegionDef,
  type RegionId,
  type SliderId,
  type SliderValues,
  type TransformMode,
} from '@/lib/regions';
import {
  OVERLAY_BLENDS,
  buildPresetFile,
  coerceFaceMorphs,
  coerceFacialExpressionsMap,
  coerceUbeMorphs,
  resolvePresetId,
  type PresetFile,
  type PresetPayload,
} from '@/lib/presetIO';
import {
  coerceBodyPaintMap,
  createDefaultBodyPaintMap,
  type BodyPaintLayer,
  type BodyPaintMap,
  type BodyPaintSlot,
} from '@/lib/head/bodyPaintTypes';
import { clearSculptBrushDeltas, type SculptBrushMode } from '@/lib/head/sculptBrush';
import { getFaceSlidersForSection, useFaceMorphStore } from '@/lib/morphs/faceMorphStore';
import { FACE_SECTIONS, type FaceSectionId } from '@/lib/faceControls';
import {
  CRANIUM_SHRINK_LIMITS,
  DEFAULT_CRANIUM_BANDS,
  coerceCraniumBands,
  type CraniumMaskBands,
} from '@/lib/hair/craniumShrink';
import {
  SESSION_KEY,
  SESSION_VERSION,
  coerceLook,
  coerceSession,
  enableSessionWrites,
  persistStorage,
  pickLook,
  pickSession,
  type PersistedSession,
} from '@/lib/session';
import type { AssetSelection, AssetKind, AssetCatalogues, UiCategory } from '@/lib/manifestSelect';
import type { EquipSelection, EquipSlot } from '@/lib/equipment';
import { DEFAULT_HAIR, coerceHair, applyHairStyle as hairStyle, type HairSettings, type HairTab } from '@/lib/hair/settings';
import { DEFAULT_EYE, coerceEye, type EyeSettings } from '@/lib/eye/settings';
/** Active studio workspace page controlled via the top switch bar. */
export type StudioPage = 'default' | 'expressions' | 'ube_morphs' | 'sculpt' | 'features' | 'head_base' | 'body_paint' | 'smart';
export type StudioStep = 'preset' | 'body' | 'customize' | 'export';
import type { CatalogueEntry } from '@/lib/mo2/types';
import { type EnvMode } from '@/lib/envModes';
import { type BackgroundMode } from '@/lib/backgrounds';
import { type CameraFraming, type CameraLockMode, type CameraPoseRequest, CAMERA_FOV_DEFAULT, CAMERA_FOV_MIN, CAMERA_FOV_MAX, CAMERA_ROTATE_SPEED_DEFAULT, CAMERA_ROTATE_SPEED_MIN, CAMERA_ROTATE_SPEED_MAX } from '@/lib/camera';
import { LIGHTING_DEFAULTS, coerceLighting, bounded, wrapDegrees, type LightingSettings } from '@/lib/lighting';
import { useBodySlideStore, LEGACY_SILHOUETTE_MAPPING } from '@/lib/bodyslide/store';

/** Body weight is permanently locked to 0 (`_0` neutral mesh + BodySlide OSD morphs). */
export const BODY_WEIGHT_ENABLED = false;

/** How a tint layer combines with the atlas beneath it. `normal` is the
 *  historical source-over draw and the value an absent `blend` means. */
export type OverlayBlend = 'normal' | 'multiply' | 'screen' | 'overlay';

/** One tinted layer composited onto the face bake, in atlas space. */
export interface OverlayLayer {
  kind: AssetKind;
  /** Catalogue id of the tintmask. */
  id: string;
  /** `#rrggbb` from the preset's `tintInfo`, or a neutral when absent. */
  color: string;
  opacity: number;
  /** Blend mode; absent means `normal`. */
  blend?: OverlayBlend;
  /**
   * Mask coverage, 0–1, applied as a threshold rather than a fade:
   * `alpha' = alpha <= 1 - coverage ? 0 : (alpha - (1 - coverage)) / coverage`.
   * Absent means 1 (keep the mask's own alpha untouched).
   */
  coverage?: number;
  /**
   * Direct image source for an uploaded ink, as a data-URL. When set the
   * catalogue id is never resolved; `id` is only the identity key
   * (`upload:<timestamp>`). Uploads are session-only: `lib/session.ts` drops
   * them before writing, because a 2 MB data-URL would blow the storage quota
   * for every other saved field.
   */
  src?: string;
}

/** Which category the asset panel is listing. Mirrors the HUD's sub-tabs. */
export type ActiveCategory = UiCategory;

/** The three ENB/ReShade combinations the composer implements. The on/off
 *  switch is separate, so a preset can be held while the stack is off and
 *  re-enabled without losing the pick. */
export type EnbPreset = 'all' | 'enb' | 'pure';

/** Left workspace dock. The panels stay mounted; only the active one is
 *  visible, so switching never drops filters, scroll position or local state. */
export type Workspace = 'edit' | 'assets' | 'camera' | 'graphics' | 'poses' | 'physics' | 'sculpt' | 'hdr' | 'settings' | 'wardrobe';

/** Colour grade presets. Implemented in `GradeEffect`, not a LUT texture. */
export type FilterPreset = 'vanilla' | 'dramatic' | 'cinematic' | 'fantasy';

/** Display transform applied after the linear composer.
 *
 *  `neutral` is Khronos PBR Neutral: hue-preserving and highlight-soft rather
 *  than filmic, which is the right default for a character creator where the
 *  skin tone the user picked has to survive to the screen. The others are the
 *  looks postprocessing ships; they are picked, not invented. */
export type ToneMappingId = 'neutral' | 'agx' | 'aces' | 'cineon';

const TONE_MAPPING_IDS: readonly ToneMappingId[] = ['neutral', 'agx', 'aces', 'cineon'];

/** One tinted luminance band. `amount` is signed −100..100. */
export interface ColorOverlay {
  color: string;
  amount: number;
  enabled: boolean;
}

export interface GradeSettings {
  /** −100..100, pivot at 0. */
  contrast: number;
  /** −100..100, pivot at 0. */
  saturation: number;
  /** −10..10 mockup points; scaled onto the ambient light's intensity. */
  ambient: number;
  filter: FilterPreset;
  overlays: [ColorOverlay, ColorOverlay, ColorOverlay];
}

export interface UtilityToggles {
  camPreset: boolean;
  beautyAlbum: boolean;
  poseEdit: boolean;
  viewOutfit: boolean;
  cameraFocus: boolean;
  historyRevert: boolean;
}

export interface GizmoPose {
  /** Offset from the bone's bind position, in head-local metres. */
  offset: [number, number, number];
  /** Euler rotation in radians. */
  rotation: [number, number, number];
  /** Uniform-ish scale deltas. */
  scale: [number, number, number];
}

const identityPose = (): GizmoPose => ({
  offset: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [0, 0, 0],
});

/** A blend mode the compositor implements, or undefined for an unknown one. */
function coerceBlend(v: unknown): OverlayBlend | undefined {
  return typeof v === 'string' && (OVERLAY_BLENDS as readonly string[]).includes(v)
    ? (v as OverlayBlend)
    : undefined;
}

/** A finite 0–1 coverage, or undefined when the value cannot be trusted. */
function coerceCoverage(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.min(1, Math.max(0, v))
    : undefined;
}

/** Every region keeps its own slider bank so switching tabs is lossless. */
const buildSliderBank = (): Record<RegionId, SliderValues> =>
  Object.fromEntries(REGIONS.map((r) => [r.id, { ...r.defaults }])) as Record<
    RegionId,
    SliderValues
  >;

const buildPoseBank = (): Record<RegionId, GizmoPose> =>
  Object.fromEntries(REGIONS.map((r) => [r.id, identityPose()])) as Record<
    RegionId,
    GizmoPose
  >;

export type BodyTab = 'gear' | 'physique';

/**
 * The face-only slice a face-history entry stores.
 *
 * Deliberately narrower than the character: hair, equipment, lighting, camera
 * and every asset pick are excluded, so undoing a nose slider can never revert
 * a hairstyle the user changed in between. `anatomyMode` rides along because
 * the advanced bank only deforms the face when that mode is `advanced`.
 */
export interface FaceSnapshot extends AnatomySnapshot {
  sliders: Record<RegionId, SliderValues>;
  poses: Record<RegionId, GizmoPose>;
  faceMorphs: Record<string, number>;
  anatomyMode: AnatomyMode;
}

export interface CharacterState extends AnatomySnapshot {
  anatomyMode: AnatomyMode;
  anatomyPast: AnatomySnapshot[];
  anatomyFuture: AnatomySnapshot[];
  anatomyEditStart: AnatomySnapshot | null;
  setAnatomyMode: (mode: AnatomyMode) => void;
  beginAnatomyEdit: () => void;
  endAnatomyEdit: () => void;
  /** Face history: sliders, poses, anatomy and mode — never hair or gear. */
  facePast: FaceSnapshot[];
  faceFuture: FaceSnapshot[];
  /** Snapshot taken when a drag transaction opens; null when closed. */
  faceEditStart: FaceSnapshot | null;
  /** While non-null, hold-compare is showing the baseline and this holds the
   *  live edited face that ends the hold. Transient; never persisted. */
  faceCompareStart: FaceSnapshot | null;
  /** The face hold-compare returns to. Transient; never persisted. */
  faceBaseline: FaceSnapshot | null;
  beginFaceEdit: () => void;
  endFaceEdit: () => void;
  undoFace: () => void;
  redoFace: () => void;
  /** Resets the active region's sliders and pose as one history entry. */
  resetFaceRegion: () => void;
  beginFaceCompare: () => void;
  endFaceCompare: () => void;
  /** Re-anchors the compare baseline to the live edited face, without
   *  changing what is on screen. */
  applyFaceBaseline: () => void;
  setAnatomy: (id: AnatomyParamId, value: number) => void;
  setBodyAnatomyBatch: (patch: Record<string, number>) => void;
  setAnatomyAsymmetry: (id: AnatomyParamId, value: number) => void;
  setAnatomyColor: (id: AnatomyColorId, value: string) => void;
  applyAnatomyPreset: (id: string) => void;
  resetAnatomyGroup: (group: AnatomyGroupId) => void;
  undoAnatomy: () => void;
  redoAnatomy: () => void;
  hair: HairSettings;
  hairTab: HairTab;
  /** Which screen the Hair/Makeup workspace shows. `smart` is the Smart
   *  Customization studio screen, deliberately not persisted — restoring into
   *  it would surprise someone who left the app on a hairstyle list. */
  studioPage: StudioPage;
  setStudioPage: (page: StudioPage) => void;
  studioStep: StudioStep;
  setStudioStep: (step: StudioStep) => void;
  appearanceRootOpen: boolean;
  setAppearanceRootOpen: (open: boolean) => void;
  setHair: (patch: Partial<HairSettings>) => void;
  applyHairStyle: (id: string) => void;
  setHairTab: (tab: HairTab) => void;
  eye: EyeSettings;
  setEye: (patch: Partial<EyeSettings>) => void;
  resetEye: () => void;
  bodyTab: BodyTab;
  setBodyTab: (tab: BodyTab) => void;
  name: string;
  stats: { faces: number; verts: number; tris: number };
  activeRegion: RegionId;
  featuresSection: FaceSectionId | null;
  featuresMode: 'sculpt' | 'handle';
  physiqueSection: string | null;
  makeupSection: string | null;
  faceMorphs: Record<string, number>;
  /** Extended UBE 2.0 `John/*.tri` sculpt morph sliders (-2 .. 2). */
  ubeMorphs: Record<string, number>;
  setUbeMorph: (name: string, value: number) => void;
  setUbeMorphs: (next: Record<string, number>) => void;
  resetUbeMorphCategory: (names: readonly string[]) => void;
  resetUbeMorphs: () => void;
  /** Interactive 3D brush sculpt controls. */
  sculptBrushMode: SculptBrushMode;
  setSculptBrushMode: (mode: SculptBrushMode) => void;
  sculptBrushRadius: number;
  setSculptBrushRadius: (r: number) => void;
  sculptBrushStrength: number;
  setSculptBrushStrength: (v: number) => void;
  sculptBrushSymmetry: boolean;
  setSculptBrushSymmetry: (v: boolean) => void;
  sculptBrushVersion: number;
  bumpSculptBrushVersion: () => void;
  resetSculptBrush: () => void;
  /** Body / Hands / Feet paint overlays. */
  bodyOverlays: BodyPaintMap;
  setBodyPaint: (slot: BodyPaintSlot, patch: Partial<BodyPaintLayer>) => void;
  resetBodyPaint: (slot?: BodyPaintSlot) => void;
  primaryTab: string;
  subTab: string;
  /** Top-level workspace mode: character studio vs walkable game scene. */
  appMode: 'studio' | 'scene';
  setAppMode: (mode: 'studio' | 'scene') => void;
  transformMode: TransformMode;
  bisymmetry: boolean;
  asymmetry: boolean;
  /** The cyan vertex net over the face. Off hides every overlay line + anchor. */
  showMesh: boolean;
  /** Whether the authored outfit's garment shapes draw; its embedded body
   *  stays visible regardless. On by default — the pack ships one valid outfit. */
  garmentVisible: boolean;
  setGarmentVisible: (v: boolean) => void;
  /** Which body preset the pack skeleton is posed to. `rest` is the bind pose,
   *  so the viewport is never stuck in a pose the user did not ask for. */
  bodyPoseId: string;
  setBodyPose: (id: string) => void;
  /** Multiplier for pose rotations [0..1.5], where 0 = neutral rest and 1 = full pose. */
  poseIntensity: number;
  setPoseIntensity: (v: number) => void;
  /** Speed multiplier for animation playback [0.2..2.0]. */
  animationSpeed: number;
  setAnimationSpeed: (v: number) => void;
  animationId: AnimationId;
  setAnimationId: (id: AnimationId) => void;
  animationPlaying: boolean;
  setAnimationPlaying: (v: boolean) => void;
  /** Dynamically discovered clips from `public/assets/animations/animations.glb`. */
  availableAnimations: GlbAnimationMeta[];
  setAvailableAnimations: (clips: GlbAnimationMeta[]) => void;
  autoBlink: boolean;
  setAutoBlink: (v: boolean) => void;
  /** Transient closed-eye inspection weight (`[0..1]` overrides auto-blink; `null` uses auto-blink). */
  blinkPreview: number | null;
  setBlinkPreview: (v: number | null) => void;
  /** Incrementing nonce to trigger an immediate one-shot natural blink cycle. */
  blinkPulseNonce: number;
  triggerBlink: () => void;
  /** Transient facial expression & speech viseme morph weights (`[0..1]`). */
  facialExpressions: Record<string, number>;
  setFacialExpression: (id: string, weight: number) => void;
  setFacialExpressions: (next: Record<string, number>) => void;
  resetFacialExpressions: () => void;
  autoRigUnskinned: boolean;
  setAutoRigUnskinned: (v: boolean) => void;
  /**
   * Body weight, 0–1, live.
   *
   * Skyrim stores a body twice — `femalebody_0.nif` and `femalebody_1.nif` —
   * over one atlas, and lerps between them as the weight slider moves. This is
   * the same value divided by 100; a `.jslot`'s `actor.weight` is an integer in
   * that range, so an imported preset lands where it was authored.
   */
  weight: number;
  setWeight: (v: number) => void;
  /** Whether facial fullness and neck perimeter morph dynamically with body weight (Creation Engine FaceGen parity). */
  linkFaceToWeight: boolean;
  setLinkFaceToWeight: (link: boolean) => void;
  /** CBPC-style soft body spring physics enabled for breasts, butt, and belly. */
  bodyPhysicsEnabled: boolean;
  setBodyPhysicsEnabled: (v: boolean) => void;
  /** Soft-body bounciness factor [0..1] where 0 = firm/tight, 1 = soft/bouncy. */
  bodyPhysicsBounciness: number;
  setBodyPhysicsBounciness: (v: number) => void;
  /** CBPC analytical sphere-push collisions preventing hands/arms from clipping soft body. */
  bodyCollisionsEnabled: boolean;
  setBodyCollisionsEnabled: (v: boolean) => void;
  /** Impulse nonce bumped by "Jiggle Test" button to trigger a dynamic bounce. */
  physicsImpulseNonce: number;
  triggerPhysicsImpulse: () => void;
  /** GPU SkinPhysics (ripples, trailing flesh, HandTouch dents) enabled. */
  skinPhysicsEnabled: boolean;
  setSkinPhysicsEnabled: (v: boolean) => void;
  skinRippleStrength: number;
  setSkinRippleStrength: (v: number) => void;
  skinTrailingStrength: number;
  setSkinTrailingStrength: (v: number) => void;
  skinWaveShape: 'slap' | 'train';
  setSkinWaveShape: (v: 'slap' | 'train') => void;
  skinWaveSpeed: number;
  setSkinWaveSpeed: (v: number) => void;
  skinWavelength: number;
  setSkinWavelength: (v: number) => void;
  skinDecay: number;
  setSkinDecay: (v: number) => void;
  skinHandTouchEnabled: boolean;
  setSkinHandTouchEnabled: (v: boolean) => void;
  skinHandTouchStrength: number;
  setSkinHandTouchStrength: (v: number) => void;
  skinRelightDents: boolean;
  setSkinRelightDents: (v: boolean) => void;
  skinRippleNonce: number;
  triggerSkinRipple: () => void;
  /** Universal secondary spring physics enabled (Hair, Outfits, Accessories). */
  secondaryPhysicsEnabled: boolean;
  setSecondaryPhysicsEnabled: (v: boolean) => void;
  /** Hair-specific secondary physics enabled. */
  hairPhysicsEnabled: boolean;
  setHairPhysicsEnabled: (v: boolean) => void;
  /** Clothing / outfit-specific secondary physics enabled. */
  clothPhysicsEnabled: boolean;
  setClothPhysicsEnabled: (v: boolean) => void;
  /** Secondary physics stiffness factor [0..1] (0 = soft/flowy, 1 = stiff/controlled). */
  secondaryStiffness: number;
  setSecondaryStiffness: (v: number) => void;
  /** Secondary physics damping / drag factor [0..1]. */
  secondaryDamping: number;
  setSecondaryDamping: (v: number) => void;
  /** Secondary physics wind / ambient breeze factor [0..1]. */
  secondaryWindIntensity: number;
  setSecondaryWindIntensity: (v: number) => void;
  /** Impulse nonce bumped by "Test Secondary Dynamics" button. */
  secondaryImpulseNonce: number;
  triggerSecondaryImpulse: () => void;
  /** Active asset source identity, so a source switch can drop stale picks. */
  assetSourceId: string | null;
  setAssetSource: (id: string | null) => void;
  /**
   * Whether this document has been given a chance to restore a saved session.
   *
   * False until `rehydrate()` has settled (or immediately, when there is no
   * stored session). The startup `Default.jslot` load waits on it: applying
   * the default before the answer arrives would overwrite the restored face on
   * every reload, which is the whole bug this feature exists to fix.
   */
  hydrated: boolean;
  /** True when hydration actually found a saved session to restore. */
  restored: boolean;
  /** Per-load marker so the startup preset is applied at most once. */
  defaultOpened: boolean;
  markHydrated: (restored: boolean) => void;
  markDefaultOpened: () => void;
  /** The ENB/ReShade combination the panel remembers while the stack is off. */
  enbPreset: EnbPreset;
  /** Whether the ENB/ReShade pass draws at all. */
  enbEnabled: boolean;
  /** Live ENB shader uniform sliders (engine/HDR layer). */
  enbParams: {
    enbMix: number;
    reshadeMix: number;
    sssWarmth: number;
    contrast: number;
    saturation: number;
  };
  setEnbParams: (patch: Partial<{ enbMix: number; reshadeMix: number; sssWarmth: number; contrast: number; saturation: number }>) => void;
  /** Independent ReShade post-processing injector state. */
  reshadeEnabled: boolean;
  reshadePresetId: ReShadePresetId;
  reshade: ReShadeSettings;
  setReshadeEnabled: (enabled: boolean) => void;
  applyReshadePreset: (id: Exclude<ReShadePresetId, 'custom'>) => void;
  updateReshadeTechnique: <K extends keyof ReShadeSettings>(
    key: K,
    patch: Partial<ReShadeSettings[K]>,
  ) => void;
  /** Fine-grained post-FX & reflection tuning (Bloom, Vignette, Grain, Floor Reflection). */
  postFxParams: {
    bloomIntensity: number;
    bloomThreshold: number;
    bloomRadius: number;
    vignetteDarkness: number;
    vignetteOffset: number;
    grainOpacity: number;
    floorReflection: number;
    fillColor: string;
    rimColor: string;
    bounceColor: string;
  };
  setPostFxParams: (patch: Partial<{
    bloomIntensity: number;
    bloomThreshold: number;
    bloomRadius: number;
    vignetteDarkness: number;
    vignetteOffset: number;
    grainOpacity: number;
    floorReflection: number;
    fillColor: string;
    rimColor: string;
    bounceColor: string;
  }>) => void;
  /** Per-effect switches for the composer's screen-space passes. */
  fx: { smaa: boolean; bloom: boolean; dof: boolean; vignette: boolean; grain: boolean };
  /** Contrast, saturation, ambient and the colour overlays. */
  grade: GradeSettings;
  /** Active procedural HDR environment lighting preset */
  envMode: EnvMode;
  /** Environment rotation around Y axis in degrees [0, 360) */
  envRotation: number;
  envIntensity: number;
  exposure: number;
  setExposure: (value: number) => void;
  /** Active 3D stage and background mode */
  backgroundMode: BackgroundMode;
  /** Custom GLB URL when backgroundMode is 'custom-3d' */
  customBackgroundUrl: string | null;
  setBackgroundMode: (mode: BackgroundMode) => void;
  setCustomBackgroundUrl: (url: string | null) => void;
  lighting: LightingSettings;
  cameraRotateSpeed: number;
  setLighting: (patch: Partial<LightingSettings>) => void;
  setEnvIntensity: (value: number) => void;
  setCameraRotateSpeed: (value: number) => void;
  /** Skin glossiness / specular sheen level [0.0 = matte, 1.0 = oiled/wet] */
  skinGloss: number;
  /** SSS strength multiplier on top of the gloss-derived parameters [0..1].
   *  1 reproduces the gloss-only mapping this app has always used. */
  skinSss: number;
  /** Additional synthetic pore detail [0..1]; 0 retains authored normals only. */
  skinDetail: number;
  /** Specular sheen strength [0..1]. Independent of `skinGloss`, which drives
   *  roughness: this is the broad fabric-like highlight on top of it. */
  skinSheen: number;
  /** Clearcoat-driven wet-skin look [0 = dry, 1 = soaked]. Scales the material's
   *  clearcoat/clearcoatRoughness, same mechanism ENB's `[WETSURFACES]` scales
   *  live — a second near-mirror lobe on top of the base skin lobe. */
  skinWetness: number;
  setSkinWetness: (v: number) => void;
  /** Lip-only wet/gloss boost on top of `skinWetness` [0..1]; 0 = lips follow
   *  body wetness exactly, 1 = full lip-gloss clearcoat regardless of body. */
  lipWetness: number;
  setLipWetness: (v: number) => void;
  /** Normal map depth/scale multiplier [0.0 = flat/off, 1.0 = standard, 2.5 = punchy depth]. */
  skinNormalStrength: number;
  setSkinNormalStrength: (v: number) => void;
  /** Skin tone color tint `#rrggbb`. '#ffffff' = untinted raw diffuse. */
  skinColor: string;
  /** Eyebrow tint `#rrggbb`. Default '#2B1A0A' matching Skyrim creation studio. */
  browColor: string;
  setBrowColor: (c: string) => void;
  /** Whether the scalp cap and hairline underlay are visible (default: true). */
  showScalp: boolean;
  setShowScalp: (showScalp: boolean) => void;
  /** Push the hair-covered cranium inward so a hairstyle seats over the skull. */
  craniumShrink: boolean;
  setCraniumShrink: (v: boolean) => void;
  /** Inward offset in millimetres (0 = off). */
  craniumShrinkMm: number;
  setCraniumShrinkMm: (v: number) => void;
  /** Mask band edges in head-local metres; see `lib/hair/craniumShrink`. */
  craniumBands: CraniumMaskBands;
  setCraniumBand: (key: keyof CraniumMaskBands, v: number) => void;
  resetCraniumBands: () => void;
  /** Eyebrow opacity [0..1]. Default 1.0 (100%). */
  browOpacity: number;
  setBrowOpacity: (v: number) => void;
  /** Eyebrow specular gloss [0..1]. Default 0.15 (15%). */
  browGloss: number;
  setBrowGloss: (v: number) => void;
  /** Eyebrow glossiness sharpness [0..1]. Default 0.15 (15%). */
  browGlossy: number;
  setBrowGlossy: (v: number) => void;
  /** Eyelash tint `#rrggbb`. Default '#1a1412' matching the lash material. */
  lashesColor: string;
  setLashesColor: (c: string) => void;
  /** Eyelash opacity [0..1]. Default 1.0 (100%). */
  lashesOpacity: number;
  setLashesOpacity: (v: number) => void;
  /** Favorited brow IDs. */
  favoriteBrows: string[];
  toggleFavoriteBrow: (id: string) => void;
  /** Display transform applied after the linear composer. */
  toneMapping: ToneMappingId;
  /** Whether the graphics workspace is the active left dock panel. */
  graphicsOpen: boolean;
  /** Whether the camera workspace is the active left dock panel. */
  cameraOpen: boolean;
  /** Active left workspace. All four panels stay mounted behind it. */
  workspace: Workspace;
  /** HUD-hidden preview: every chrome panel disappears, the gutter stays. */
  previewMode: boolean;

  sliders: Record<RegionId, SliderValues>;
  poses: Record<RegionId, GizmoPose>;
  preset: string;
  utils: UtilityToggles;
  /** Chosen MO2 asset per category. Missing = the manifest's own default. */
  assetSelection: AssetSelection;
  assetCatalogues: AssetCatalogues;
  /**
   * Worn garments, one `clothingMesh` id per equipment slot.
   *
   * Separate from `assetSelection` because that map holds one id per *kind*
   * and the paper-doll wears several garments of the same kind at once. The
   * whole-body outfit keeps using `assetSelection.clothingMesh` — it is the
   * OUTFIT slot and predates this map.
   */
  equipment: EquipSelection;
  /** Which slot the EQUIPMENT picker is filling. */
  equipSlot: EquipSlot;
  setEquipSlot: (slot: EquipSlot) => void;
  /** `null` clears the slot; the store drops the key rather than storing null. */
  setEquip: (patch: Partial<Record<EquipSlot, string | null>>) => void;
  panelMode: 'mesh' | 'texture';
  setPanelMode: (mode: 'mesh' | 'texture') => void;
  setAssets: (patch: Partial<Record<AssetKind, string | null>>) => void;
  setAssetCatalogue: (kind: AssetKind, entries: CatalogueEntry[]) => void;
  /** Which category the asset panel lists. Set by the HUD's sub-tabs. */
  activeCategory: ActiveCategory;
  /** Makeup / tattoo layers, in draw order. */
  overlayLayers: OverlayLayer[];
  /**
   * `kind:id` of the overlay the makeup panel is editing, or null. UI-only —
   * never written to a preset and never persisted with the session.
   */
  activeOverlay: string | null;
  /** Set while the user is dragging a slider so the gizmo yields to it. */
  activeSlider: SliderId | null;
  /** Bumped whenever a preset is applied, to retrigger camera framing. */
  presetNonce: number;
  /** Camera vertical field-of-view in degrees [15..60]. Default 27. */
  cameraFov: number;
  /** Depth-of-field focus targeting mode. */
  cameraFocusMode: 'auto' | 'face' | 'manual';
  /** Manual focus plane distance in metres (used when cameraFocusMode === 'manual'). */
  cameraFocusDistance: number;
  /** Depth-of-field bokeh blur strength [0..4]. */
  cameraBokehScale: number;
  /** Derived framing height; never persisted. */
  characterHeight: number;
  /** Active camera framing: auto, or locked to face / bust / body. */
  cameraFraming: CameraFraming;
  /** Whether camera automatically frames & clamps bounds per tab/sub-section. */
  cameraLockMode: CameraLockMode;
  /** Nonce request for programmatic camera angle / framing transitions. */
  cameraPoseRequest: CameraPoseRequest | null;
  /** When true, slot naming restrictions are ignored so any clothing or accessory can be equipped into any slot. */
  unrestrictedSlots: boolean;
  setUnrestrictedSlots: (val: boolean) => void;
  toggleUnrestrictedSlots: () => void;
  /** When true, 0Necoco BodySlide sliders and BodySlide presets are shown. Defaults to false. */
  nsfwEnabled: boolean;
  setNsfwEnabled: (val: boolean) => void;
  /** Scene stage groups hidden by the ceiling toggle. Transient; never persisted. */
  hiddenStageGroups: string[];
  toggleStageGroup: (group: string) => void;

  setActiveRegion: (id: RegionId) => void;
  setFeaturesSection: (section: FaceSectionId | null) => void;
  setFeaturesMode: (mode: 'sculpt' | 'handle') => void;
  setPhysiqueSection: (section: string | null) => void;
  setMakeupSection: (section: string | null) => void;
  setFaceMorph: (name: string, value: number) => void;
  randomizeFaceSculpt: () => void;
  setPrimaryTab: (t: string) => void;
  setSubTab: (t: string) => void;
  setTransformMode: (m: TransformMode) => void;
  setBisymmetry: (v: boolean) => void;
  setAsymmetry: (v: boolean) => void;
  setShowMesh: (v: boolean) => void;
  setEnbPreset: (preset: EnbPreset) => void;
  setEnbEnabled: (enabled: boolean) => void;
  /** Flips one composer effect on or off. */
  toggleFx: (key: keyof CharacterState['fx']) => void;
  /** Patches the grade, leaving the overlay rows alone. */
  setGrade: (patch: Partial<Omit<GradeSettings, 'overlays'>>) => void;
  setOverlay: (index: 0 | 1 | 2, patch: Partial<ColorOverlay>) => void;
  setEnvMode: (mode: EnvMode) => void;
  setEnvRotation: (rotation: number) => void;
  setSkinGloss: (v: number) => void;
  setSkinSss: (v: number) => void;
  setSkinDetail: (v: number) => void;
  setSkinSheen: (v: number) => void;
  setSkinColor: (v: string) => void;
  /** Unknown tone-mapping ids are ignored rather than stored. */
  setToneMapping: (id: ToneMappingId) => void;
  setGraphicsOpen: (open: boolean) => void;
  setCameraOpen: (open: boolean) => void;
  setWorkspace: (workspace: Workspace) => void;
  setPreviewMode: (preview: boolean) => void;
  setSlider: (id: SliderId, value: number) => void;
  setActiveSlider: (id: SliderId | null) => void;
  setPose: (patch: Partial<GizmoPose>) => void;
  applyPreset: (id: string) => void;
  resetToBaseHead: (name?: string) => void;
  toggleUtil: (key: keyof UtilityToggles) => void;
  /** Picks one option of a category; `null` clears back to the default. */
  setAsset: (kind: AssetKind, id: string | null) => void;
  setActiveCategory: (c: ActiveCategory) => void;
  /** Adds a layer, or replaces the one already using that kind + id. */
  toggleOverlay: (layer: OverlayLayer) => void;
  setOverlayOpacity: (kind: AssetKind, id: string, opacity: number) => void;
  setOverlayColor: (kind: AssetKind, id: string, color: string) => void;
  /** Sets how the layer combines with the atlas; unknown modes are ignored. */
  setOverlayBlend: (kind: AssetKind, id: string, blend: OverlayBlend) => void;
  /** Sets mask coverage 0–1 (clamped; non-finite input is ignored). */
  setOverlayCoverage: (kind: AssetKind, id: string, coverage: number) => void;
  setActiveOverlay: (key: string | null) => void;
  clearOverlays: (kind?: AssetKind) => void;
  setOverlayLayers: (layers: OverlayLayer[]) => void;
  setName: (n: string) => void;
  resetRegion: () => void;
  /** Replaces every region's bank with a parsed preset. */
  loadPreset: (payload: PresetPayload, sculptHeadId?: string) => void;
  /** Everything the exporter needs to write a preset file. */
  snapshotPreset: () => PresetFile;
  setCameraFov: (fov: number) => void;
  setCameraFocusMode: (mode: 'auto' | 'face' | 'manual') => void;
  setCameraFocusDistance: (dist: number) => void;
  setCameraBokehScale: (scale: number) => void;
  setCameraFraming: (framing: CameraFraming) => void;
  setCameraLockMode: (mode: CameraLockMode) => void;
  toggleCameraLockMode: () => void;
  triggerCameraPose: (pose: Omit<CameraPoseRequest, 'nonce'>) => void;
  resetCameraView: () => void;
  toast: string | null;
  showToast: (msg: string) => void;
}

/**
 * The live character, persisted across reloads.
 *
 * `persist` writes a *slice* (`lib/session.ts` → `pickSession`) to
 * `localStorage` after every `set`, so an F5 lands back on the face the user
 * was building instead of the startup default. Two details are load-bearing:
 *
 * - `skipHydration: true`. The store module is imported while rendering on the
 *   server, where there is no `localStorage`; hydrating in the initializer
 *   would either mismatch the server HTML or, worse, make the first client
 *   render disagree with it. `CharacterCreation` calls `rehydrate()` from an
 *   effect instead — after mount, once, with a real storage.
 * - `merge` coerces instead of spreading. What comes back from storage is
 *   arbitrary JSON; see `coerceSession`.
 */
function anatomySnapshot(s: AnatomySnapshot): AnatomySnapshot {
  return { anatomy: { ...s.anatomy }, anatomyAsymmetry: { ...s.anatomyAsymmetry }, anatomyColors: { ...s.anatomyColors } };
}

/** Same number under the old serialized compare: `NaN` serialized as `null`,
 *  so two NaNs read as equal there and still do. Everything else is `===`
 *  (`-0 === 0` stays true, as the JSON form had it). */
const sameNumber = (a: number | undefined, b: number | undefined) =>
  a === b || (a !== a && b !== b);

/* The three anatomy banks are closed vocabularies (`ANATOMY_PARAMS`,
   `ANATOMY_COLOR_DEFS`), so comparing the fixed key sets is both exact and
   allocation-free — unlike a `JSON.stringify` of two whole snapshots, which
   this used to do on every slider event. An absent asymmetry key still
   compares unequal to an explicit `0`, matching the old serialized form. */
function anatomyDiffers(current: AnatomySnapshot, next: Partial<AnatomySnapshot>): boolean {
  if (next.anatomy) {
    for (const p of ANATOMY_PARAMS) if (!sameNumber(current.anatomy[p.id], next.anatomy[p.id])) return true;
  }
  if (next.anatomyAsymmetry) {
    for (const p of ANATOMY_PARAMS) {
      if (p.bilateral && !sameNumber(current.anatomyAsymmetry[p.id], next.anatomyAsymmetry[p.id])) return true;
    }
  }
  if (next.anatomyColors) {
    for (const p of ANATOMY_COLOR_DEFS) if (current.anatomyColors[p.id] !== next.anatomyColors[p.id]) return true;
  }
  return false;
}

function anatomyPatch(s: CharacterState, patch: Partial<AnatomySnapshot>): Partial<CharacterState> {
  if (!anatomyDiffers(s, patch)) return {};
  return { ...patch, anatomyFuture: [],
    anatomyPast: s.anatomyEditStart ? s.anatomyPast : [...s.anatomyPast, anatomySnapshot(s)].slice(-30) };
}

/* ── face history ─────────────────────────────────────────────────────────
   A second, wider history than `anatomyPast`: one entry is everything that
   changes the face — both slider banks, gizmo poses, the advanced anatomy
   values and the mode that makes them deform. Hair, equipment, lighting and
   camera state are deliberately absent, so undoing a nose edit cannot revert
   a wardrobe change made after it. */
const FACE_HISTORY_LIMIT = 50;

function clonePose(p: GizmoPose): GizmoPose {
  return { offset: [...p.offset], rotation: [...p.rotation], scale: [...p.scale] };
}

function cloneSliderBank(bank: Record<RegionId, SliderValues>): Record<RegionId, SliderValues> {
  return Object.fromEntries(REGIONS.map((r) => [r.id, { ...bank[r.id] }])) as Record<RegionId, SliderValues>;
}

function clonePoseBank(bank: Record<RegionId, GizmoPose>): Record<RegionId, GizmoPose> {
  return Object.fromEntries(REGIONS.map((r) => [r.id, clonePose(bank[r.id])])) as Record<RegionId, GizmoPose>;
}

function faceSnapshot(s: CharacterState): FaceSnapshot {
  return {
    ...anatomySnapshot(s),
    sliders: cloneSliderBank(s.sliders),
    poses: clonePoseBank(s.poses),
    faceMorphs: { ...s.faceMorphs },
    anatomyMode: s.anatomyMode,
  };
}

function faceMorphsDiffers(a: Record<string, number>, b: Record<string, number>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  for (const k of keysA) {
    if (!sameNumber(a[k] ?? 0, b[k] ?? 0)) return true;
  }
  for (const k of keysB) {
    if (!sameNumber(a[k] ?? 0, b[k] ?? 0)) return true;
  }
  return false;
}

/* Structural compares against the fixed banks — no clones, no `JSON.stringify`.
   Used both by `faceHistory` (is this patch a no-op?) and by `commitEdit`
   (did the closed transaction change the face at all?). */
function sliderBankDiffers(
  current: Record<RegionId, SliderValues>,
  previous: Record<RegionId, SliderValues>,
): boolean {
  for (const region of REGIONS) {
    const a = current[region.id];
    const b = previous[region.id];
    if (a === b) continue;
    for (const id in SLIDERS_BY_ID) {
      if (!sameNumber(a[id as SliderId], b[id as SliderId])) return true;
    }
  }
  return false;
}

function poseDiffers(a: GizmoPose, b: GizmoPose): boolean {
  for (let i = 0; i < 3; i++) {
    if (!sameNumber(a.offset[i], b.offset[i])) return true;
    if (!sameNumber(a.rotation[i], b.rotation[i])) return true;
    if (!sameNumber(a.scale[i], b.scale[i])) return true;
  }
  return false;
}

function poseBankDiffers(
  current: Record<RegionId, GizmoPose>,
  previous: Record<RegionId, GizmoPose>,
): boolean {
  for (const region of REGIONS) {
    const a = current[region.id];
    const b = previous[region.id];
    if (a !== b && poseDiffers(a, b)) return true;
  }
  return false;
}

function faceSnapshotDiffers(s: CharacterState, previous: FaceSnapshot): boolean {
  return s.anatomyMode !== previous.anatomyMode
    || anatomyDiffers(s, previous)
    || sliderBankDiffers(s.sliders, previous.sliders)
    || poseBankDiffers(s.poses, previous.poses)
    || faceMorphsDiffers(s.faceMorphs, previous.faceMorphs);
}

/** Whether applying `patch` would move any face field. Only the banks the
 *  patch actually carries are inspected, so a slider move never walks — let
 *  alone serializes — the other regions' banks or the anatomy dictionaries. */
function facePatchDiffers(s: CharacterState, patch: Partial<CharacterState>): boolean {
  if (patch.anatomyMode !== undefined && patch.anatomyMode !== s.anatomyMode) return true;
  if (patch.faceMorphs && faceMorphsDiffers(s.faceMorphs, patch.faceMorphs)) return true;
  if (patch.sliders) {
    for (const region of REGIONS) {
      const next = patch.sliders[region.id];
      /* A patch that omits a region leaves it alone. */
      if (!next) continue;
      const current = s.sliders[region.id];
      if (next === current) continue;
      for (const id in SLIDERS_BY_ID) {
        if (!sameNumber(next[id as SliderId], current[id as SliderId])) return true;
      }
    }
  }
  if (patch.poses) {
    for (const region of REGIONS) {
      const next = patch.poses[region.id];
      if (!next) continue;
      const current = s.poses[region.id];
      if (next !== current && poseDiffers(next, current)) return true;
    }
  }
  return anatomyDiffers(s, patch);
}

/** The live-store partial that puts a stored face back on screen. */
function faceRestore(snap: FaceSnapshot): Partial<CharacterState> {
  return {
    ...anatomySnapshot(snap),
    sliders: cloneSliderBank(snap.sliders),
    poses: clonePoseBank(snap.poses),
    faceMorphs: { ...snap.faceMorphs },
    anatomyMode: snap.anatomyMode,
  };
}

/**
 * Wrap a face-changing patch with history bookkeeping.
 *
 * - While hold-compare is up the live face is the baseline, so every write is
 *   ignored: the release must restore exactly the pre-hold edit.
 * - A write that changes nothing adds nothing (sliders fire per pointer move).
 * - Inside `beginFaceEdit`/`endFaceEdit` the whole drag is one entry: the
 *   snapshot is taken on the first `begin`, not on every intermediate value.
 */
function faceHistory(s: CharacterState, patch: Partial<CharacterState>): Partial<CharacterState> {
  if (s.faceCompareStart) return {};
  /* Decide on the patch's own fields. Cloning the two full face snapshots only
     to throw them away on a no-op was most of a pointer move's allocation. */
  if (!facePatchDiffers(s, patch)) return {};
  /* Any open transaction — including one the advanced panel opened on its own
     via `beginAnatomyEdit` — takes one entry for the whole drag. */
  const inTransaction = Boolean(s.faceEditStart || s.anatomyEditStart);
  return {
    ...patch,
    /* The first edit anchors the compare baseline to the face as it was
       before that edit; otherwise hold-compare would always show the value
       the user is already looking at. Inside a transaction `s` is still the
       pre-drag face, so this is the same snapshot the open entry holds. */
    ...(s.faceBaseline ? {} : { faceBaseline: faceSnapshot(s) }),
    faceFuture: [],
    facePast: inTransaction ? s.facePast : [...s.facePast, faceSnapshot(s)].slice(-FACE_HISTORY_LIMIT),
  };
}

/** An anatomy write: recorded in the advanced (`anatomyPast`) history *and*
 *  in the face history, and ignored entirely while hold-compare is up. */
function faceAnatomyPatch(s: CharacterState, patch: Partial<AnatomySnapshot>): Partial<CharacterState> {
  if (!Object.keys(patch).length) return {};
  const anatomy = anatomyPatch(s, patch);
  return Object.keys(anatomy).length ? faceHistory(s, anatomy) : {};
}

/**
 * Close whatever transaction is open and write one entry per stack.
 *
 * The face and advanced histories share the drag: `beginFaceEdit` and
 * `beginAnatomyEdit` open both markers, so a control column drag that drives
 * both slider banks and `setAnatomy` still produces exactly one entry in each.
 */
function commitEdit(s: CharacterState): Partial<CharacterState> {
  const faceStart = s.faceEditStart;
  const anatomyStart = s.anatomyEditStart;
  if (!faceStart && !anatomyStart) return {};
  const anatomyChanged = anatomyStart ? anatomyDiffers(s, anatomyStart) : false;
  const faceChanged = faceStart ? faceSnapshotDiffers(s, faceStart) : anatomyChanged;
  return {
    faceEditStart: null,
    anatomyEditStart: null,
    ...(faceChanged && faceStart
      ? { facePast: [...s.facePast, faceStart].slice(-FACE_HISTORY_LIMIT), faceFuture: [] } : {}),
    ...(anatomyChanged && anatomyStart
      ? { anatomyPast: [...s.anatomyPast, anatomyStart].slice(-30) } : {}),
  };
}

/**
 * Keep the advanced stack aligned when a face step moves the anatomy.
 *
 * The advanced controls write to both stacks; a face step that restores an
 * older anatomy block must pop `anatomyPast` with it, or the panel's own undo
 * would later re-apply a value this call already left behind. A step that did
 * not touch anatomy (a slider drag) leaves the advanced stack alone.
 */
function anatomyStep(s: CharacterState, snap: FaceSnapshot, direction: 'undo' | 'redo'): Partial<CharacterState> {
  if (!anatomyDiffers(s, snap)) return {};
  return direction === 'undo'
    ? { anatomyPast: s.anatomyPast.slice(0, -1),
        anatomyFuture: [...s.anatomyFuture, anatomySnapshot(s)].slice(-30) }
    : { anatomyFuture: s.anatomyFuture.slice(0, -1),
        anatomyPast: [...s.anatomyPast, anatomySnapshot(s)].slice(-30) };
}

/** A different head target invalidates every stored face: drop both histories
 *  and the compare baseline rather than let undo cross onto another mesh. */
function faceRebase(): Pick<CharacterState,
  'facePast' | 'faceFuture' | 'faceEditStart' | 'faceCompareStart' | 'faceBaseline'> {
  return { facePast: [], faceFuture: [], faceEditStart: null, faceCompareStart: null, faceBaseline: null };
}

/** The face being built. While compare is held the live fields contain the
 *  baseline, so saving/exporting must read the edited copy kept in
 *  `faceCompareStart` instead. */
function liveFaceState(s: CharacterState): CharacterState {
  return s.faceCompareStart ? ({ ...s, ...faceRestore(s.faceCompareStart) } as CharacterState) : s;
}

export const useCharacter = create<CharacterState>()(persist((set, get) => ({
  anatomy: coerceAnatomy(),
  anatomyAsymmetry: coerceAsymmetry(),
  anatomyColors: coerceAnatomyColors(),
  anatomyMode: 'legacy',
  anatomyPast: [], anatomyFuture: [], anatomyEditStart: null,
  facePast: [], faceFuture: [], faceEditStart: null,
  faceCompareStart: null, faceBaseline: null,
  /* One transaction, two stacks. A control column drag may write both slider
     banks and advanced anatomy before it ends, so both markers open together
     and `commitEdit` closes them into exactly one entry per stack. */
  beginFaceEdit: () => set(s => s.faceCompareStart || s.faceEditStart ? {} : {
    faceEditStart: faceSnapshot(s),
    ...(s.anatomyEditStart ? {} : { anatomyEditStart: anatomySnapshot(s) }),
  }),
  endFaceEdit: () => set(s => commitEdit(s)),
  /* These walk the wider face history, which also holds anatomy values, so
     they undo both a slider drag and an advanced-control edit. */
  undoFace: () => {
    get().endFaceEdit();
    set((s) => {
      if (s.faceCompareStart) return {};
      const previous = s.facePast.at(-1);
      if (!previous) return {};
      useFaceMorphStore.getState().setFaceSlidersExact(previous.faceMorphs);
      return {
        ...faceRestore(previous),
        facePast: s.facePast.slice(0, -1),
        faceFuture: [...s.faceFuture, faceSnapshot(s)].slice(-FACE_HISTORY_LIMIT),
        ...anatomyStep(s, previous, 'undo'),
      };
    });
  },
  redoFace: () => {
    get().endFaceEdit();
    set((s) => {
      if (s.faceCompareStart) return {};
      const next = s.faceFuture.at(-1);
      if (!next) return {};
      useFaceMorphStore.getState().setFaceSlidersExact(next.faceMorphs);
      return {
        ...faceRestore(next),
        faceFuture: s.faceFuture.slice(0, -1),
        facePast: [...s.facePast, faceSnapshot(s)].slice(-FACE_HISTORY_LIMIT),
        ...anatomyStep(s, next, 'redo'),
      };
    });
  },
  resetFaceRegion: () => {
    get().endFaceEdit();
    set((s) => {
      if (s.faceCompareStart) return {};
      const region = s.activeRegion;
      const sectionMorphs = getFaceSlidersForSection(s.featuresSection ?? region);
      const nextMorphs = { ...s.faceMorphs };
      for (const m of sectionMorphs) {
        delete nextMorphs[m.name];
      }
      useFaceMorphStore.getState().setFaceSlidersExact(nextMorphs);
      return faceHistory(s, {
        sliders: { ...s.sliders, [region]: { ...REGIONS_BY_ID[region].defaults } },
        poses: { ...s.poses, [region]: identityPose() },
        faceMorphs: nextMorphs,
      });
    });
  },
  /* Hold-compare swaps the live face for the baseline and banks the edited
     face; the second call (button release) puts it back. Re-entering while
     held is a no-op, so a repeated pointerdown cannot overwrite the bank. */
  beginFaceCompare: () => set((s) => {
    if (s.faceCompareStart) return {};
    /* The first hold anchors on the face as it is now; later holds reuse the
       baseline an `applyFaceBaseline` re-anchored. */
    const baseline = s.faceBaseline ?? faceSnapshot(s);
    useFaceMorphStore.getState().setFaceSlidersExact(baseline.faceMorphs);
    return { faceCompareStart: faceSnapshot(s), faceBaseline: baseline, ...faceRestore(baseline) };
  }),
  endFaceCompare: () => set((s) => {
    if (!s.faceCompareStart) return {};
    useFaceMorphStore.getState().setFaceSlidersExact(s.faceCompareStart.faceMorphs);
    return { ...faceRestore(s.faceCompareStart), faceCompareStart: null };
  }),
  applyFaceBaseline: () => set(s =>
    s.faceCompareStart
      /* Mid-hold: the live fields are the baseline, so re-anchor from the
         banked edited face without touching what is on screen. */
      ? { faceBaseline: faceSnapshot({ ...s, ...faceRestore(s.faceCompareStart) } as CharacterState) }
      : { faceBaseline: faceSnapshot(s) }),
  setAnatomyMode: (mode) => { get().endAnatomyEdit(); set(s => {
    const next: AnatomyMode = mode === 'advanced' ? 'advanced' : 'legacy';
    /* The mode changes which face is on screen, so it belongs in face history. */
    return s.anatomyMode === next ? {} : faceHistory(s, { anatomyMode: next });
  }); },
  /* The advanced panel opens this on its own; it participates in the same
     face history, so its drags batched and undone through `undoFace` too. */
  beginAnatomyEdit: () => set(s => s.faceCompareStart || s.anatomyEditStart ? {} : {
    anatomyEditStart: anatomySnapshot(s),
    ...(s.faceEditStart ? {} : { faceEditStart: faceSnapshot(s) }),
  }),
  endAnatomyEdit: () => set(s => commitEdit(s)),
  setAnatomy: (id, value) => {
    if (Object.hasOwn(LEGACY_SILHOUETTE_MAPPING, id) && Number.isFinite(value)) {
      useBodySlideStore.getState().setSlider(LEGACY_SILHOUETTE_MAPPING[id], value);
    }
    set(s => !Object.hasOwn(ANATOMY_BY_ID, id) || !Number.isFinite(value) ? {} :
      faceAnatomyPatch(s, { anatomy: coerceAnatomy({ ...s.anatomy, [id]: value }) }));
  },
  setBodyAnatomyBatch: (patch) => set(s => {
    const next = { ...s.anatomy };
    for (const [k, v] of Object.entries(patch)) {
      if (Object.hasOwn(ANATOMY_BY_ID, k) && ANATOMY_BY_ID[k as AnatomyParamId].group === 'body' && Number.isFinite(v)) {
        next[k as AnatomyParamId] = v;
      }
    }
    return { anatomy: coerceAnatomy(next) };
  }),
  setAnatomyAsymmetry: (id, value) => set(s => !Object.hasOwn(ANATOMY_BY_ID, id) || !ANATOMY_BY_ID[id].bilateral || !Number.isFinite(value) ? {} :
    faceAnatomyPatch(s, { anatomyAsymmetry: coerceAsymmetry({ ...s.anatomyAsymmetry, [id]: value }) })),
  setAnatomyColor: (id, value) => set(s => !ANATOMY_COLOR_DEFS.some(p => p.id === id) || !/^#[0-9a-f]{6}$/i.test(value) ? {} :
    faceAnatomyPatch(s, { anatomyColors: coerceAnatomyColors({ ...s.anatomyColors, [id]: value }) })),
  applyAnatomyPreset: (id) => {
    get().endAnatomyEdit();
    const preset = ANATOMY_PRESETS.find(p => p.id === id);
    if (preset && Object.keys(preset.values).length) set(s => faceAnatomyPatch(s, {
      anatomy: applyPresetValues(s.anatomy, preset.group, preset.values),
    }));
  },
  resetAnatomyGroup: (group) => {
    get().endAnatomyEdit();
    set(s => {
      const anatomy = { ...s.anatomy }, anatomyAsymmetry = { ...s.anatomyAsymmetry }, anatomyColors = { ...s.anatomyColors };
      for (const p of ANATOMY_PARAMS) if (p.group === group) { anatomy[p.id] = p.default; if (p.bilateral) anatomyAsymmetry[p.id] = 0; }
      for (const p of ANATOMY_COLOR_DEFS) if (p.group === group) anatomyColors[p.id] = p.default;
      return faceAnatomyPatch(s, { anatomy, anatomyAsymmetry, anatomyColors });
    });
  },
  /* These walk only the advanced slice, exactly as they did before the face
     history existed. A face step that moves anatomy keeps this stack aligned
     via `anatomyStep`, so the two can never disagree about the live face. */
  undoAnatomy: () => { get().endAnatomyEdit(); set(s => {
    if (s.faceCompareStart) return {};
    const previous = s.anatomyPast.at(-1);
    return previous ? { ...anatomySnapshot(previous), anatomyPast: s.anatomyPast.slice(0, -1),
      anatomyFuture: [...s.anatomyFuture, anatomySnapshot(s)].slice(-30) } : {};
  }); },
  redoAnatomy: () => { get().endAnatomyEdit(); set(s => {
    if (s.faceCompareStart) return {};
    const next = s.anatomyFuture.at(-1);
    return next ? { ...anatomySnapshot(next), anatomyFuture: s.anatomyFuture.slice(0, -1),
      anatomyPast: [...s.anatomyPast, anatomySnapshot(s)].slice(-30) } : {};
  }); },
  hair: PRESETS[0].hair ? coerceHair({ ...DEFAULT_HAIR, ...PRESETS[0].hair }) : { ...DEFAULT_HAIR },
  hairTab: 'STYLE',
  setHairTab: (hairTab) => set({ hairTab }),
  eye: { ...DEFAULT_EYE },
  setEye: (patch) => set((s) => ({ eye: coerceEye({ ...s.eye, ...patch }) })),
  resetEye: () => set({ eye: { ...DEFAULT_EYE } }),
  studioPage: 'default',
  setStudioPage: (studioPage) => set({ studioPage }),
  studioStep: 'preset',
  setStudioStep: (studioStep) => set({ studioStep }),
  appearanceRootOpen: true,
  setAppearanceRootOpen: (appearanceRootOpen) => set({ appearanceRootOpen }),
  setHair: (patch) => set((s) => {
    const shapeKeys = ['lengthCm', 'bangs', 'side', 'back', 'volume', 'curl', 'wave', 'wispiness', 'asymmetry'];
    const nextHair = coerceHair({ ...s.hair, ...patch,
      style: shapeKeys.some((key) => key in patch) ? 'custom' : s.hair.style });
    return { hair: nextHair };
  }),
  applyHairStyle: (id) => set((s) => {
    const hair = hairStyle(s.hair, id);
    if (hair === s.hair) return s;
    const assetSelection = { ...s.assetSelection };
    delete assetSelection.hairMesh;
    return { hair, assetSelection };
  }),
  name: NAME_DEFAULT,
  stats: { faces: 47868, verts: 2998, tris: 1179 },
  activeRegion: 'nose',
  featuresSection: null,
  featuresMode: 'sculpt',
  physiqueSection: null,
  makeupSection: null,
  faceMorphs: {},
  ubeMorphs: {},
  setUbeMorph: (name, value) =>
    set((s) => {
      const clamped = Math.max(-2, Math.min(2, Math.round(value * 1000) / 1000));
      const next = { ...s.ubeMorphs };
      if (Math.abs(clamped) <= 0.001) delete next[name];
      else next[name] = clamped;
      return { ubeMorphs: next };
    }),
  setUbeMorphs: (next) => set({ ubeMorphs: coerceUbeMorphs(next) }),
  resetUbeMorphCategory: (names) =>
    set((s) => {
      const next = { ...s.ubeMorphs };
      for (const n of names) delete next[n];
      return { ubeMorphs: next };
    }),
  resetUbeMorphs: () => set({ ubeMorphs: {} }),
  sculptBrushMode: 'inflate',
  setSculptBrushMode: (sculptBrushMode) => set({ sculptBrushMode }),
  sculptBrushRadius: 0.025,
  setSculptBrushRadius: (r) => set({ sculptBrushRadius: Math.min(0.08, Math.max(0.005, r)) }),
  sculptBrushStrength: 0.35,
  setSculptBrushStrength: (v) => set({ sculptBrushStrength: Math.min(1.0, Math.max(0.05, v)) }),
  sculptBrushSymmetry: true,
  setSculptBrushSymmetry: (sculptBrushSymmetry) => set({ sculptBrushSymmetry }),
  sculptBrushVersion: 0,
  bumpSculptBrushVersion: () => set((s) => ({ sculptBrushVersion: s.sculptBrushVersion + 1 })),
  resetSculptBrush: () => {
    clearSculptBrushDeltas();
    set((s) => ({ sculptBrushVersion: s.sculptBrushVersion + 1 }));
  },
  bodyOverlays: createDefaultBodyPaintMap(),
  setBodyPaint: (slot, patch) =>
    set((s) => ({
      bodyOverlays: {
        ...s.bodyOverlays,
        [slot]: { ...s.bodyOverlays[slot], ...patch },
      },
    })),
  resetBodyPaint: (slot) =>
    set((s) => {
      const defaults = createDefaultBodyPaintMap();
      if (!slot) return { bodyOverlays: defaults };
      return {
        bodyOverlays: {
          ...s.bodyOverlays,
          [slot]: defaults[slot],
        },
      };
    }),
  primaryTab: 'FACE',
  subTab: 'SKIN',
  appMode: 'studio',
  setAppMode: (appMode) =>
    set((s) => ({
      appMode,
      ...(appMode === 'scene'
        ? { showMesh: false, previewMode: false }
        : {}),
      ...(appMode === 'studio' && s.cameraLockMode === 'locked' ? { cameraFraming: 'auto' as const } : {}),
    })),
  bodyTab: 'gear',
  setBodyTab: (bodyTab) => set({ bodyTab }),
  transformMode: 'translate',
  bisymmetry: true,
  asymmetry: false,
  showMesh: false,
  garmentVisible: true,
  setGarmentVisible: (garmentVisible) => set({ garmentVisible }),
  bodyPoseId: 'rest',
  setBodyPose: (bodyPoseId) => set({ bodyPoseId }),
  poseIntensity: 1.0,
  setPoseIntensity: (poseIntensity) => set({ poseIntensity: Math.min(1.5, Math.max(0, poseIntensity)) }),
  animationSpeed: 1.0,
  setAnimationSpeed: (animationSpeed) => { if (Number.isFinite(animationSpeed)) set({ animationSpeed: Math.min(2.0, Math.max(0.2, animationSpeed)) }); },
  animationId: 'rest',
  setAnimationId: (animationId) => {
    if (isAnimationId(animationId)) {
      const fullBody = isFullBodyAnimation(animationId);
      set((s) => ({
        animationId,
        ...(fullBody
          ? { cameraFraming: 'body' as const }
          : s.cameraFraming === 'body'
            ? { cameraFraming: 'auto' as const }
            : {}),
      }));
    }
  },
  animationPlaying: true,
  setAnimationPlaying: (animationPlaying) => set({ animationPlaying }),
  availableAnimations: [],
  setAvailableAnimations: (availableAnimations) => set({ availableAnimations }),
  autoBlink: true,
  setAutoBlink: (autoBlink) => set({ autoBlink }),
  blinkPreview: null,
  setBlinkPreview: (v) =>
    set({ blinkPreview: v === null ? null : Math.min(1, Math.max(0, v)) }),
  blinkPulseNonce: 0,
  triggerBlink: () => set((s) => ({ blinkPreview: null, blinkPulseNonce: s.blinkPulseNonce + 1 })),
  facialExpressions: {},
  setFacialExpression: (id, weight) =>
    set((s) => {
      const clamped = Math.min(1, Math.max(0, weight));
      const next = { ...s.facialExpressions };
      if (clamped <= 0.001) {
        delete next[id];
      } else {
        next[id] = clamped;
      }
      return { facialExpressions: next };
    }),
  setFacialExpressions: (next) => set({ facialExpressions: { ...next } }),
  resetFacialExpressions: () => set({ facialExpressions: {} }),
  autoRigUnskinned: true,
  setAutoRigUnskinned: (autoRigUnskinned) => set({ autoRigUnskinned }),
  /* Default weight is 0 (slim _0 mesh) matching Skyrim Creation Engine base. */
  weight: 0,
  setWeight: (_weight) => {
    /* Weight-1 (`_1`) pipeline removed; body weight stays locked at 0 (`_0`). */
  },
  linkFaceToWeight: true,
  setLinkFaceToWeight: (linkFaceToWeight) => set({ linkFaceToWeight }),
  bodyPhysicsEnabled: false,
  bodyPhysicsBounciness: 0.22,
  bodyCollisionsEnabled: false,
  physicsImpulseNonce: 0,
  setBodyPhysicsEnabled: (bodyPhysicsEnabled) => set({ bodyPhysicsEnabled }),
  setBodyPhysicsBounciness: (bodyPhysicsBounciness) => set({ bodyPhysicsBounciness }),
  setBodyCollisionsEnabled: (bodyCollisionsEnabled) => set({ bodyCollisionsEnabled }),
  triggerPhysicsImpulse: () => set((s) => ({ physicsImpulseNonce: s.physicsImpulseNonce + 1 })),
  skinPhysicsEnabled: false,
  skinRippleStrength: 0.75,
  skinTrailingStrength: 0.55,
  skinWaveShape: 'slap',
  skinWaveSpeed: 0.85,
  skinWavelength: 0.055,
  skinDecay: 0.35,
  skinHandTouchEnabled: true,
  skinHandTouchStrength: 0.85,
  skinRelightDents: true,
  skinRippleNonce: 0,
  setSkinPhysicsEnabled: (skinPhysicsEnabled) => set({ skinPhysicsEnabled }),
  setSkinRippleStrength: (skinRippleStrength) => set({ skinRippleStrength }),
  setSkinTrailingStrength: (skinTrailingStrength) => set({ skinTrailingStrength }),
  setSkinWaveShape: (skinWaveShape) => set({ skinWaveShape }),
  setSkinWaveSpeed: (skinWaveSpeed) => set({ skinWaveSpeed }),
  setSkinWavelength: (skinWavelength) => set({ skinWavelength }),
  setSkinDecay: (skinDecay) => set({ skinDecay }),
  setSkinHandTouchEnabled: (skinHandTouchEnabled) => set({ skinHandTouchEnabled }),
  setSkinHandTouchStrength: (skinHandTouchStrength) => set({ skinHandTouchStrength }),
  setSkinRelightDents: (skinRelightDents) => set({ skinRelightDents }),
  triggerSkinRipple: () => set((s) => ({ skinRippleNonce: s.skinRippleNonce + 1 })),
  secondaryPhysicsEnabled: true,
  hairPhysicsEnabled: true,
  clothPhysicsEnabled: true,
  secondaryStiffness: 0.55,
  secondaryDamping: 0.50,
  secondaryWindIntensity: 0.0,
  secondaryImpulseNonce: 0,
  setSecondaryPhysicsEnabled: (secondaryPhysicsEnabled) => set({ secondaryPhysicsEnabled }),
  setHairPhysicsEnabled: (hairPhysicsEnabled) => set({ hairPhysicsEnabled }),
  setClothPhysicsEnabled: (clothPhysicsEnabled) => set({ clothPhysicsEnabled }),
  setSecondaryStiffness: (secondaryStiffness) => set({ secondaryStiffness }),
  setSecondaryDamping: (secondaryDamping) => set({ secondaryDamping }),
  setSecondaryWindIntensity: (secondaryWindIntensity) => set({ secondaryWindIntensity }),
  triggerSecondaryImpulse: () => set((s) => ({ secondaryImpulseNonce: s.secondaryImpulseNonce + 1 })),
  assetSourceId: null,
  /* A different source has different catalogue ids: every pick, cached list
     and overlay tintmask from the previous one is unresolvable and must not
     leak into the new session.

     Two cases must NOT wipe, both of them created by restoring a session:
     `null` means this load could not read the manifest, which says nothing
     about the pack; and an identical id is the ordinary reload. The second
     already returned early; the first is new here — without it a transient
     fetch failure would delete the face the user just restored. */
  setAssetSource: (id) =>
    set((s) => {
      /* `null` is "this load could not read the manifest", not "a different
         pack". Treating it as a switch would delete a restored face whenever
         the fetch blipped, and storing the null would make the next healthy
         load look like a switch. So it carries no information at all. */
      if (id === null || s.assetSourceId === id) return s;
      return {
        assetSourceId: id,
        assetSelection: {},
        assetCatalogues: {},
        equipment: {},
        overlayLayers: [],
        /* The stack is gone, so the panel's selection cannot name a layer. */
        activeOverlay: null,
        activeCategory: 'skin',
        /* The head picks went with it, so the stored faces belong to a mesh
           this session no longer has. */
        ...faceRebase(),
      };
    }),
  hydrated: false,
  restored: false,
  defaultOpened: false,
  /* Transient by construction: `partialize` writes only the fields named in
     `PersistedSession`, so a stored `hydrated: true` can never tell the next
     load its session had already been restored. */
  markHydrated: (restored) => set({ hydrated: true, restored }),
  markDefaultOpened: () => set({ defaultOpened: true }),
  /* The stack starts off so the first frame is exactly the face this app has
     always drawn; the preset is remembered for when the user turns it on. */
  enbPreset: 'enb',
  enbEnabled: true,
  enbParams: {
    enbMix: 0.57,
    reshadeMix: 1,
    sssWarmth: 1.35,
    contrast: 0.08,
    saturation: 0.18,
  },
  setEnbParams: (patch) =>
    set((s) => ({ enbParams: { ...s.enbParams, ...patch } })),
  reshadeEnabled: true,
  reshadePresetId: 'pure',
  reshade: cloneReShadeSettings(RESHADE_PRESETS.pure.settings),
  setReshadeEnabled: (reshadeEnabled) => set({ reshadeEnabled }),
  applyReshadePreset: (id) =>
    set({
      reshadePresetId: id,
      reshade: cloneReShadeSettings(RESHADE_PRESETS[id].settings),
    }),
  updateReshadeTechnique: (key, patch) =>
    set((s) => ({
      reshadePresetId: 'custom',
      reshade: {
        ...s.reshade,
        [key]: { ...s.reshade[key], ...patch },
      },
    })),
  postFxParams: {
    bloomIntensity: 0.16,
    bloomThreshold: 0.9,
    bloomRadius: 0.45,
    vignetteDarkness: 0.48,
    vignetteOffset: 0.34,
    grainOpacity: 0.045,
    floorReflection: 0,
    fillColor: '#dce6f2',
    rimColor: '#f0dfbe',
    bounceColor: '#faeee4',
  },
  setPostFxParams: (patch) =>
    set((s) => ({ postFxParams: { ...s.postFxParams, ...patch } })),
  fx: { smaa: true, bloom: true, dof: false, vignette: true, grain: true },
  grade: {
    contrast: 0,
    saturation: 1,
    ambient: 2,
    filter: 'vanilla',
    overlays: [
      { color: '#e8a33d', amount: 0, enabled: false },
      { color: '#b8b8b8', amount: 0, enabled: false },
      { color: '#d8c39c', amount: 0, enabled: false },
    ],
  },
  envMode: 'studio',
  envRotation: 0,
  envIntensity: 0.5,
  exposure: 1,
  setExposure: value => set(s => ({ exposure: bounded(value, s.exposure, 0.1, 4) })),
  backgroundMode: 'studio-rig',
  customBackgroundUrl: null,
  lighting: { intensity: 1.15, fill: 0.45, rim: 1, azimuth: 35, elevation: 20, keyColor: '#fff6ed' },
  cameraRotateSpeed: CAMERA_ROTATE_SPEED_DEFAULT,
  skinGloss: 1,
  skinSss: 0,
  skinDetail: 1,
  skinSheen: 0,
  skinWetness: 1,
  lipWetness: 0,
  skinNormalStrength: 0,
  skinColor: '#ffffff',
  browColor: '#000000',
  setBrowColor: (browColor) => set({ browColor }),
  showScalp: false,
  setShowScalp: (showScalp) => set({ showScalp }),
  craniumShrink: true,
  setCraniumShrink: (craniumShrink) => set({ craniumShrink }),
  craniumShrinkMm: CRANIUM_SHRINK_LIMITS.default,
  setCraniumShrinkMm: (v) => set({
    craniumShrinkMm: Math.min(CRANIUM_SHRINK_LIMITS.max, Math.max(CRANIUM_SHRINK_LIMITS.min, v)),
  }),
  craniumBands: DEFAULT_CRANIUM_BANDS,
  setCraniumBand: (key, v) => set((s) => ({
    craniumBands: coerceCraniumBands({ ...s.craniumBands, [key]: v }),
  })),
  resetCraniumBands: () => set({ craniumBands: DEFAULT_CRANIUM_BANDS }),
  browOpacity: PRESETS[0].browOpacity ?? 1.0,
  setBrowOpacity: (browOpacity) => set({ browOpacity: Math.min(1, Math.max(0, browOpacity)) }),
  browGloss: PRESETS[0].browGloss ?? 0.15,
  setBrowGloss: (browGloss) => set({ browGloss: Math.min(1, Math.max(0, browGloss)) }),
  browGlossy: 0,
  setBrowGlossy: (browGlossy) => set({ browGlossy: Math.min(1, Math.max(0, browGlossy)) }),
  lashesColor: '#1a1412',
  /* An invalid or non-string value is ignored rather than stored, so a bad
     colour from an imported preset cannot put an unparseable tint on screen. */
  setLashesColor: (lashesColor) =>
    set(lashesColor && /^#[0-9a-f]{6}$/i.test(lashesColor) ? { lashesColor } : {}),
  lashesOpacity: 1,
  setLashesOpacity: (v) => { if (Number.isFinite(v)) set({ lashesOpacity: Math.min(1, Math.max(0, v)) }); },
  favoriteBrows: [],
  toggleFavoriteBrow: (id) =>
    set((s) => ({
      favoriteBrows: s.favoriteBrows.includes(id)
        ? s.favoriteBrows.filter((b) => b !== id)
        : [...s.favoriteBrows, id],
    })),
  toneMapping: 'neutral',
  graphicsOpen: false,
  cameraOpen: false,
  workspace: 'edit',
  previewMode: false,
  characterHeight: 1.554,
  cameraFov: 30,
  cameraFocusMode: 'auto',
  cameraFocusDistance: 0.72,
  cameraBokehScale: 0.55,
  cameraFraming: 'auto',
  cameraLockMode: 'free',
  cameraPoseRequest: null,
  unrestrictedSlots: true,
  setUnrestrictedSlots: (unrestrictedSlots) => set({ unrestrictedSlots }),
  toggleUnrestrictedSlots: () => set((s) => ({ unrestrictedSlots: !s.unrestrictedSlots })),
  nsfwEnabled: false,
  setNsfwEnabled: (nsfwEnabled) => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('skycreation:nsfwEnabled', String(nsfwEnabled));
      } catch {
        // Ignore storage errors
      }
    }
    set((s) => ({
      nsfwEnabled,
      physiqueSection: nsfwEnabled ? s.physiqueSection : null,
    }));
    if (!nsfwEnabled) {
      void useBodySlideStore.getState().applyPreset('default-slim');
    }
  },
  hiddenStageGroups: [],
  toggleStageGroup: (group) =>
    set((s) => ({
      hiddenStageGroups: s.hiddenStageGroups.includes(group)
        ? s.hiddenStageGroups.filter((g) => g !== group)
        : [...s.hiddenStageGroups, group],
    })),

  sliders: presetSliderBank(PRESETS[0]),
  poses: buildPoseBank(),
  preset: PRESETS[0].id,
  utils: {
    camPreset: true,
    beautyAlbum: false,
    poseEdit: false,
    viewOutfit: false,
    cameraFocus: true,
    historyRevert: false,
  },
  assetSelection: {},
  assetCatalogues: {},
  equipment: {},
  equipSlot: 'top',
  setEquipSlot: (equipSlot) => set({ equipSlot }),
  setEquip: (patch) => set((s) => {
    const next = { ...s.equipment };
    for (const [slot, id] of Object.entries(patch) as Array<[EquipSlot, string | null]>) {
      if (id) next[slot] = id;
      else delete next[slot];
    }
    return { equipment: next };
  }),
  panelMode: 'texture',
  setPanelMode: (panelMode) => set({ panelMode }),
  setAssetCatalogue: (kind, entries) => set((s) => ({
    assetCatalogues: { ...s.assetCatalogues, [kind]: entries },
  })),
  setAssets: (patch) => set((s) => {
    const next = { ...s.assetSelection };
    for (const [kind, id] of Object.entries(patch) as Array<[AssetKind, string | null]>) {
      if (id) next[kind] = id;
      else delete next[kind];
    }
    /* Picking a different head swaps the mesh every stored slider was
       measured against; undo/redo across that boundary would apply one
       head's morphs to another. Everything else (hair, eyes, makeup) leaves
       the face geometry alone and must not clear the history. */
    return { assetSelection: next, ...(next.headMesh !== s.assetSelection.headMesh ? faceRebase() : {}) };
  }),
  activeCategory: 'skin',
  overlayLayers: [],
  activeOverlay: null,
  activeSlider: null,
  presetNonce: 0,

  setActiveRegion: (id) => set({ activeRegion: id }),
  setFeaturesSection: (featuresSection) => set((s) => {
    if (!featuresSection) return { featuresSection: null };
    const entry = FACE_SECTIONS.find((sec) => sec.id === featuresSection);
    const hasTriMorphs = getFaceSlidersForSection(featuresSection).length > 0;
    return {
      featuresSection,
      activeRegion: entry?.region ?? s.activeRegion,
      featuresMode: hasTriMorphs ? s.featuresMode : 'handle',
    };
  }),
  setFeaturesMode: (featuresMode) => set({ featuresMode }),
  setPhysiqueSection: (physiqueSection) => set({ physiqueSection }),
  setMakeupSection: (makeupSection) => set({ makeupSection }),
  setFaceMorph: (name, value) =>
    set((s) => {
      if (!Number.isFinite(value)) return {};
      const clamped = Math.max(-100, Math.min(100, Math.round(value)));
      const next = { ...s.faceMorphs };
      if (clamped === 0) {
        delete next[name];
      } else {
        next[name] = clamped;
      }
      useFaceMorphStore.getState().setFaceSlidersExact(next);
      return faceHistory(s, { faceMorphs: next });
    }),
  randomizeFaceSculpt: () => {
    get().endFaceEdit();
    set((s) => {
      if (s.faceCompareStart) return {};
      const activeMorphs = s.featuresSection
        ? getFaceSlidersForSection(s.featuresSection)
        : [];
      const targets = activeMorphs.length > 0
        ? activeMorphs
        : FACE_SECTIONS.flatMap((sec) => getFaceSlidersForSection(sec.id));
      const nextMorphs = { ...s.faceMorphs };
      for (const m of targets) {
        if (m.name === 'VampireMorph') continue;
        const spread = Math.round((Math.random() * 2 - 1) * 32);
        if (spread === 0) delete nextMorphs[m.name];
        else nextMorphs[m.name] = Math.max(m.min, Math.min(m.max, spread));
      }
      // If active section has no .tri targets (forehead / ears), apply subtle bone variation
      if (activeMorphs.length === 0 && s.featuresSection) {
        const reg = s.activeRegion;
        const cur = s.sliders[reg];
        const nextSliders = {
          ...s.sliders,
          [reg]: {
            ...cur,
            width: Math.round((Math.random() * 2 - 1) * 6),
            length: Math.round((Math.random() * 2 - 1) * 5),
            depth: Math.round((Math.random() * 2 - 1) * 5),
            height: Number(((Math.random() * 2 - 1) * 0.4).toFixed(2)),
            angle: Number(((Math.random() * 2 - 1) * 0.35).toFixed(2)),
            protrusion: Number(((Math.random() * 2 - 1) * 0.35).toFixed(2)),
          },
        };
        return faceHistory(s, { sliders: nextSliders });
      }
      useFaceMorphStore.getState().setFaceSlidersExact(nextMorphs);
      return faceHistory(s, { faceMorphs: nextMorphs });
    });
  },
  setPrimaryTab: (primaryTab) =>
    set((s) => ({
      primaryTab,
      ...(s.cameraLockMode === 'locked' ? { cameraFraming: 'auto' as const } : {}),
      ...(primaryTab !== 'FACE SHAPE' && s.showMesh ? { showMesh: false } : {}),
    })),
  setSubTab: (subTab) => set({ subTab }),
  setTransformMode: (transformMode) => set({ transformMode }),
  setBisymmetry: (bisymmetry) =>
    set((s) => ({ bisymmetry, asymmetry: bisymmetry ? false : s.asymmetry })),
  setAsymmetry: (asymmetry) =>
    set((s) => ({ asymmetry, bisymmetry: asymmetry ? false : s.bisymmetry })),
  setShowMesh: (showMesh) => set({ showMesh }),
  setEnbPreset: (enbPreset) => set({ enbPreset }),
  setEnbEnabled: (enbEnabled) => set({ enbEnabled }),
  toggleFx: (key) => set((s) => ({ fx: { ...s.fx, [key]: !s.fx[key] } })),
  setGrade: (patch) => set((s) => ({ grade: { ...s.grade, ...patch } })),
  setOverlay: (index, patch) =>
    set((s) => {
      const overlays = s.grade.overlays.map((o, i) =>
        i === index ? { ...o, ...patch } : o,
      ) as GradeSettings['overlays'];
      return { grade: { ...s.grade, overlays } };
    }),
  setEnvMode: (envMode) => set({ envMode }),
  setEnvRotation: (value) => { if (Number.isFinite(value)) set({ envRotation: wrapDegrees(value) }); },
  setBackgroundMode: (backgroundMode) => set({ backgroundMode }),
  setCustomBackgroundUrl: (customBackgroundUrl) => set({ customBackgroundUrl }),
  setLighting: (patch) => set((s) => ({ lighting: coerceLighting(patch, s.lighting) })),
  setEnvIntensity: (value) => set((s) => ({ envIntensity: bounded(value, s.envIntensity, 0, 2) })),
  setCameraRotateSpeed: (value) => set((s) => ({ cameraRotateSpeed: bounded(value, s.cameraRotateSpeed, CAMERA_ROTATE_SPEED_MIN, CAMERA_ROTATE_SPEED_MAX) })),
  setSkinGloss: (skinGloss) => set({ skinGloss }),
  setSkinSss: (v) => set({ skinSss: Math.min(1, Math.max(0, v)) }),
  /* Detail and sheen ignore a non-finite value rather than clamping it to 0,
     so a NaN from a slider cannot silently zero a setting. */
  setSkinDetail: (v) => { if (Number.isFinite(v)) set({ skinDetail: Math.min(1, Math.max(0, v)) }); },
  setSkinSheen: (v) => { if (Number.isFinite(v)) set({ skinSheen: Math.min(1, Math.max(0, v)) }); },
  setSkinWetness: (v) => { if (Number.isFinite(v)) set({ skinWetness: Math.min(1, Math.max(0, v)) }); },
  setLipWetness: (v) => { if (Number.isFinite(v)) set({ lipWetness: Math.min(1, Math.max(0, v)) }); },
  setSkinNormalStrength: (v) => { if (Number.isFinite(v)) set({ skinNormalStrength: Math.min(3, Math.max(0, v)) }); },
  setSkinColor: (skinColor) => set({ skinColor }),
  setToneMapping: (toneMapping) => {
    if ((TONE_MAPPING_IDS as readonly string[]).includes(toneMapping)) set({ toneMapping });
  },
  setWorkspace: (workspace) => set({
    workspace,
    graphicsOpen: workspace === 'graphics',
    cameraOpen: workspace === 'camera',
    previewMode: false,
  }),
  /* The old gutter buttons drove two mutually exclusive booleans. They still
     do, but each now names the integrated workspace so opening one never
     evicts the other panel's local state — only its visibility changes. */
  setGraphicsOpen: (open) => set(open
    ? { graphicsOpen: true, cameraOpen: false, workspace: 'graphics', previewMode: false }
    : { graphicsOpen: false, workspace: 'edit' }),
  setCameraOpen: (open) => set(open
    ? { cameraOpen: true, graphicsOpen: false, workspace: 'camera', previewMode: false }
    : { cameraOpen: false, workspace: 'edit' }),
  setPreviewMode: (preview) => set({ previewMode: preview }),
  setCameraFov: (cameraFov) => set({ cameraFov: Math.min(CAMERA_FOV_MAX, Math.max(CAMERA_FOV_MIN, cameraFov)) }),
  setCameraFocusMode: (cameraFocusMode) => set({ cameraFocusMode }),
  setCameraFocusDistance: (cameraFocusDistance) =>
    set({ cameraFocusDistance: Math.min(6, Math.max(0.25, cameraFocusDistance)) }),
  setCameraBokehScale: (cameraBokehScale) =>
    set({ cameraBokehScale: Math.min(4, Math.max(0, cameraBokehScale)) }),
  setCameraFraming: (cameraFraming) => set({ cameraFraming }),
  setCameraLockMode: (cameraLockMode) =>
    set({
      cameraLockMode,
      ...(cameraLockMode === 'locked' ? { cameraFraming: 'auto' as const } : {}),
    }),
  toggleCameraLockMode: () =>
    set((s) => {
      const next = s.cameraLockMode === 'locked' ? 'free' : 'locked';
      return {
        cameraLockMode: next,
        ...(next === 'locked' ? { cameraFraming: 'auto' as const } : {}),
      };
    }),
  triggerCameraPose: (pose) =>
    set((s) => ({
      cameraPoseRequest: {
        ...pose,
        nonce: (s.cameraPoseRequest?.nonce ?? 0) + 1,
      },
    })),
  resetCameraView: () =>
    set((s) => ({
      cameraFov: CAMERA_FOV_DEFAULT,
  cameraFocusMode: 'auto',
  cameraFocusDistance: 0.72,
  cameraBokehScale: 0.55,
      cameraFraming: 'auto',
      cameraPoseRequest: {
        yaw: 0,
        pitch: 0,
        reset: true,
        nonce: (s.cameraPoseRequest?.nonce ?? 0) + 1,
      },
    })),

  toast: null,
  showToast: (msg: string) => {
    set({ toast: msg });
    if (typeof window !== 'undefined') {
      const w = window as unknown as { __toastTimer?: ReturnType<typeof setTimeout> };
      if (w.__toastTimer) clearTimeout(w.__toastTimer);
      w.__toastTimer = setTimeout(() => {
        set({ toast: null });
      }, 2600);
    }
  },

  setSlider: (id, value) =>
    set((s) => {
      if (!Number.isFinite(value)) return {};
      const region = s.activeRegion;
      return faceHistory(s, {
        sliders: {
          ...s.sliders,
          [region]: { ...s.sliders[region], [id]: value },
        },
      });
    }),

  setActiveSlider: (activeSlider) => set({ activeSlider }),

  setPose: (patch) =>
    set((s) => faceHistory(s, {
      poses: {
        ...s.poses,
        [s.activeRegion]: { ...s.poses[s.activeRegion], ...patch },
      },
    })),

  applyPreset: (id) =>
    set((s) => {
      /* A tile has to move the face. This used to reset every bank to the same
         defaults and only change the `preset` id, so all four rendered one
         identical head — every tile measured 0.0 % of face pixels changed. */
      const def = PRESETS.find((p) => p.id === id);
      const assetSelection = { ...s.assetSelection };
      if (def?.assets) {
        Object.assign(assetSelection, def.assets);
      } else if (def?.headMeshId) {
        assetSelection.headMesh = def.headMeshId;
      } else {
        delete assetSelection.headMesh;
      }
      useFaceMorphStore.getState().setFaceSlidersExact({});
      return {
        preset: def ? def.id : PRESETS[0].id,
        presetNonce: s.presetNonce + 1,
        sliders: def ? presetSliderBank(def) : buildSliderBank(),
        faceMorphs: {},
        ubeMorphs: {},
        anatomyMode: 'legacy',
        anatomy: coerceAnatomy(), anatomyAsymmetry: coerceAsymmetry(), anatomyColors: coerceAnatomyColors(),
        anatomyPast: [], anatomyFuture: [], anatomyEditStart: null,
        ...faceRebase(),
        poses: buildPoseBank(),
        assetSelection,
        equipment: def?.equipment ? ({ ...def.equipment } as Record<EquipSlot, string>) : s.equipment,
        hair: def?.hair ? coerceHair({ ...s.hair, ...def.hair }) : s.hair,
        lashesColor: def?.lashesColor ?? s.lashesColor,
        lashesOpacity: def?.lashesOpacity ?? s.lashesOpacity,
        browColor: def?.browColor ?? s.browColor,
        browOpacity: def?.browOpacity ?? s.browOpacity,
        browGloss: def?.browGloss ?? s.browGloss,
        browGlossy: def?.browGlossy ?? s.browGlossy,
        overlayLayers: def?.overlays ? ([...def.overlays] as OverlayLayer[]) : s.overlayLayers,
        activeOverlay: def?.overlays ? null : s.activeOverlay,
        weight: 0,
      };
    }),

  resetToBaseHead: (name) =>
    set((s) => {
      useFaceMorphStore.getState().setFaceSlidersExact({});
      useBodySlideStore.getState().applyPreset('default-slim');
      const nextAssets = { ...s.assetSelection };
      delete nextAssets.headMesh;
      delete nextAssets.preset;
      return {
        name: name ? name.toUpperCase() : 'NEW PRESET',
        preset: PRESETS[0].id,
        presetNonce: s.presetNonce + 1,
        sliders: buildSliderBank(),
        faceMorphs: {},
        ubeMorphs: {},
        anatomyMode: 'legacy',
        anatomy: coerceAnatomy(),
        anatomyAsymmetry: coerceAsymmetry(),
        anatomyColors: coerceAnatomyColors(),
        anatomyPast: [],
        anatomyFuture: [],
        anatomyEditStart: null,
        ...faceRebase(),
        poses: buildPoseBank(),
        bodyPoseId: 'rest',
        animationId: 'rest',
        assetSelection: nextAssets,
        equipment: {},
        hair: coerceHair({ style: 'none' }),
        overlayLayers: [],
        activeOverlay: null,
        weight: 0,
      };
    }),

  toggleUtil: (key) =>
    set((s) => ({ utils: { ...s.utils, [key]: !s.utils[key] } })),

  setAsset: (kind, id) => get().setAssets({ [kind]: id }),

  setActiveCategory: (activeCategory) => set({ activeCategory }),

  /* Layering is additive and idempotent: clicking a selected makeup swatch in
     a multi-select category removes it, and switching categories never drops
     what is already painted. Cap is a taste limit, not a technical one — each
     layer is one more full-atlas composite in the bake. */
  toggleOverlay: (layer) =>
    set((s) => {
      const same = (l: OverlayLayer) => l.kind === layer.kind && l.id === layer.id;
      if (s.overlayLayers.some(same)) {
        return { overlayLayers: s.overlayLayers.filter((l) => !same(l)) };
      }
      return { overlayLayers: [...s.overlayLayers, layer].slice(-8) };
    }),

  setOverlayOpacity: (kind, id, opacity) =>
    set((s) => ({
      overlayLayers: s.overlayLayers.map((l) =>
        l.kind === kind && l.id === id
          ? { ...l, opacity: Math.min(1, Math.max(0.02, opacity)) }
          : l,
      ),
    })),

  setOverlayColor: (kind, id, color) =>
    set((s) => ({
      overlayLayers: s.overlayLayers.map((l) =>
        l.kind === kind && l.id === id ? { ...l, color } : l,
      ),
    })),

  /* A blend the compositor does not implement is not written at all, which
     leaves `normal` (the absent-key default) in force rather than persisting a
     string that every later validation would reject. */
  setOverlayBlend: (kind, id, blend) => {
    const valid = coerceBlend(blend);
    if (!valid) return;
    set((s) => ({
      overlayLayers: s.overlayLayers.map((l) =>
        l.kind === kind && l.id === id ? { ...l, blend: valid } : l,
      ),
    }));
  },

  /* Coverage is clamped to 0–1; a non-finite value is ignored rather than
     coerced to 0, so a NaN from a slider cannot silently erase every layer. */
  setOverlayCoverage: (kind, id, coverage) => {
    const valid = coerceCoverage(coverage);
    if (valid === undefined) return;
    set((s) => ({
      overlayLayers: s.overlayLayers.map((l) =>
        l.kind === kind && l.id === id ? { ...l, coverage: valid } : l,
      ),
    }));
  },

  setActiveOverlay: (activeOverlay) => set({ activeOverlay }),

  clearOverlays: (kind) =>
    set((s) => ({
      overlayLayers: kind ? s.overlayLayers.filter((l) => l.kind !== kind) : [],
    })),

  setOverlayLayers: (overlayLayers) => set({ overlayLayers }),

  setName: (name) => set({ name }),

  /* The old region reset, now history-aware: one entry, and no write at all
     when the region is already at its defaults. */
  resetRegion: () => get().resetFaceRegion(),

  loadPreset: (payload, sculptHeadId) => {
    if (payload.bodySlide) {
      useBodySlideStore.getState().setSliders(payload.bodySlide);
    } else if (payload.anatomy) {
      useBodySlideStore.getState().applyLegacySilhouette(payload.anatomy);
    }
    return set((s) => {
      const sliders = { ...s.sliders };
      const poses = { ...s.poses };
      for (const region of REGIONS) {
        const entry = payload.regions[region.id];
        if (!entry) continue;
        sliders[region.id] = { ...entry.sliders };
        poses[region.id] = entry.pose;
      }
      /* A `.jslot` carries no asset selection — its face is the baked sculpt,
         not the sliders. When the caller resolved the sculpted head for this
         very file, selecting it is what actually changes the head; without it
         the import only nudged the sliders by a millimetre and looked like a
         no-op. An explicit selection in the file still wins. */
      const assetSelection = payload.assets
        ? (payload.source === 'racemenu'
            ? { ...s.assetSelection, ...payload.assets, ...(sculptHeadId ? { headMesh: sculptHeadId } : {}) }
            : { ...payload.assets, ...(sculptHeadId ? { headMesh: sculptHeadId } : {}) })
        : sculptHeadId
          ? { ...s.assetSelection, headMesh: sculptHeadId }
          : s.assetSelection;
      const loadedFaceMorphs = coerceFaceMorphs(payload.faceMorphs);
      useFaceMorphStore.getState().setFaceSlidersExact(loadedFaceMorphs);
      clearSculptBrushDeltas();
      const loadedUbeMorphs = payload.ubeMorphs ? coerceUbeMorphs(payload.ubeMorphs) : {};
      const loadedExprs = payload.facialExpressions ? coerceFacialExpressionsMap(payload.facialExpressions) : {};
      return {
        sliders,
        faceMorphs: loadedFaceMorphs,
        ubeMorphs: loadedUbeMorphs,
        facialExpressions: loadedExprs,
        sculptBrushVersion: s.sculptBrushVersion + 1,
        bodyOverlays: payload.bodyOverlays ? coerceBodyPaintMap(payload.bodyOverlays) : s.bodyOverlays,
        anatomyMode: payload.anatomyMode === 'advanced' ? 'advanced' : 'legacy',
        anatomy: coerceAnatomy(payload.anatomy),
        anatomyAsymmetry: coerceAsymmetry(payload.anatomyAsymmetry),
        anatomyColors: coerceAnatomyColors(payload.anatomyColors),
        anatomyPast: [], anatomyFuture: [], anatomyEditStart: null,
        ...faceRebase(),
        poses,
        // A RaceMenu file carries no view state, so those fields keep their
        // current values rather than being reset to defaults.
        activeRegion: payload.activeRegion ?? s.activeRegion,
        transformMode: payload.transformMode ?? s.transformMode,
        bisymmetry: payload.bisymmetry ?? s.bisymmetry,
        asymmetry: payload.bisymmetry === true ? false : s.asymmetry,
        preset: resolvePresetId(payload.preset ?? s.preset),
        name: payload.name ?? s.name,
        assetSelection,
        /* A preset that names no gear keeps what is worn, exactly like the
           view fields above — a `.jslot` has no notion of the paper-doll. */
        equipment: payload.equipment ?? s.equipment,
        /* Legacy `.jslot` / preset weight is tolerated on read; runtime body stays on `_0` (weight 0). */
        weight: 0,
        linkFaceToWeight: (payload as { linkFaceToWeight?: boolean }).linkFaceToWeight ?? s.linkFaceToWeight,
        lashesColor: payload.lashesColor ?? s.lashesColor,
        lashesOpacity: payload.lashesOpacity ?? s.lashesOpacity,
        browColor: (payload as { browColor?: string }).browColor ?? s.browColor,
        browGloss: payload.browGloss ?? s.browGloss,
        browGlossy: payload.browGlossy ?? s.browGlossy,
        hair: payload.hair ? coerceHair({ ...s.hair, ...payload.hair }) : s.hair,
        eye: payload.eye ? coerceEye({ ...s.eye, ...payload.eye }) : s.eye,
        overlayLayers: payload.overlays ?? s.overlayLayers,
        /* A replacement stack invalidates the panel's `kind:id` selection; a
           file that carries no overlays keeps both. */
        activeOverlay: payload.overlays ? null : s.activeOverlay,
        /* A file that carries a look block restores the rendering setup with the
           character; one that does not is a no-op, so `.jslot` imports keep the
           staging the user is working in. */
        ...coerceLook(payload.look, s as PersistedSession),
        presetNonce: s.presetNonce + 1,
      };
    });
  },

  snapshotPreset: () => {
    /* While a hold-compare is up the live fields hold the baseline; a save or
       export started from that state must still write the edited face. */
    const s = liveFaceState(get());
    return buildPresetFile({
      name: s.name,
      preset: s.preset,
      activeRegion: s.activeRegion,
      transformMode: s.transformMode,
      bisymmetry: s.bisymmetry,
      regions: Object.fromEntries(
        REGIONS.map((r) => [
          r.id,
          { sliders: { ...s.sliders[r.id] }, pose: { ...s.poses[r.id] } },
        ]),
      ) as Record<RegionId, { sliders: SliderValues; pose: GizmoPose }>,
      assets: s.assetSelection,
      equipment: s.equipment,
      weight: s.weight,
      hair: { ...s.hair },
      eye: { ...s.eye },
      browColor: s.browColor,
      browOpacity: s.browOpacity,
      browGloss: s.browGloss,
      browGlossy: s.browGlossy,
      lashesColor: s.lashesColor,
      lashesOpacity: s.lashesOpacity,
      overlays: s.overlayLayers,
      /* The look travels with the character so an export round-trips the render
         setup too, not just the mesh and sliders. */
      look: pickLook(s as PersistedSession),
      bodySlide: useBodySlideStore.getState().sliders,
      faceMorphs: { ...s.faceMorphs },
      ubeMorphs: { ...s.ubeMorphs },
      facialExpressions: { ...s.facialExpressions },
      bodyOverlays: coerceBodyPaintMap(s.bodyOverlays),
      anatomyMode: s.anatomyMode,
      ...anatomySnapshot(s),
    });
  },
}), {
  name: SESSION_KEY,
  version: SESSION_VERSION,
  storage: persistStorage,
  skipHydration: true,
  /* The stored fields are exactly the character; transient view state never
     leaves the tab. `pickSession` copies rather than returning references, so
     a later mutation of the live bank cannot silently rewrite the last save. */
  /* Read the edited face rather than the baseline a hold-compare temporarily
     put in the live fields: a reload mid-hold must restore what the user
     built, not the face they were comparing against. `pickSession` copies, so
     none of the transient history fields can leak into the payload. */
  partialize: (s) => pickSession(liveFaceState(s) as PersistedSession),
  /* Runs only when storage actually returned a session. Returning `null` from
     the coercer (a payload that is not even an object) leaves the defaults in
     place, which is the honest response to garbage. */
  merge: (persisted, current) => {
    const restored = coerceSession(persisted, pickSession(current as PersistedSession));
    if (!restored) return current;
    return {
      ...current,
      ...restored,
      restored: true,
    };
  },
}));

/** Rehydration is explicit (see `skipHydration` above); this is the one place
 *  that asks for it, marks the answer as in, and only then lets writes resume.
 *  The order matters: `markHydrated` must not persist, or a first visit would
 *  store slider defaults before the startup preset has been applied. */
export function restoreSession(): Promise<void> {
  return Promise.resolve(useCharacter.persist.rehydrate()).then(() => {
    const s = useCharacter.getState();
    useFaceMorphStore.getState().setFaceSlidersExact(s.faceMorphs ?? {});
    s.markHydrated(s.restored);
    enableSessionWrites();
  });
}

/** Selector helpers — keep component subscriptions narrow. */
export const selectRegion = (s: CharacterState): RegionDef =>
  REGIONS_BY_ID[s.activeRegion];

export const selectSliderValues = (s: CharacterState): SliderValues =>
  s.sliders[s.activeRegion];

export const sliderDef = (id: SliderId) => SLIDERS_BY_ID[id];
