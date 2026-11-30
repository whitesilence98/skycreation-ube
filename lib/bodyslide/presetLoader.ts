/**
 * lib/bodyslide/presetLoader.ts
 *
 * Loader and catalogue definitions for BodySlide XML Presets (*.xml).
 * Re-exports parser utilities from `presetParser.ts`.
 */

import {
  parseBodySlidePresetXml,
  loadPresetFromXmlUrl,
  type BodySlidePreset,
} from './presetParser';

export * from './presetParser';

export interface PresetMeta {
  id: string;
  name: string;
  set: string;
  filePath: string;
  description?: string;
  isDefault?: boolean;
}

export const DEFAULT_PRESET_ID = 'default-slim';

/** Pre-bundled Necoco Body presets in public/assets/bodyslide/presets/ */
export const BUILTIN_PRESETS: readonly PresetMeta[] = [
  {
    id: 'default-slim',
    name: 'Slim _0 Base',
    set: 'UBE SE 2.0 - Necoco Body',
    filePath: '',
    description: 'Authentic slim Skyrim _0 mesh baseline with zero morphs',
    isDefault: true,
  },
  {
    id: 'necoco-converting-outfits',
    name: 'UBE Necoco for Converting Outfits',
    set: 'UBE SE 2.0 - Necoco Body',
    filePath: '/assets/bodyslide/presets/UBE Necoco for Converting Outfits.xml',
    description: 'Master 211 morph slider preset for seamless Clothes Pack 6 outfit fitting',
  },
  {
    id: 'necoco-v1',
    name: 'UBE Necoco V1',
    set: 'UBE SE 2.0 - Necoco Body',
    filePath: '/assets/bodyslide/presets/UBE Necoco V1.xml',
    description: 'Original nude Necoco Body v1 base curves',
  },
  {
    id: 'necoco-v2',
    name: 'UBE Necoco V2',
    set: 'UBE SE 2.0 - Necoco Body',
    filePath: '/assets/bodyslide/presets/UBE Necoco V2.xml',
    description: 'Necoco Body v2 with the Bom39 boob addon',
  },
  /* ponytail: morphs only the bundled Necoco SliderSet, so this preset's shape
     is approximate (6.3 cm rms vs BodySlide at weight 1). Exact parity needs
     `UBE SE 2.0 Release Body.osp` + 11 MB `.osd`, which are not in public/.
     Add them and select the set by `activePreset.set` in HeadModel. */
  {
    id: 'ube-slim-curvy2',
    name: 'UBE Slim Curvy2',
    set: 'UBE SE 2.0 Release Body',
    filePath: '/assets/bodyslide/presets/UBE Slim Curvy2.xml',
    description: 'UBE Slim Curvy 2 preset (94 morphs)',
  },
] as const;

/**
 * Loads and parses a preset XML file from a given URL or path.
 */
export async function loadPresetFromUrl(url: string): Promise<BodySlidePreset | null> {
  return loadPresetFromXmlUrl(url);
}
