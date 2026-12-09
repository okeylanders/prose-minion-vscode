/**
 * @jest-environment jsdom
 */

import { checkWorkshopImageFile, workshopDragHoldsFiles, workshopPastedImageFiles } from '@utils/workshop/workshopImageIntake';
import { workshopImageFittedSize } from '@utils/workshop/workshopImagePixels';
import { writerImageSource } from '@components/shared/writerImageSource';
import { pngBytes } from '../../../../mocks/workshopImageBytes';

const file = (bytes: Uint8Array | string, type: string, name = 'map.png') => new File([bytes as BlobPart], name, { type });

describe('how an image gets into the composer (ADR 2026-12-09 D3, P6)', () => {
  it('takes a paste\'s images only when the clipboard holds no text', () => {
    const png = file(pngBytes(10, 10), 'image/png');
    const notes = file('notes', 'text/plain', 'notes.txt');
    expect(workshopPastedImageFiles({ getData: () => '', files: [png, notes] as unknown as FileList })).toEqual([png]);
    expect(workshopPastedImageFiles({ getData: () => '  \n', files: [png] as unknown as FileList })).toEqual([png]);
    expect(workshopPastedImageFiles({ getData: () => 'A1\tB1', files: [png] as unknown as FileList })).toEqual([]);
  });

  it('is a drop target only for a drag that holds files', () => {
    expect(workshopDragHoldsFiles({ types: ['Files'] } as unknown as DataTransfer)).toBe(true);
    expect(workshopDragHoldsFiles({ types: ['text/plain'] } as unknown as DataTransfer)).toBe(false);
    expect(workshopDragHoldsFiles(null)).toBe(false);
  });

  it('checks the size before reading, then the format the bytes prove', async () => {
    await expect(checkWorkshopImageFile(file(pngBytes(1200, 800), 'image/png'), 1024)).resolves.toMatchObject({ ok: true, format: 'png' });
    const large = pngBytes(10, 10, 1, 2_000);
    await expect(checkWorkshopImageFile(file(large, 'image/png'), 1024)).resolves.toEqual({ ok: false, reason: 'too-large', bytes: large.length });
    await expect(checkWorkshopImageFile(file('not a picture', 'image/png'), 1024)).resolves.toEqual({ ok: false, reason: 'unreadable' });
    await expect(checkWorkshopImageFile(file('<svg/>', 'image/svg+xml', 'map.svg'), 1024)).resolves.toEqual({ ok: false, reason: 'format' });
    await expect(checkWorkshopImageFile(file('# notes', 'text/markdown', 'notes.md'), 1024)).resolves.toEqual({ ok: false, reason: 'format' });
  });
});

describe('the pixel arithmetic (ADR 2026-12-09 D4)', () => {
  it('fits the long edge within the bound, never enlarging', () => {
    expect(workshopImageFittedSize(3024, 4032, 1568)).toEqual({ width: 1176, height: 1568 });
    expect(workshopImageFittedSize(3024, 1964, 1568)).toEqual({ width: 1568, height: 1018 });
    expect(workshopImageFittedSize(1200, 800, 1568)).toEqual({ width: 1200, height: 800 });
    expect(workshopImageFittedSize(4000, 1, 256)).toEqual({ width: 256, height: 1 });
  });
});

describe('a writer\'s image source (ADR 2026-12-09 D10)', () => {
  it('draws only a raster data URL', () => {
    for (const type of ['png', 'jpeg', 'webp', 'gif']) {
      expect(writerImageSource(`data:image/${type};base64,AAAA`)).toEqual({ kind: 'writer', uri: `data:image/${type};base64,AAAA` });
    }
    expect(writerImageSource('data:image/svg+xml;base64,PHN2Zz4=')).toBeUndefined();
    expect(writerImageSource('https://example.com/map.png')).toBeUndefined();
    expect(writerImageSource('data:image/png;base64,AAAA"onerror="x')).toBeUndefined();
  });
});
