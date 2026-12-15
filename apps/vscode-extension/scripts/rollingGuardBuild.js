// Ship exactly the audited Node-API builds in the host's dist directory. Nothing is fetched at runtime.
const fs = require('node:fs');
const path = require('node:path');
const { Compilation, sources } = require('webpack');
const packageFile = require.resolve('fs-native-extensions/package.json');
const root = path.dirname(packageFile);
const manifest = require(packageFile);
if (manifest.version !== '1.5.5' || manifest.license !== 'Apache-2.0') {
  throw new Error('Review the native rolling guard and Node-API compatibility before upgrading. See Workshop Tabs D9a.');
}

const files = ['LICENSE'];
const externals = {};
for (const os of ['linux', 'darwin', 'win32']) {
  for (const arch of ['x64', 'arm64']) {
    const folder = `prebuilds/${os}-${arch}`;
    const binary = `${folder}/fs-native-extensions.node`;
    files.push(binary);
    externals['fs-native-extensions/' + binary] = 'commonjs ./rolling-guard/' + binary;
    if (os === 'darwin') { files.push(folder + '/fs-native-extensions/PrivacyInfo.xcprivacy'); }
  }
}
const name = 'WorkshopRollingGuard';
const plugin = {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap(name, compilation => {
      compilation.hooks.processAssets.tap({ name, stage: Compilation.PROCESS_ASSETS_STAGE_ADDITIONS }, () => {
        for (const file of files) {
          const content = fs.readFileSync(path.join(root, file));
          compilation.emitAsset('rolling-guard/' + file, new sources.RawSource(content));
        }
      });
    });
  }
};
module.exports = { externals, plugin };
