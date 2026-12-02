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
  async headers() {
    return [
      {
        source: '/assets/rooms/:file*.glb',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
      },
    ];
  },
};

export default nextConfig;
