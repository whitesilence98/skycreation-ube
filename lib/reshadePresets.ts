export type ReShadePresetId = 'pure' | 'pure-clean' | 'nolvus' | 'off' | 'custom';

export interface ReShadeSettings {
  dpx: {
    enabled: boolean;
    strength: number;
    contrast: number;
    colorfulness: number;
  };
  colorMatrix: {
    enabled: boolean;
    strength: number;
  };
  smh: {
    enabled: boolean;
    shadowColor: string;
    shadowStrength: number;
    midtoneColor: string;
    midtoneStrength: number;
    highlightColor: string;
    highlightStrength: number;
  };
  levels: {
    enabled: boolean;
    blackPoint: number;
    whitePoint: number;
    gamma: number;
  };
  vibrance: {
    enabled: boolean;
    amount: number;
  };
  sharpen: {
    enabled: boolean;
    strength: number;
    clamp: number;
  };
  vignette: {
    enabled: boolean;
    darkness: number;
    offset: number;
  };
  grain: {
    enabled: boolean;
    opacity: number;
  };
}

export const DEFAULT_RESHADE_OFF: ReShadeSettings = {
  dpx: { enabled: false, strength: 0.5, contrast: 0, colorfulness: 0 },
  colorMatrix: { enabled: false, strength: 0.5 },
  smh: {
    enabled: false,
    shadowColor: '#2a5a9e',
    shadowStrength: 0,
    midtoneColor: '#e8a35a',
    midtoneStrength: 0,
    highlightColor: '#fff4e0',
    highlightStrength: 0,
  },
  levels: { enabled: false, blackPoint: 0, whitePoint: 1, gamma: 1 },
  vibrance: { enabled: false, amount: 0 },
  sharpen: { enabled: false, strength: 0.35, clamp: 0.12 },
  vignette: { enabled: false, darkness: 0.35, offset: 0.34 },
  grain: { enabled: false, opacity: 0.03 },
};

export const RESHADE_PRESETS: Record<Exclude<ReShadePresetId, 'custom'>, { label: string; settings: ReShadeSettings }> = {
  pure: {
    label: 'Pure 1.0.2',
    settings: {
      dpx: { enabled: true, strength: 0.85, contrast: 0.08, colorfulness: 0.18 },
      colorMatrix: { enabled: true, strength: 0.75 },
      smh: {
        enabled: true,
        shadowColor: '#1f5ea8',
        shadowStrength: 0.18,
        midtoneColor: '#f0a654',
        midtoneStrength: 0.16,
        highlightColor: '#fff6e8',
        highlightStrength: 0.06,
      },
      levels: { enabled: false, blackPoint: 0.01, whitePoint: 0.99, gamma: 1.0 },
      vibrance: { enabled: false, amount: 0.1 },
      sharpen: { enabled: true, strength: 0.35, clamp: 0.12 },
      vignette: { enabled: true, darkness: 0.42, offset: 0.34 },
      grain: { enabled: true, opacity: 0.035 },
    },
  },
  'pure-clean': {
    label: 'Pure (No Filter)',
    settings: {
      dpx: { enabled: true, strength: 0.75, contrast: 0.06, colorfulness: 0.14 },
      colorMatrix: { enabled: true, strength: 0.65 },
      smh: {
        enabled: true,
        shadowColor: '#1f5ea8',
        shadowStrength: 0.12,
        midtoneColor: '#f0a654',
        midtoneStrength: 0.12,
        highlightColor: '#fff6e8',
        highlightStrength: 0.04,
      },
      levels: { enabled: false, blackPoint: 0, whitePoint: 1, gamma: 1.0 },
      vibrance: { enabled: false, amount: 0.08 },
      sharpen: { enabled: true, strength: 0.25, clamp: 0.1 },
      vignette: { enabled: false, darkness: 0.35, offset: 0.34 },
      grain: { enabled: false, opacity: 0.02 },
    },
  },
  nolvus: {
    label: 'Nolvus Default',
    settings: {
      dpx: { enabled: false, strength: 0.5, contrast: 0.05, colorfulness: 0.1 },
      colorMatrix: { enabled: false, strength: 0.5 },
      smh: {
        enabled: true,
        shadowColor: '#1b3d6e',
        shadowStrength: 0.15,
        midtoneColor: '#e6b078',
        midtoneStrength: 0.12,
        highlightColor: '#fff0d6',
        highlightStrength: 0.1,
      },
      levels: { enabled: true, blackPoint: 0.02, whitePoint: 0.98, gamma: 0.98 },
      vibrance: { enabled: true, amount: 0.18 },
      sharpen: { enabled: true, strength: 0.45, clamp: 0.14 },
      vignette: { enabled: true, darkness: 0.32, offset: 0.38 },
      grain: { enabled: false, opacity: 0.025 },
    },
  },
  off: {
    label: 'Neutral',
    settings: DEFAULT_RESHADE_OFF,
  },
};

export function cloneReShadeSettings(s: ReShadeSettings): ReShadeSettings {
  return {
    dpx: { ...s.dpx },
    colorMatrix: { ...s.colorMatrix },
    smh: { ...s.smh },
    levels: { ...s.levels },
    vibrance: { ...s.vibrance },
    sharpen: { ...s.sharpen },
    vignette: { ...s.vignette },
    grain: { ...s.grain },
  };
}
