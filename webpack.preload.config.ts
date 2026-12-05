import type { Configuration } from 'webpack';

// `devServer: false` is checked by webpack-dev-server (Compiler options, lib/Server.js)
// and excluded from HMR/dev-middleware injection, but it is not part of webpack's
// public `Configuration` type. Intersect locally instead of casting, so the flag
// stays type-checked here while remaining assignable where a plain `Configuration`
// is expected (e.g. Forge's `entry.preload.config`).
type ConfigurationWithDevServerToggle = Configuration & { devServer?: boolean };

// Minimal, independent config for the preload script.
// The preload bundle is loaded in a sandboxed context, so the dev server must not
// inject the client or HMR runtime into this compiler — otherwise the bundle
// would carry dev-server helpers that the sandbox cannot run.
export const preloadConfig: ConfigurationWithDevServerToggle = {
  module: {
    rules: [{
      test: /\.tsx?$/,
      exclude: /node_modules/,
      use: {
        loader: 'ts-loader',
        options: {
          transpileOnly: true,
        },
      },
    }],
  },
  devServer: false,
};
