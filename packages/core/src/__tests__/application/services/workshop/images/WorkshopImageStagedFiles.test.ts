import { WorkshopImageStagedFiles } from '@/application/services/workshop/images/WorkshopImageStagedFiles';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);

describe('which image files a removed pill may take (ADR 2026-12-09 P10)', () => {
  it('lets a file this window created and never sent go, once no open room holds it', () => {
    const files = new WorkshopImageStagedFiles();
    files.noteCreated(A);
    expect(files.removable(A)).toBe(true);
    expect(files.removable(B)).toBe(false);
  });

  it('never lets a sent file go, even when it is created again', () => {
    const files = new WorkshopImageStagedFiles();
    files.noteCreated(A);
    files.noteSent([A]);
    expect(files.removable(A)).toBe(false);
    files.noteCreated(A);
    expect(files.removable(A)).toBe(false);
  });

  it('keeps a file another open room holds, and one whose holder fails to answer', () => {
    const files = new WorkshopImageStagedFiles();
    files.noteCreated(A);
    const release = files.hold((asset) => asset === A);
    expect(files.removable(A)).toBe(false);
    release();
    expect(files.removable(A)).toBe(true);
    files.hold(() => { throw new Error('gone'); });
    expect(files.removable(A)).toBe(false);
  });

  it('forgets a file once it is gone', () => {
    const files = new WorkshopImageStagedFiles();
    files.noteCreated(A);
    files.forget(A);
    expect(files.removable(A)).toBe(false);
  });
});
