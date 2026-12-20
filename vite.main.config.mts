import { defineConfig } from 'vite';
import path from 'node:path';

// https://vitejs.dev/config
export default defineConfig({
  build: {
    rollupOptions: {
      // Ported from webpack.main.config.ts (module.rules): the node-loader and
      // @vercel/webpack-asset-relocator-loader rules handled native .node
      // modules ("native_modules"). There is no Vite equivalent — binaries
      // cannot be inlined into a bundle. Their intent is reproduced by
      // externalizing the only native dependency, so Electron loads it at
      // runtime from node_modules (unpacked by plugin-auto-unpack-natives).
      external: ['keytar'],
    },
  },

  // Ported from webpack.main.config.ts (resolve):
  // ts-loader rules for .tsx?/.jsx? files have no Vite equivalent — Vite
  // transpiles TypeScript/JS out of the box without type checking, which is
  // equivalent to the webpack `transpileOnly: true` option.
  resolve: {
    extensions: ['.js', '.ts', '.jsx', '.tsx', '.css', '.json'],
    alias: {
      '@public': path.join(import.meta.dirname, 'public'),
      '@shared': path.join(import.meta.dirname, 'src', 'shared'),
      '@main': path.join(import.meta.dirname, 'src', 'main'),
    },
  },
});
