const path = require('path');
const TsconfigPathsPlugin = require('tsconfig-paths-webpack-plugin');
const { NormalModuleReplacementPlugin } = require('webpack');
const rollingGuard = require('./scripts/rollingGuardBuild');

// Shared @prose-minion/core lives one level up in the monorepo. Module resolution for
// every `@`-alias (incl. `@prose-minion/core` itself) is DERIVED from the single
// source-of-truth path table in tsconfig.base.json via TsconfigPathsPlugin — no
// hand-mirrored alias list to drift. Because the plugin maps to core's TS *source*
// (not the node_modules workspace symlink), ts-loader — which excludes /node_modules/ —
// transpiles core as first-party.
const CORE_SRC = path.resolve(__dirname, '../../packages/core/src');
const BASE_TSCONFIG = path.resolve(__dirname, '../../tsconfig.base.json');

// Check module requests and their resolved paths, including transitive imports and aliases.
// Only the resource generator reads the raw CMU data. Only the host scans pronunciation.
function forbidModule(pattern, reason) {
  return new NormalModuleReplacementPlugin(pattern, ({ request }) => {
    throw new Error(reason + ' Unexpected import: ' + request);
  });
}
const rawDictionary = /(?:^|[\\/])cmu-pronouncing-dictionary(?:[\\/]|$)/;
const rawDictionaryReason = 'The source dictionary belongs in the resource generator.';
const { trimmedMermaidRequest } = require('./scripts/mermaidDiagrams');

// Mermaid ships only the writer diagram types; the rest, and KaTeX, become a refusing stub (ADR 2026-12-09 D7).
const trimMermaid = new NormalModuleReplacementPlugin(/(?:^katex$|\.mjs$)/, (resource) => {
  const context = resource.context || '';
  if (resource.request === 'katex' || /[\\/]node_modules[\\/]mermaid[\\/]/.test(context)) {
    const stub = trimmedMermaidRequest(resource.request);
    if (stub) resource.request = stub;
  }
});

const watchPollOverride = Number(process.env.PM_WATCH_POLL);
const usePollingWatch = process.platform === 'darwin'
  || (Number.isSafeInteger(watchPollOverride) && watchPollOverride > 0);
const DEVELOPMENT_WATCH_OPTIONS = {
  // Dependencies stay immutable during an F5 session on every platform.
  ignored: /node_modules/,
  // Native Watchpack watchers exhaust macOS' per-process descriptor limit in
  // this workspace. Preserve native Linux/Windows watchers unless an explicit
  // positive PM_WATCH_POLL interval requests the macOS-safe polling posture.
  ...(usePollingWatch
    ? {
        aggregateTimeout: 200,
        poll: watchPollOverride > 0 ? watchPollOverride : 500
      }
    : {})
};

const extensionConfig = {
  target: 'node',
  plugins: [forbidModule(rawDictionary, rawDictionaryReason), rollingGuard.plugin],
  mode: 'none',
  entry: './src/extension.ts',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'extension.js',
    libraryTarget: 'commonjs2',
    devtoolModuleFilenameTemplate: '../[resource-path]'
  },
  devtool: 'source-map',
  externals: {
    ...rollingGuard.externals,
    vscode: 'commonjs vscode'
  },
  resolve: {
    extensions: ['.ts', '.js'],
    plugins: [new TsconfigPathsPlugin({ configFile: BASE_TSCONFIG })]
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        exclude: /node_modules/,
        use: [
          {
            loader: 'ts-loader',
            options: {
              // App host config; extends ../../tsconfig.base.json. Compiles the
              // shell + transitive core under commonjs/node (same as the pre-move host build).
              configFile: path.resolve(__dirname, 'tsconfig.json'),
              transpileOnly: true
            }
          }
        ]
      }
    ]
  }
};

const webviewConfig = {
  target: 'web',
  plugins: [
    forbidModule(rawDictionary, rawDictionaryReason),
    forbidModule(/(?:^|[\\/])(?:tools[\\/]measure[\\/]cadence|syllable)(?:[\\/]|$)/, 'Cadence scanning belongs in the extension host.'),
    trimMermaid
  ],
  mode: 'none',
  entry: path.resolve(CORE_SRC, 'presentation/webview/index.tsx'),
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'webview.js',
    // Mermaid and its diagram types load on demand from beside webview.js (ADR 2026-12-09 D7):
    // `auto` reads the script's own webview URI, which the page's script-src already allows.
    chunkFilename: 'webview-chunks/[id].[contenthash:8].js',
    publicPath: 'auto',
    devtoolModuleFilenameTemplate: '../[resource-path]'
  },
  devtool: 'source-map',
  resolve: {
    extensions: ['.tsx', '.ts', '.jsx', '.js'],
    plugins: [new TsconfigPathsPlugin({ configFile: BASE_TSCONFIG })]
  },
  module: {
    rules: [
      {
        test: /\.(tsx?|jsx?)$/,
        exclude: /node_modules/,
        use: [
          {
            loader: 'ts-loader',
            options: {
              configFile: path.resolve(__dirname, '../../packages/core/tsconfig.webview.json'),
              transpileOnly: true
            }
          }
        ]
      },
      {
        test: /\.css$/,
        use: [
          'style-loader',
          'css-loader',
          {
            loader: 'postcss-loader',
            options: {
              postcssOptions: {
                // `config: false` + explicit inline plugins. Tailwind resolves its
                // config from process.cwd() (the app dir during this build), where
                // there is none — so without an explicit path it falls back to its
                // default empty-content config and PURGES every utility, breaking the
                // webview layout (PR #60 follow-up). Point it at the root config
                // (__dirname = app dir → ../../tailwind.config.js). `config: false`
                // stops a second, cwd-default tailwind pass from the root
                // postcss.config.js that would re-purge.
                config: false,
                plugins: [
                  require('tailwindcss')(path.resolve(__dirname, '../../tailwind.config.js')),
                  require('autoprefixer'),
                ]
              }
            }
          }
        ]
      },
      {
        test: /\.svg$/i,
        type: 'asset/inline'
      }
    ]
  }
};

module.exports = (env, argv) => {
  if (argv && argv.mode === 'production') {
    // Production source maps are generated then stripped by .vscodeignore's
    // `**/*.map` (PR #60 review #11) — skip them for the prepublish/package build.
    // The dev/watch build (`--mode development`) keeps `devtool: 'source-map'` so
    // breakpoints bind under F5.
    extensionConfig.devtool = false;
    webviewConfig.devtool = false;
  } else if (argv && argv.mode === 'development') {
    extensionConfig.watchOptions = DEVELOPMENT_WATCH_OPTIONS;
    webviewConfig.watchOptions = DEVELOPMENT_WATCH_OPTIONS;
  }
  return [extensionConfig, webviewConfig];
};
