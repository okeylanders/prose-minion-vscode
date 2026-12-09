/**
 * Only host-supplied images draw (ADR 2026-12-09 D3). Every webview module
 * that writes an `<img>` is listed here: the host's own asset images, and
 * `HostSuppliedImage`, the one place a reply's content draws one (from a
 * `HostImageSource` only `hostImageSource.ts` builds). A new module that
 * draws an image joins the list on purpose; a reply's Markdown never does.
 */
import * as fs from 'fs';
import * as path from 'path';

const WEBVIEW = path.resolve(__dirname, '..', '..', 'presentation', 'webview');

const MAY_WRITE_IMG = new Set([
  // The host's own bundled assets: a loading animation, the guide's and the notice's screenshots.
  'components/shared/LoadingIndicator.tsx',
  'components/workshop/WorkshopConfigureGuide.tsx',
  'components/workshop/WorkshopNoticeModal.tsx',
  // A reply's content: host-supplied images only.
  'components/shared/HostSuppliedImage.tsx'
]);

/** Code without comments: a comment that names `<img>` writes none. */
const code = (file: string): string => fs.readFileSync(file, 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sources(full);
    return /\.(tsx?|jsx?)$/.test(entry.name) ? [full] : [];
  });
}

describe('host-supplied images', () => {
  it('lists every webview module that writes an <img>', () => {
    const writers = sources(WEBVIEW)
      .filter((file) => /<img\b|createElement\(\s*['"]img['"]/.test(code(file)))
      .map((file) => path.relative(WEBVIEW, file).split(path.sep).join('/'))
      .sort();
    expect(writers).toEqual([...MAY_WRITE_IMG].sort());
  });

  it('builds a host image source only in hostImageSource.ts and the drawing sanitizer', () => {
    const builders = sources(WEBVIEW)
      .filter((file) => /drawingImageSource\(/.test(code(file)))
      .map((file) => path.relative(WEBVIEW, file).split(path.sep).join('/'))
      .sort();
    expect(builders).toEqual([
      'components/shared/hostImageSource.ts',
      'components/workshop/drawings/workshopSvgDrawing.ts'
    ]);
  });

  it('builds a writer\'s image source only from the host\'s answers (ADR 2026-12-09 D10)', () => {
    const builders = sources(WEBVIEW)
      .filter((file) => /writerImageSource\(/.test(code(file)))
      .map((file) => path.relative(WEBVIEW, file).split(path.sep).join('/'))
      .sort();
    expect(builders).toEqual([
      'components/shared/hostImageSource.ts',
      'components/workshop/WorkshopComposerImages.tsx',
      'components/workshop/WorkshopImageViewer.tsx',
      'components/workshop/WorkshopTurnImages.tsx'
    ]);
  });
});
