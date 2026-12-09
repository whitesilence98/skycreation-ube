'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { resolveCreatorRoute } from '@/lib/appRouter';
import { navigateCategory } from '@/lib/editorNav';
import { editorCategory } from '@/lib/faceControls';
import { useCharacter } from '@/lib/store';

export default function CreatorCategoryPage() {
  const hydrated = useCharacter((s) => s.hydrated);
  const params = useParams<{ category?: string; page?: string[] }>();
  const categorySlug = params?.category;
  const pageSlug = Array.isArray(params?.page) ? params.page[0] : params?.page;

  useEffect(() => {
    if (!hydrated) return;
    const route = resolveCreatorRoute(categorySlug, pageSlug);
    const char = useCharacter.getState();
    if (char.appMode !== 'studio') char.setAppMode('studio');
    if (char.studioStep !== 'customize') char.setStudioStep('customize');

    const currentCategory = editorCategory(char.primaryTab);
    if (currentCategory !== route.category) {
      navigateCategory(route.category);
    }
    if (useCharacter.getState().studioPage !== route.studioPage) {
      char.setStudioPage(route.studioPage);
    }
    if (useCharacter.getState().appearanceRootOpen !== route.appearanceRootOpen) {
      char.setAppearanceRootOpen(route.appearanceRootOpen);
    }
  }, [hydrated, categorySlug, pageSlug]);

  return null;
}
