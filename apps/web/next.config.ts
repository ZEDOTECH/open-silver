import type { NextConfig } from 'next';
const config: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  // Workspace packages ship TypeScript/CSS source.
  transpilePackages: ['@silver/blocks', '@silver/contracts'],
};
export default config;
