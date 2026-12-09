import { editorCategory, type EditorCategory } from '@/lib/faceControls';
import type { StudioPage, StudioStep } from '@/lib/store';

export interface CreatorRoute {
  studioStep: 'customize';
  category: EditorCategory;
  primaryTab: string;
  studioPage: StudioPage;
  appearanceRootOpen: boolean;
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

export const SLUG_TO_CATEGORY: Record<string, EditorCategory> = {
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

export const SLUG_TO_STUDIO_PAGE: Record<string, StudioPage> = {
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
  features: 'features',
};

export const STUDIO_PAGE_TO_SLUG: Record<StudioPage, string | null> = {
  default: null,
  expressions: 'expressions',
  ube_morphs: 'morphs',
  sculpt: 'sculpt',
  head_base: 'head-base',
  body_paint: 'body-paint',
  smart: 'smart',
  features: 'features',
};

/**
 * Resolve `/creator/[category]/[[...page]]` route params into studio store state.
 */
export function resolveCreatorRoute(categorySlug?: string, pageSlug?: string): CreatorRoute {
  const catKey = (categorySlug ?? '').toLowerCase();
  const pageKey = (pageSlug ?? '').toLowerCase();

  // Direct studio-page slug at `/creator/<page>` (e.g. `/creator/sculpt`)
  const directPage = SLUG_TO_STUDIO_PAGE[catKey];
  if (directPage) {
    return {
      studioStep: 'customize',
      category: 'face',
      primaryTab: CATEGORY_TO_PRIMARY_TAB.face,
      studioPage: directPage,
      appearanceRootOpen: false,
    };
  }

  const category = SLUG_TO_CATEGORY[catKey] ?? 'face';
  const mappedPage = pageKey ? SLUG_TO_STUDIO_PAGE[pageKey] : undefined;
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
 * Build the canonical Next.js route path for a studio step.
 */
export function routeForStep(step: StudioStep, category?: EditorCategory): string {
  if (step === 'preset') return '/preset';
  if (step === 'body') return '/body';
  if (step === 'export') return '/export';
  const cat = category ?? 'face';
  return `/creator/${CATEGORY_TO_SLUG[cat]}`;
}

/**
 * Build the canonical Next.js route path for a creator category and optional sub-page.
 */
export function routeForCategory(category: EditorCategory, page?: StudioPage): string {
  const slug = CATEGORY_TO_SLUG[category];
  const sub = page ? STUDIO_PAGE_TO_SLUG[page] : null;
  return sub ? `/creator/${slug}/${sub}` : `/creator/${slug}`;
}

/**
 * Build the canonical Next.js route path for a studio sub-page, preserving the current category.
 */
export function routeForStudioPage(page: StudioPage, primaryTab: string): string {
  const category = editorCategory(primaryTab);
  return routeForCategory(category, page);
}
