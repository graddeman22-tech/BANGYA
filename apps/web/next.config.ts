import type { NextConfig } from 'next';

const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000';

const nextConfig: NextConfig = {
  transpilePackages: ['@bangya/shared'],
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${API_INTERNAL_URL}/api/v1/:path*`,
      },
      {
        source: '/api/docs/:path*',
        destination: `${API_INTERNAL_URL}/api/docs/:path*`,
      },
    ];
  },
};

export default nextConfig;
