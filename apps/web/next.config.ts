import fs from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';

// The monorepo keeps project env vars at the repository root
// (.env.development.local), while this Next.js app lives in apps/web.
// Load them before Next resolves its own env so server routes, middleware
// and NEXT_PUBLIC_* client bundles all see the same configuration.
function loadMonorepoRootEnv() {
  const candidates = [
    path.resolve(process.cwd(), '../../.env.development.local'),
    path.resolve(process.cwd(), '../.env.development.local'),
    path.resolve(process.cwd(), '.env.development.local'),
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    for (const rawLine of fs.readFileSync(envPath, 'utf8').split('\n')) {
      const match = rawLine.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match) continue;
      const key = match[1];
      let value = match[2];
      if (
        (value.startsWith("'") && value.endsWith("'")) ||
        (value.startsWith('"') && value.endsWith('"'))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
    break;
  }
}

loadMonorepoRootEnv();

const nextConfig: NextConfig = {
  transpilePackages: ['@bangya/shared'],
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(self)',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
