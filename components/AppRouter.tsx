'use client';

import { useEffect, useRef } from 'react';
import { formatAppHash, parseAppHash, type AppRoute, type AppRouteSnapshot } from '@/lib/appRouter';
import { navigateCategory } from '@/lib/editorNav';
import { editorCategory } from '@/lib/faceControls';
import { useCharacter } from '@/lib/store';

function currentSnapshot(): AppRouteSnapshot {
  const char = useCharacter.getState();
  return {
    primaryTab: char.primaryTab,
    studioPage: char.studioPage,
  };
}

function applyRouteToStores(route: AppRoute): void {
  const char = useCharacter.getState();
  if (char.appMode !== 'studio') {
    char.setAppMode('studio');
  }

  const currentCategory = editorCategory(char.primaryTab);
  if (currentCategory !== route.category) {
    navigateCategory(route.category);
  }

  if (useCharacter.getState().studioPage !== route.studioPage) {
    char.setStudioPage(route.studioPage);
  }
}

function writeBrowserHash(nextHash: string, mode: 'push' | 'replace'): void {
  if (typeof window === 'undefined') return;
  if (window.location.hash === nextHash) return;
  if (mode === 'push') {
    window.history.pushState(window.history.state, '', nextHash);
  } else {
    window.history.replaceState(window.history.state, '', nextHash);
  }
}

/**
 * Synchronizes Studio tabs and Smart Customization with `window.location.hash`
 * and browser Back/Forward history.
 */
export function AppRouter() {
  const hydrated = useCharacter((s) => s.hydrated);
  const applyingFromHistoryRef = useRef(false);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!hydrated) return;

    if (!initializedRef.current) {
      initializedRef.current = true;
      const parsed = parseAppHash(window.location.hash);
      if (parsed) {
        applyingFromHistoryRef.current = true;
        try {
          applyRouteToStores(parsed);
        } finally {
          applyingFromHistoryRef.current = false;
        }
      }
      writeBrowserHash(formatAppHash(currentSnapshot()), 'replace');
    }

    let lastCanonicalHash = formatAppHash(currentSnapshot());
    const syncStoreToUrl = () => {
      if (applyingFromHistoryRef.current) {
        lastCanonicalHash = formatAppHash(currentSnapshot());
        return;
      }
      const nextHash = formatAppHash(currentSnapshot());
      if (nextHash === lastCanonicalHash && window.location.hash === nextHash) return;
      lastCanonicalHash = nextHash;
      writeBrowserHash(nextHash, 'push');
    };

    const unsubChar = useCharacter.subscribe((state, prev) => {
      if (
        state.primaryTab === prev.primaryTab &&
        state.studioPage === prev.studioPage
      ) {
        return;
      }
      syncStoreToUrl();
    });

    const onUrlChange = () => {
      const parsed = parseAppHash(window.location.hash);
      if (!parsed) {
        writeBrowserHash(formatAppHash(currentSnapshot()), 'replace');
        return;
      }

      const currentHash = formatAppHash(currentSnapshot());
      const targetSnapshotHash = formatAppHash({
        primaryTab: parsed.primaryTab,
        studioPage: parsed.studioPage,
      });

      if (currentHash !== targetSnapshotHash) {
        applyingFromHistoryRef.current = true;
        try {
          applyRouteToStores(parsed);
        } finally {
          applyingFromHistoryRef.current = false;
        }
      }

      const canonical = formatAppHash(currentSnapshot());
      lastCanonicalHash = canonical;
      if (window.location.hash !== canonical) {
        writeBrowserHash(canonical, 'replace');
      }
    };

    window.addEventListener('popstate', onUrlChange);
    window.addEventListener('hashchange', onUrlChange);

    return () => {
      unsubChar();
      window.removeEventListener('popstate', onUrlChange);
      window.removeEventListener('hashchange', onUrlChange);
    };
  }, [hydrated]);

  return null;
}
