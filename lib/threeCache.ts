/**
 * Enables Three.js's built-in loader cache so re-selecting a previously-used
 * texture URL (skin/hair/outfit swap back-and-forth) reuses the already
 * decoded result instead of re-fetching and re-decoding it.
 *
 * ponytail: THREE.Cache has no eviction/size cap, so memory grows for the
 * life of the page. Acceptable for current scope (single character, finite
 * local asset set); add THREE.Cache.clear() on scene teardown if this ever
 * shows up as a real memory problem.
 */
import * as THREE from 'three';

THREE.Cache.enabled = true;

/** Shared across every effect run that doesn't declare its own local copy,
 *  so THREE.Cache above actually gets reused instead of each instance
 *  paying its own decode. */
export const sharedTextureLoader = new THREE.TextureLoader();
sharedTextureLoader.setCrossOrigin('anonymous');
