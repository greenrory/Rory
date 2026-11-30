import type { NextConfig } from 'next';
import { resolve } from 'node:path';

const config: NextConfig = {
  basePath: '/playground',
  output: 'export',
  trailingSlash: true,
  turbopack: { root: resolve(__dirname, '..') },
};

export default config;
