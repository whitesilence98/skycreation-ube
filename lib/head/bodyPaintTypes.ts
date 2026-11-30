/**
 * lib/head/bodyPaintTypes.ts
 *
 * Pure data structures & validators for RaceMenu BodyPaint / HandPaint / FootPaint.
 * Kept free of Three.js/DOM imports so headless `vm` check scripts and session
 * persistence can import it safely.
 */

export type BodyPaintSlot = 'body' | 'hands' | 'feet';

/** Mirrors `OverlayBlend` in `lib/store.ts`, kept local so this module stays
 *  free of the store (headless check scripts import it). */
export type BodyPaintBlend = 'normal' | 'multiply' | 'screen' | 'overlay';

export interface BodyPaintLayer {
  textureId: string | null;
  textureUrl: string | null;
  color: string;
  opacity: number;
  /** Absent means `normal`. */
  blend?: BodyPaintBlend;
}

export type BodyPaintMap = Record<BodyPaintSlot, BodyPaintLayer>;

export function createDefaultBodyPaintMap(): BodyPaintMap {
  return {
    body: { textureId: null, textureUrl: null, color: '#d4b483', opacity: 0.78 },
    hands: { textureId: null, textureUrl: null, color: '#d4b483', opacity: 0.78 },
    feet: { textureId: null, textureUrl: null, color: '#d4b483', opacity: 0.78 },
  };
}

export function coerceBodyPaintMap(raw: unknown): BodyPaintMap {
  const def = createDefaultBodyPaintMap();
  if (!raw || typeof raw !== 'object') return def;
  const o = raw as Record<string, unknown>;
  const out = { ...def };

  for (const slot of ['body', 'hands', 'feet'] as const) {
    const entry = o[slot];
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const textureId = typeof e.textureId === 'string' && e.textureId ? e.textureId : null;
    const textureUrl = typeof e.textureUrl === 'string' && e.textureUrl ? e.textureUrl : null;
    const color =
      typeof e.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(e.color)
        ? e.color
        : def[slot].color;
    const opacity =
      typeof e.opacity === 'number' && Number.isFinite(e.opacity)
        ? Math.min(1, Math.max(0, e.opacity))
        : def[slot].opacity;
    /* An unknown blend is dropped rather than defaulted, so a stale file keeps
       the absent-key `normal` every reader assumes. */
    const blend =
      e.blend === 'normal' || e.blend === 'multiply' || e.blend === 'screen' || e.blend === 'overlay'
        ? e.blend
        : undefined;
    out[slot] = blend
      ? { textureId, textureUrl, color, opacity, blend }
      : { textureId, textureUrl, color, opacity };
  }

  return out;
}

export function hasActiveBodyPaint(layer: BodyPaintLayer | undefined): boolean {
  return Boolean(layer && layer.textureUrl && layer.opacity > 0.01);
}
