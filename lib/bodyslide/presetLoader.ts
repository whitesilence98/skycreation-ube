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
  {
    id: 'ube-slim-curvy2',
    name: 'UBE Slim Curvy2',
    set: 'UBE SE 2.0 Release Body',
    filePath: '/assets/bodyslide/presets/UBE Slim Curvy2.xml',
    description: 'UBE Slim Curvy 2 preset (94 morphs)',
  },
  {
    id: 'almualim-mcds-mom',
    name: "McDs' Mom",
    set: 'UBE SE 2.0 Release Preview (Penis)',
    filePath: "/assets/bodyslide/presets/AlmuAlim_McDs' Mom.xml",
    description: 'AlmuAlim preset on UBE SE 2.0 Release Preview (Penis)',
  },
  {
    id: 'almualim-soft',
    name: 'AlmuAlim Soft',
    set: 'UBE 3.0 Release Preview',
    filePath: '/assets/bodyslide/presets/AlmuAlim_Soft.xml',
    description: 'AlmuAlim preset on UBE 3.0 Release Preview',
  },
  {
    id: 'lewd',
    name: 'Lewd',
    set: 'UBE 2.0 Yarin Chest',
    filePath: '/assets/bodyslide/presets/Lewd.xml',
    description: 'Lewd preset on UBE 2.0 Yarin Chest',
  },
  {
    id: 'liuskin-jessica-zaal',
    name: 'Jessica Zaal (Liuskin)',
    set: 'UBE 3.0 Release Preview',
    filePath: '/assets/bodyslide/presets/Liuskin_Jessica_Zaal.xml',
    description: 'Liuskin preset on UBE 3.0 Release Preview',
  },
  {
    id: 'miss-bo',
    name: 'Miss Bo',
    set: 'UBE SE 2.0 Release Preview',
    filePath: '/assets/bodyslide/presets/Miss Bo.xml',
    description: 'Miss Bo preset on UBE SE 2.0 Release Preview',
  },
  {
    id: 'necoco-milf',
    name: 'MILF',
    set: 'UBE SE 2.0 - Necoco Body',
    filePath: '/assets/bodyslide/presets/Necoco V1.xml',
    description: 'MILF preset on UBE SE 2.0 - Necoco Body',
  },
  {
    id: 'skinny',
    name: 'Skinny',
    set: 'UBE 3.0 Release Preview',
    filePath: '/assets/bodyslide/presets/Skinny.xml',
    description: 'Skinny preset on UBE 3.0 Release Preview',
  },
  {
    id: 'slim-curvy',
    name: 'Slim Curvy',
    set: 'UBE SE 2.0 - Necoco Body',
    filePath: '/assets/bodyslide/presets/Slim Curvy.xml',
    description: 'Slim Curvy preset on UBE SE 2.0 - Necoco Body',
  },
  {
    id: 'thejaderabbit-like',
    name: 'theJadeRabbit',
    set: 'UBE 3.0 Release Preview',
    filePath: '/assets/bodyslide/presets/theJadeRabbit_like.xml',
    description: 'theJadeRabbit-like preset on UBE 3.0 Release Preview',
  },
] as const;

/**
 * Loads and parses a preset XML file from a given URL or path.
 */
export async function loadPresetFromUrl(url: string): Promise<BodySlidePreset | null> {
  return loadPresetFromXmlUrl(url);
}
