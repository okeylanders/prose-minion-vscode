#!/usr/bin/env node
'use strict';

// Post-build witness for Tailwind delivery (PR #60 follow-up).
//
// If tailwind's config isn't resolved during the webpack build (cwd/config-path
// drift — the webview build runs from the app dir, but the config + content live
// elsewhere), tailwind falls back to its default empty-content config and PURGES
// every utility. webpack still reports "compiled successfully", the VSIX still
// packages, and the layout silently breaks (textareas lose `w-full`, etc.). No
// typecheck/test/webpack step catches that — this does. Runs at the tail of the
// production `build`, so a purged bundle fails the build (and CI) loudly.
const fs = require('fs');
const path = require('path');

const bundle = path.resolve(__dirname, '..', 'dist', 'webview.js');
if (!fs.existsSync(bundle)) {
  console.error(`[verify-bundle] missing ${bundle} — run the build first`);
  process.exit(1);
}

const js = fs.readFileSync(bundle, 'utf8');
// Sentinel utilities the webview actually depends on (AnalysisTab textareas/headers).
const required = ['.w-full', '.resize-none', '.h-32'];
const missing = required.filter((sel) => !js.includes(sel));

if (missing.length) {
  console.error(`[verify-bundle] FAIL — Tailwind utilities missing from webview.js: ${missing.join(', ')}`);
  console.error('[verify-bundle] Tailwind almost certainly purged everything (config not resolved');
  console.error('[verify-bundle] during the build). Check tailwind.config.js content + the webpack');
  console.error('[verify-bundle] postcss-loader tailwind config path.');
  process.exit(1);
}

console.log(`[verify-bundle] OK — ${required.length} sentinel Tailwind utilities present in webview.js`);

const app = path.resolve(__dirname, '..');
const cadence = path.join(app, 'resources/cadence');
const table = fs.readFileSync(path.join(cadence, 'pronunciations.v2.tsv.gz'));
const text = require('node:zlib').gunzipSync(table).toString('utf8');
if (!text.startsWith('PM-CADENCE\t2\t126046\n') || !text.includes('\nrecord\t01:1:2:D\t10:1:1:D\t01:1:2:D\n')) {
  throw new Error('[verify-bundle] Invalid compact table for the pinned CMUdict version');
}

const coreRequire = require('node:module').createRequire(path.resolve(app, '../../packages/core/package.json'));
const notices = {
  'cmudict.LICENSE': path.join(__dirname, 'licenses/cmudict.LICENSE'),
  'cmu-pronouncing-dictionary.LICENSE': path.join(path.dirname(require.resolve('cmu-pronouncing-dictionary')), 'license'),
  'syllable.LICENSE': path.join(path.dirname(coreRequire.resolve('syllable')), 'license'),
};
for (const [name, original] of Object.entries(notices)) {
  if (!fs.readFileSync(path.join(cadence, name)).equals(fs.readFileSync(original))) {
    throw new Error(`[verify-bundle] Incomplete cadence redistribution notice: ${name}`);
  }
}

// These raw ARPABET sequences are present in the source dictionary and never in the compact table.
const rawPronunciations = ['AE2 B R AH0 K AH0 D AE1 B R AH0', 'AO1 L B AO0 R G # place, danish'];
for (const [name, code] of [['webview', js], ['extension', fs.readFileSync(path.join(app, 'dist/extension.js'), 'utf8')]]) {
  if (rawPronunciations.some(pronunciation => code.includes(pronunciation))) {
    throw new Error(`[verify-bundle] Source pronunciation dictionary found in ${name}.js`);
  }
}
console.log(`[verify-bundle] OK — ${table.length} pronunciation bytes and three complete notices packaged separately`);

// Workshop Tabs D9a. VSCE packages dist without node_modules, so every static load must resolve there.
const nativeRoot = path.dirname(require.resolve('fs-native-extensions/package.json'));
const hostBundle = fs.readFileSync(path.join(app, 'dist/extension.js'), 'utf8');
const guardFiles = ['LICENSE'];
for (const target of ['linux-x64', 'linux-arm64', 'darwin-x64', 'darwin-arm64', 'win32-x64', 'win32-arm64']) {
  const folder = 'prebuilds/' + target;
  const binary = folder + '/fs-native-extensions.node';
  guardFiles.push(binary);
  if (target.startsWith('darwin-')) { guardFiles.push(folder + '/fs-native-extensions/PrivacyInfo.xcprivacy'); }
  if (!hostBundle.includes('./rolling-guard/' + binary)) {
    throw new Error('[verify-bundle] Missing bundled rolling guard reference for ' + target);
  }
}
for (const relative of guardFiles) {
  const shipped = fs.readFileSync(path.join(app, 'dist/rolling-guard', relative));
  if (!shipped.equals(fs.readFileSync(path.join(nativeRoot, relative)))) {
    throw new Error('[verify-bundle] Rolling guard mismatch at ' + relative);
  }
}
console.log('[verify-bundle] OK — six rolling guard builds, two privacy manifests and the license match the pinned dependency');
