import type { ForgeConfig } from '@electron-forge/shared-types';
import { readFileSync } from 'node:fs';
import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerZIP } from '@electron-forge/maker-zip';
import { MakerDeb } from '@electron-forge/maker-deb';
import { MakerRpm } from '@electron-forge/maker-rpm';
import { VitePlugin } from '@electron-forge/plugin-vite';
import { FusesPlugin } from '@electron-forge/plugin-fuses';
import { AutoUnpackNativesPlugin } from '@electron-forge/plugin-auto-unpack-natives';
import { FuseV1Options, FuseVersion } from '@electron/fuses';

const packageJSON = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
);

const setupExe = `${String(packageJSON.productName).toLowerCase().replaceAll(' ', '_')}_${packageJSON.version}.exe`;

const config: ForgeConfig = {
  packagerConfig: {
    asar: true,
    icon: 'images/icon',
    // The Vite plugin normally ignores everything except the `.vite` folder
    // (it assumes all code is bundled). But keytar is a native module that is
    // intentionally externalized from the main bundle and must be shipped in
    // node_modules. Note: the whole `node_modules` tree must pass this filter,
    // including the top-level directory itself — otherwise fs.cp never
    // descends into it. Dev-only dependencies are then removed by packager's
    // Pruner (galactus) based on package.json dependencies. package.json is
    // added by the plugin's packageAfterCopy hook.
    ignore: (file: string) =>
      !!file &&
      !file.startsWith('/.vite') &&
      file !== '/node_modules' &&
      !file.startsWith('/node_modules/'),
  },
  rebuildConfig: {},
  makers: [
    new MakerSquirrel({
      noMsi: true,
      // maker-squirrel passes `setupExe` to the installer as-is (no
      // `${...}` templating), so the name is built here from package.json.
      setupExe,
      setupIcon: 'images/icon.ico'
    }),
    new MakerZIP({}, ['darwin']),
    new MakerRpm({}),
    new MakerDeb({}),
  ],
  plugins: [
    new VitePlugin({
      // `build` can specify multiple entry builds, which can be Main process, Preload scripts, Worker process, etc.
      // If you are familiar with Vite configuration, it will look really familiar.
      build: [
        {
          // `entry` is just an alias for `build.lib.entry` in the corresponding file of `config`.
          entry: 'src/main/main.ts',
          config: 'vite.main.config.mts',
          target: 'main',
        },
        {
          entry: 'src/preload/preload.ts',
          config: 'vite.preload.config.mts',
          target: 'preload',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.mts',
        },
      ],
    }),
    // Fuses are used to enable/disable various Electron functionality
    // at package time, before code signing the application
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
    // The app is packaged with `asar: true` and keytar (a native module used by
    // src/main/services/SecureStorage.ts) is externalized from the Vite bundle,
    // so Electron must load it at runtime. Native .node files cannot be loaded
    // straight from the asar archive — this plugin unpacks them into
    // app.asar.unpacked next to the archive during packaging.
    new AutoUnpackNativesPlugin({}),
  ],
};

export default config;
