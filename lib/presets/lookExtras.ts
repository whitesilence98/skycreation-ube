/* Look extras — the parts of "how it renders" that live outside the character
   session: the studio light rig / backdrop and the graphics options.

   The character session's own render fields (skin gloss & wetness, lighting,
   ENB, ReShade, PostFX, grade) already travel via `pickLook` / `coerceLook` in
   `lib/session.ts`. These two stores are separate persisted keys, so a preset
   file written before this module could not carry them and a fresh browser
   would open the character under someone else's lighting. Both blocks are
   optional: a file without them changes nothing, and every incoming value is
   validated field by field against the live item, so a hand-edited file can
   only nudge a value, never invent a light that does not exist on the rig. */

import { useStudioRigStore, type StudioItemState, type StudioRigPresetId } from '@/lib/studioRigStore';
import {
  useGraphicsSettings,
  GRAPHICS_PRESETS,
  type AnisotropyOption,
  type GraphicsPreset,
  type MaxFpsOption,
  type RenderScaleOption,
  type RoomPostFxOption,
  type ShadowQualityOption,
} from '@/lib/graphicsSettings';

const isObject = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

const RIG_PRESETS: readonly StudioRigPresetId[] = ['default', 'editorial', 'dramatic', 'cyber', 'highkey'];

/* ── studio rig: lights + backdrop ───────────────────────────────────────── */

/** Only the values a user can actually change, and only for items on the rig. */
export function pickStudioLook(): Record<string, unknown> {
  const studio = useStudioRigStore.getState();
  const items: Record<string, unknown> = {};
  for (const id of studio.itemOrder) {
    const item = studio.items[id];
    if (!item) continue;
    items[id] = {
      visible: item.visible,
      intensity: item.intensity,
      color: item.color,
      roughness: item.roughness,
      imageUrl: item.imageUrl ?? null,
    };
  }
  return { activeRigPreset: studio.activeRigPreset, items };
}

/** Applies a stored rig block to the items that are registered right now. A
 *  light the file knows about but this build does not is ignored rather than
 *  created, and an absent/blank block is a no-op. */
export function applyStudioLook(raw: unknown): void {
  if (!isObject(raw)) return;
  const studio = useStudioRigStore.getState();

  const incoming = isObject(raw.items) ? raw.items : null;
  if (incoming) {
    for (const [id, value] of Object.entries(incoming)) {
      if (!studio.items[id] || !isObject(value)) continue;
      const next: Partial<StudioItemState> = {};
      if (isBool(value.visible)) next.visible = value.visible;
      if (isNum(value.intensity)) next.intensity = Math.min(4, Math.max(0, value.intensity));
      if (isHex(value.color)) next.color = value.color;
      if (isNum(value.roughness)) next.roughness = Math.min(1, Math.max(0, value.roughness));
      if (value.imageUrl === null) next.imageUrl = null;
      else if (typeof value.imageUrl === 'string' && value.imageUrl.length > 0) next.imageUrl = value.imageUrl;
      if (Object.keys(next).length) studio.updateItem(id, next);
    }
  }

  const rig = raw.activeRigPreset;
  if (typeof rig === 'string' && (RIG_PRESETS as readonly string[]).includes(rig)) {
    useStudioRigStore.setState({ activeRigPreset: rig as StudioRigPresetId });
  }
}

/* ── graphics options ────────────────────────────────────────────────────── */

const RENDER_SCALES: readonly RenderScaleOption[] = [0.85, 1.0, 1.25, 1.5];
const SHADOW_QUALITIES: readonly ShadowQualityOption[] = ['off', 'low', 'medium', 'high'];
const ANISOTROPY: readonly AnisotropyOption[] = [1, 4, 8];
const ROOM_POSTFX: readonly RoomPostFxOption[] = ['off', 'station', 'always'];
const MAX_FPS: readonly MaxFpsOption[] = [30, 60, 0];
const GRAPHICS_PRESET_IDS: readonly GraphicsPreset[] = ['low', 'medium', 'high', 'custom'];

export function pickGraphicsLook(): Record<string, unknown> {
  const g = useGraphicsSettings.getState();
  return {
    preset: g.preset,
    renderScale: g.renderScale,
    shadowQuality: g.shadowQuality,
    anisotropy: g.anisotropy,
    roomPostFx: g.roomPostFx,
    maxFps: g.maxFps,
    glassBlur: g.glassBlur,
    bakedLighting: g.bakedLighting,
  };
}

export function applyGraphicsLook(raw: unknown): void {
  if (!isObject(raw)) return;
  const patch: Record<string, unknown> = {};
  const oneOf = <T,>(list: readonly T[], v: unknown): v is T =>
    typeof v === 'number' || typeof v === 'string' ? (list as readonly unknown[]).includes(v) : false;

  if (oneOf(RENDER_SCALES, raw.renderScale)) patch.renderScale = raw.renderScale;
  if (oneOf(SHADOW_QUALITIES, raw.shadowQuality)) patch.shadowQuality = raw.shadowQuality;
  if (oneOf(ANISOTROPY, raw.anisotropy)) patch.anisotropy = raw.anisotropy;
  if (oneOf(ROOM_POSTFX, raw.roomPostFx)) patch.roomPostFx = raw.roomPostFx;
  if (oneOf(MAX_FPS, raw.maxFps)) patch.maxFps = raw.maxFps;
  if (isBool(raw.glassBlur)) patch.glassBlur = raw.glassBlur;
  if (isBool(raw.bakedLighting)) patch.bakedLighting = raw.bakedLighting;
  if (typeof raw.preset === 'string' && (GRAPHICS_PRESET_IDS as readonly string[]).includes(raw.preset)) {
    patch.preset = raw.preset as GraphicsPreset;
  } else if (Object.keys(patch).length) {
    /* Any edited value means the file is no longer one of the canned presets. */
    patch.preset = 'custom';
  }
  if (!Object.keys(patch).length) return;
  /* `updateGraphics` marks the store custom; a file that names a preset keeps
     its own label, so write the merged values directly. */
  useGraphicsSettings.setState(patch as Partial<typeof g>);
}

/** Kept exported for callers that want the canned graphics table. */
export { GRAPHICS_PRESETS };
