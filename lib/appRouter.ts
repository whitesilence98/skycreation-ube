import { editorCategory, type EditorCategory } from '@/lib/faceControls';
import type { StudioPage, StudioStep } from '@/lib/store';

export interface AppRoute {
  studioStep: StudioStep;
  category: EditorCategory;
  primaryTab: string;
  studioPage: StudioPage;
  appearanceRootOpen: boolean;
}

export interface AppRouteSnapshot {
  studioStep?: StudioStep;
  primaryTab: string;
  studioPage: StudioPage;
  appearanceRootOpen?: boolean;
}

export const CATEGORY_TO_SLUG: Record<EditorCategory, string> = {
  preset: 'presets',
  face: 'features',
  styling: 'makeup',
  hair: 'hair',
  body: 'physique',
  outfit: 'outfit',
};

export const CATEGORY_TO_PRIMARY_TAB: Record<EditorCategory, string> = {
  preset: 'PRESET',
  face: 'FACE SHAPE',
  styling: 'FACE',
  hair: 'HAIR',
  body: 'BODY',
  outfit: 'EQUIPMENT',
};

const SLUG_TO_CATEGORY: Record<string, EditorCategory> = {
  presets: 'preset',
  preset: 'preset',
  features: 'face',
  face: 'face',
  makeup: 'styling',
  styling: 'styling',
  hair: 'hair',
  hairstyle: 'hair',
  physique: 'body',
  body: 'body',
  outfit: 'outfit',
  wardrobe: 'outfit',
  equipment: 'outfit',
};

const SLUG_TO_STUDIO_PAGE: Record<string, StudioPage> = {
  expressions: 'expressions',
  'ube-morphs': 'ube_morphs',
  ube_morphs: 'ube_morphs',
  morphs: 'ube_morphs',
  sculpt: 'sculpt',
  '3d-sculpt': 'sculpt',
  'head-base': 'head_base',
  head_base: 'head_base',
  'body-paint': 'body_paint',
  body_paint: 'body_paint',
  smart: 'smart',
};

const STUDIO_PAGE_TO_SLUG: Record<StudioPage, string | null> = {
  default: null,
  expressions: 'expressions',
  ube_morphs: 'morphs',
  sculpt: 'sculpt',
  head_base: 'head-base',
  body_paint: 'body-paint',
  smart: 'smart',
};

/**
 * Parse a URL hash string (e.g. `#/preset`, `#/customize`, `#/customize/hair`,
 * `#/customize/sculpt`, `#/export`) into a structured route.
 * Returns `null` for empty or unrecognized hashes.
 */
export function parseAppHash(rawHash: string): AppRoute | null {
  const cleaned = rawHash.replace(/^#\/?/, '').replace(/\/+$/, '').trim().toLowerCase();
  if (!cleaned) return null;

  const segments = cleaned.split('/').filter(Boolean);
  const [seg1, seg2, seg3] = segments;

  if (seg1 === 'preset' || seg1 === 'presets') {
    return {
      studioStep: 'preset',
      category: 'preset',
      primaryTab: CATEGORY_TO_PRIMARY_TAB.preset,
      studioPage: 'default',
      appearanceRootOpen: true,
    };
  }

  if (seg1 === 'export' || seg1 === 'pose' || seg1 === 'pose-export') {
    return {
      studioStep: 'export',
      category: 'face',
      primaryTab: CATEGORY_TO_PRIMARY_TAB.face,
      studioPage: 'default',
      appearanceRootOpen: true,
    };
  }

  if (seg1 === 'customize') {
    if (!seg2) {
      return {
        studioStep: 'customize',
        category: 'face',
        primaryTab: CATEGORY_TO_PRIMARY_TAB.face,
        studioPage: 'default',
        appearanceRootOpen: true,
      };
    }

    const directPage = SLUG_TO_STUDIO_PAGE[seg2];
    if (directPage) {
      return {
        studioStep: 'customize',
        category: 'face',
        primaryTab: CATEGORY_TO_PRIMARY_TAB.face,
        studioPage: directPage,
        appearanceRootOpen: false,
      };
    }

    const cat = SLUG_TO_CATEGORY[seg2];
    if (cat) {
      const subPage = seg3 ? SLUG_TO_STUDIO_PAGE[seg3] : undefined;
      return {
        studioStep: 'customize',
        category: cat,
        primaryTab: CATEGORY_TO_PRIMARY_TAB[cat],
        studioPage: subPage ?? 'default',
        appearanceRootOpen: false,
      };
    }

    return {
      studioStep: 'customize',
      category: 'face',
      primaryTab: CATEGORY_TO_PRIMARY_TAB.face,
      studioPage: 'default',
      appearanceRootOpen: true,
    };
  }

  // Legacy category-first hashes (e.g. `#hair`, `#makeup/smart`)
  const category = SLUG_TO_CATEGORY[seg1];
  if (!category) return null;

  const mappedPage = seg2 ? SLUG_TO_STUDIO_PAGE[seg2] : undefined;
  const studioPage: StudioPage =
    mappedPage === 'smart' && category !== 'hair' && category !== 'styling'
      ? 'default'
      : (mappedPage ?? 'default');

  return {
    studioStep: 'customize',
    category,
    primaryTab: CATEGORY_TO_PRIMARY_TAB[category],
    studioPage,
    appearanceRootOpen: false,
  };
}

/**
 * Convert the current studio store snapshot into its canonical `#/...` hash path.
 */
export function formatAppHash(snapshot: AppRouteSnapshot): string {
  const step = snapshot.studioStep ?? 'preset';
  if (step === 'preset') return '#/preset';
  if (step === 'export') return '#/export';

  const sub = STUDIO_PAGE_TO_SLUG[snapshot.studioPage];
  if (sub) return `#/customize/${sub}`;

  if (snapshot.appearanceRootOpen) return '#/customize';

  const category = editorCategory(snapshot.primaryTab);
  const slug = CATEGORY_TO_SLUG[category];
  return `#/customize/${slug}`;
}
