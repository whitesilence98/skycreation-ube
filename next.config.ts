import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  // three.js ships ESM-only submodules; transpiling keeps dev SSR happy.
  transpilePackages: ['three'],
  images: {
    // Local MO2-derived previews are served by our own route handler.
    unoptimized: true,
  },
  // Scene GLBs get rebuilt in place under a stable filename. Without an
  // explicit revalidate the browser keeps serving the previous district after a
  // swap. Conditional revalidation is cheap: unchanged files still answer 304
  // off the ETag.
  //
  // Texture/preset assets (mo2, hair, bodyslide, eyes, animations, enb,
  // morphs, preset-pack) never get rebuilt under the same filename, so they
  // can be cached forever — this is what makes textures survive an F5 reload
  // without a re-fetch (THREE.Cache alone is in-memory only and resets on
  // every page load). Listed first so the more-specific stage/*.glb rule
  // below (matched afterward) wins for that one path — Next.js applies the
  // last matching rule's value when two rules set the same header key.
  async headers() {
    return [
      {
        source: '/assets/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        // Actual URL is /assets/stage/studio.glb + gym.glb (rebuilt in place,
        // same filename) — the old /assets/rooms/* rule below never matched
        // anything; fixed to the real path.
        source: '/assets/stage/:file*.glb',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
      },
    ];
  },
};

export default nextConfig;
