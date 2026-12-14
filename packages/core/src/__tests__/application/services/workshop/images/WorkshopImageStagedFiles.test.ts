import { WorkshopImageStagedFiles } from '@/application/services/workshop/images/WorkshopImageStagedFiles';

const A = 'a'.repeat(64);

describe('which image files a removed pill may take (ADR 2026-12-09 P10)', () => {
  it('lets the file a stage created go, by that stage\'s claim alone, once no open room holds it', () => {
    const files = new WorkshopImageStagedFiles();
    const claim = files.noteCreated(A)!;
    expect(files.removable(claim)).toBe(true);
    // Another stage's word for the same file is not its claim (PR #449 P2-1).
    expect(files.removable({ asset: A })).toBe(false);
  });

  it('never lets a sent file go, even when it is created again', () => {
    const files = new WorkshopImageStagedFiles();
    const claim = files.noteCreated(A)!;
    files.noteSent([A]);
    expect(files.removable(claim)).toBe(false);
    expect(files.noteCreated(A)).toBeUndefined();
  });

  it('keeps a file another open room holds, and one whose holder fails to answer', () => {
    const files = new WorkshopImageStagedFiles();
    const claim = files.noteCreated(A)!;
    const release = files.hold((asset) => asset === A);
    expect(files.removable(claim)).toBe(false);
    release();
    expect(files.removable(claim)).toBe(true);
    files.hold(() => { throw new Error('gone'); });
    expect(files.removable(claim)).toBe(false);
  });

  it('ends a claim once relinquished, and a newer stage\'s claim on the same file outlives an older one\'s', () => {
    const files = new WorkshopImageStagedFiles();
    const older = files.noteCreated(A)!;
    files.relinquish(older);
    expect(files.removable(older)).toBe(false);

    const first = files.noteCreated(A)!;
    const second = files.noteCreated(A)!;
    files.relinquish(first);
    expect(files.removable(first)).toBe(false);
    expect(files.removable(second)).toBe(true);
  });
});
