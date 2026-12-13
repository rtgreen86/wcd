import { defineConfig } from 'vite';
import path from 'node:path';

// https://vitejs.dev/config
export default defineConfig({
  // Ported from webpack.renderer.config.ts (resolve):
  resolve: {
    extensions: ['.js', '.ts', '.jsx', '.tsx', '.css'],
    alias: {
      '@shared': path.join(import.meta.dirname, 'src', 'shared'),
      '@api': path.join(import.meta.dirname, 'src', 'renderer', 'api'),
      '@components': path.join(import.meta.dirname, 'src', 'renderer', 'components'),
      '@renderer': path.join(import.meta.dirname, 'src', 'renderer'),
    },
  },

  // Notes on what was NOT ported from webpack.renderer.config.ts:
  //
  // module.rules ts-loader for .tsx?/.jsx? (transpileOnly: true) — no Vite
  // equivalent needed: Vite transpiles TypeScript/JSX out of the box, and it
  // never type-checks during build, which is what `transpileOnly: true` did.
  // Type checking stays a separate step (`npm run typecheck`).
  //
  // module.rules for .css (style-loader + css-loader with nonce "wcd") — no
  // Vite equivalent needed at the loader level: Vite handles CSS natively.
  // However, the CSP in src/renderer/index.html only allows styles via
  // `nonce-wcd`; Vite does not attach that nonce to <style>/<link> tags by
  // itself (see missing plugins list).
  //
  // plugins: ForkTsCheckerWebpackPlugin — has no Vite equivalent; type
  // checking is already available as a standalone script (`npm run typecheck`).
});
