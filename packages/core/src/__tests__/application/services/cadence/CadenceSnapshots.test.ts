import { gzipSync } from 'node:zlib';
import { CadenceSnapshots, type CadenceMeasurement } from '@/application/services/cadence/CadenceSnapshots';
import type { CadenceEditorCapture, CadenceSourceChoice } from '@/platform/CadenceEditor';
import { CadenceService } from '@services/measurement/CadenceService';
import type { CadenceSentence } from '@/tools/measure/cadence/scanCadenceSource';

function capture(text: string, start = 0, fileName = 'tea-party.md') {
  return {
    text, startUtf16: start, endUtf16: start + text.length, startLine: 3, endLine: 3 + text.split('\n').length - 1,
    fileName, uriString: 'file:///private/manuscript/tea-party.md', fileRevision: 'revision-1', version: 9,
    dispose: jest.fn(), reveal: jest.fn(async (_start: number, _end: number): Promise<boolean> => true)
  } satisfies CadenceEditorCapture;
}

function setup() {
  const captureCadenceSource = jest.fn<CadenceEditorCapture | undefined, [CadenceSourceChoice]>();
  const asset = jest.fn(async () => gzipSync('PM-CADENCE\t2\t2\nbush\t1:1:1:SH\ntea\t1:1:0:IY1\n'));
  const settings = jest.fn<unknown, []>().mockReturnValue({});
  const cadence = new CadenceService(asset, settings);
  return { captureCadenceSource, cadence, asset, settings, snapshots: new CadenceSnapshots({ cadenceFileMetadata: jest.fn(), captureCadenceSource }, cadence) };
}

function measured(result: CadenceMeasurement) {
  if (result.status !== 'measured') { throw new Error(`Expected measured, got ${result.status}`); }
  return result.snapshot;
}

describe('CadenceSnapshots', () => {
  it('previews only source metadata, independently captures the source on Measure, and keeps the exact original text', async () => {
    const { snapshots, asset, settings, captureCadenceSource } = setup();
    const preview = capture('Tea.\r\nTea.', 18);
    const pressed = capture('  🫖 Tea.\r\nTea.', 36, 'Untitled');
    captureCadenceSource.mockReturnValueOnce(preview).mockReturnValueOnce(pressed);
    expect(snapshots.sourcePreview('selection')).toEqual({
      choice: 'selection', fileName: 'tea-party.md', startLine: 3, endLine: 4,
      words: 2, bytes: 10, label: 'tea-party.md · lines 3–4 · 2 words selected'
    });
    expect(preview.dispose).toHaveBeenCalledTimes(1);
    expect(asset).not.toHaveBeenCalled();
    expect(settings).not.toHaveBeenCalled();

    const result = measured(await snapshots.measure('activeFile'));
    expect(captureCadenceSource.mock.calls).toEqual([['selection'], ['activeFile']]);
    expect(result.source.label).toBe('Untitled · the whole file');
    expect(result.sentences[1]).toMatchObject({ id: 'F1:S2', text: '\r\nTea.', words: [{ spelling: 'Tea', stress: '1' }] });
    expect(snapshots.lookup(result.id)?.text).toBe(pressed.text);
    expect(JSON.stringify(result)).not.toMatch(/private|uriString|startUtf16|pronunciationRevision/);
    expect(Object.isFrozen(result.sentences[0].words[0])).toBe(true);
    expect(Object.isFrozen(result.sentences[0].breaths)).toBe(true);
    expect(pressed.dispose).not.toHaveBeenCalled();
    expect(await snapshots.reveal(result.id, 'F1:S2')).toEqual({ status: 'revealed' });
    expect(pressed.reveal).toHaveBeenCalledWith(pressed.text.indexOf('\r'), pressed.text.length);
    pressed.reveal.mockResolvedValue(false);
    expect(await snapshots.reveal(result.id, 'F1:S2')).toMatchObject({ reason: 'changed', message: 'The file has changed since this was measured.' });
    snapshots.dispose();
    expect(pressed.dispose).toHaveBeenCalledTimes(1);
  });

  it.each(['activeFile', 'selection'] as const)('admits exactly 65,536 UTF-8 bytes for %s and refuses one byte more before reading settings or dictionary', async choice => {
    const { snapshots, settings, asset, captureCadenceSource } = setup();
    // Leading spaces leave one readily scanned word while the last multibyte character sets the byte boundary.
    const atLimit = ' '.repeat(65532) + 'té.';
    const oversized = capture(atLimit + '!');
    captureCadenceSource.mockReturnValueOnce(oversized).mockReturnValueOnce(capture(atLimit));
    const result = await snapshots.measure(choice);
    expect(result).toMatchObject({ status: 'refused', reason: 'tooLong', source: { words: 1, bytes: 65537 } });
    if (result.status === 'refused') {
      expect(result.message).toContain(choice === 'selection' ? 'This selection' : 'This file');
      expect(result.message).toContain('11,000 words (64 KiB)');
    }
    expect(settings).not.toHaveBeenCalled();
    expect(asset).not.toHaveBeenCalled();
    expect(oversized.dispose).toHaveBeenCalledTimes(1);
    expect(measured(await snapshots.measure(choice)).source).toMatchObject({ words: 1, bytes: 65536 });
    expect(asset).toHaveBeenCalledTimes(1);
  });

  it('distinguishes absent, collapsed, silent and unavailable without disclosing a read error', async () => {
    const { snapshots, captureCadenceSource, asset } = setup();
    expect(snapshots.sourcePreview('selection')).toBeUndefined();
    expect(await snapshots.measure('selection')).toMatchObject({ reason: 'noEditor' });
    captureCadenceSource.mockReturnValueOnce(capture(''));
    expect(await snapshots.measure('selection')).toMatchObject({ reason: 'emptySelection' });
    captureCadenceSource.mockReturnValueOnce(capture(''));
    expect(await snapshots.measure('activeFile')).toMatchObject({ reason: 'noSentences' });
    expect(asset).not.toHaveBeenCalled();
    const unavailable = capture('Private draft.');
    captureCadenceSource.mockReturnValueOnce(unavailable);
    asset.mockRejectedValueOnce(new Error('private/manuscript: Private draft.'));
    expect(await snapshots.measure('activeFile')).toMatchObject({ reason: 'unavailable', message: "Cadence couldn't load its pronunciation table. Try Measure again." });
    expect(unavailable.dispose).toHaveBeenCalledTimes(1);
    captureCadenceSource.mockReturnValueOnce(capture('...'));
    expect(await snapshots.measure('activeFile')).toMatchObject({ reason: 'noSentences' });
  });

  it('treats punctuation or symbols without pronounced words as no sentences, retaining original IDs in a mixed passage', async () => {
    const { snapshots, captureCadenceSource } = setup();
    for (const text of ['…', '!!!', '—', '🐇.']) {
      captureCadenceSource.mockReturnValueOnce(capture(text));
      expect(await snapshots.measure('selection')).toMatchObject({ reason: 'noSentences' });
    }
    captureCadenceSource.mockReturnValueOnce(capture('🐇.\r\nTea.', 0, 'Untitled'));
    const measuredPassage = measured(await snapshots.measure('selection'));
    expect(measuredPassage.source).toMatchObject({ label: 'Untitled · lines 3–4', words: 2 });
    expect(measuredPassage.sentences[1]).toMatchObject({ id: 'F1:S2', words: [{ spelling: 'Tea' }] });
  });

  it('remeasures a held occurrence with fresh settings and measures candidate lines only with their original basis', async () => {
    const { snapshots, settings, cadence, captureCadenceSource } = setup();
    const original = capture('Quillaby’s tea.', 83);
    captureCadenceSource.mockReturnValueOnce(original).mockReturnValueOnce(capture('Tea.'));
    const first = measured(await snapshots.measure('selection'));
    const where = [first.id, 'F1:S1', 1] as const;
    expect(snapshots.word(...where)).toMatchObject({ editWord: 'Quillaby', spelling: 'Quillaby’s', origin: 'fallback' });
    expect(snapshots.isCurrentPronunciation(first.id)).toBe(true);
    settings.mockReturnValue({ quillaby: '1 0 0', tea: '2' });
    expect(snapshots.isCurrentPronunciation(first.id)).toBe(false);
    const called = jest.spyOn(cadence, 'measureSuggestedLine');
    const oldLine = await snapshots.measureSuggestedLine(first.id, 'Tea.');
    expect(oldLine).toMatchObject({ text: 'Tea.', stress: '1', terminal: 'stressed', words: [{ spelling: 'Tea' }] });
    expect(oldLine).not.toHaveProperty('id');
    expect(called).toHaveBeenCalledTimes(1);
    const second = measured(await snapshots.remeasure(first.id));
    expect(second.textIdentity).toBe(first.textIdentity);
    expect(second.id).not.toBe(first.id);
    expect(snapshots.isCurrentPronunciation(second.id)).toBe(true);
    expect(snapshots.word(second.id, 'F1:S1', 1)).toMatchObject({ spelling: 'Quillaby’s', editWord: 'Quillaby', origin: 'project', editStress: '100' });
    expect(await snapshots.measureSuggestedLine(second.id, 'Tea.')).toMatchObject({ stress: '2' });
    expect(await snapshots.measureSuggestedLine(second.id, 'Tea. Tea.')).toBeUndefined();
    expect(captureCadenceSource).toHaveBeenCalledTimes(1);
    settings.mockReturnValue(Object.fromEntries([['Quillaby’s', '0 2']]));
    const whole = measured(await snapshots.remeasure(second.id));
    expect(snapshots.word(whole.id, 'F1:S1', 1)).toMatchObject({ editWord: 'Quillaby’s', editStress: '02' });
    const changed = measured(await snapshots.measure('selection'));
    expect(changed.textIdentity).not.toBe(first.textIdentity);
    expect(snapshots.lookup(first.id)?.text).toBe(original.text);
    snapshots.dispose();
    expect(original.dispose).toHaveBeenCalledTimes(1);
  });

  it('identifies the passage and its measured evidence independently of the snapshot or workspace list revision', async () => {
    const { snapshots, captureCadenceSource, settings } = setup();
    captureCadenceSource.mockReturnValue(capture('Bush tea.'));
    const original = measured(await snapshots.measure('selection'));
    settings.mockReturnValue({ Tea: 'T IY1', Unused: '0' });
    const equivalent = measured(await snapshots.remeasure(original.id));
    expect(equivalent.id).not.toBe(original.id);
    expect(equivalent.sentences[0].words[1].origin).toBe('project');
    expect(equivalent.measurementIdentity).toBe(original.measurementIdentity);
    settings.mockReturnValue({ Tea: 'T R IY1' });
    const newPileup = measured(await snapshots.remeasure(equivalent.id));
    expect(newPileup.textIdentity).toBe(original.textIdentity);
    expect(newPileup.sentences[0].stress).toBe(original.sentences[0].stress);
    expect(newPileup.sentences[0].pileups[0].consonants).toBe(3);
    expect(newPileup.measurementIdentity).not.toBe(original.measurementIdentity);
    settings.mockReturnValue({ Tea: '0 1' });
    const corrected = measured(await snapshots.remeasure(newPileup.id));
    expect(corrected.textIdentity).toBe(original.textIdentity);
    expect(corrected.sentences[0].syllables).toBe(original.sentences[0].syllables + 1);
    expect(corrected.measurementIdentity).not.toBe(original.measurementIdentity);
    settings.mockReturnValue({});
    expect(measured(await snapshots.remeasure(corrected.id)).measurementIdentity).toBe(original.measurementIdentity);
    snapshots.dispose();
  });

  it('preserves a project-derived compound on accepting its possessive spelling unchanged', async () => {
    const { snapshots, settings, captureCadenceSource } = setup();
    const list = { quillaby: '1' };
    settings.mockReturnValue(list);
    captureCadenceSource.mockReturnValueOnce(capture('Quillaby-bush’s. Quillaby-bush.'));
    const first = measured(await snapshots.measure('selection'));
    expect(first.sentences.map(s => s.stress)).toEqual(['110', '11']);
    const edit = snapshots.word(first.id, 'F1:S1', 1)!;
    expect(edit).toMatchObject({ editWord: 'Quillaby-bush’s', editStress: '110' });
    settings.mockReturnValue({ ...list, [edit.editWord]: [...edit.editStress].join(' ') });
    const saved = measured(await snapshots.remeasure(first.id));
    expect(saved.sentences.map(s => s.stress)).toEqual(['110', '11']);
    // A direct project base has its own known pattern for the sheet, excluding the suffix beat.
    settings.mockReturnValue(Object.fromEntries([['quillaby-bush', 'B UH1 SH']]));
    const direct = measured(await snapshots.remeasure(first.id));
    expect(snapshots.word(direct.id, 'F1:S1', 1)).toMatchObject({ editWord: 'Quillaby-bush', editStress: '1', stress: '10' });
  });

  it('saves eight successes, evicts in press order, and refuses every unknown identity without acting on a newer one', async () => {
    const { snapshots, captureCadenceSource, cadence } = setup();
    const caps = Array.from({ length: 9 }, (_, i) => capture('Tea.', i * 8));
    for (const cap of caps) { captureCadenceSource.mockReturnValueOnce(cap); }
    const first = measured(await snapshots.measure('selection'));
    for (let i = 1; i < 8; i++) {
      const next = measured(await snapshots.measure('selection'));
      expect(next.id).not.toBe(first.id);
      expect(next.textIdentity).toBe(first.textIdentity);
    }
    expect(await snapshots.reveal(first.id, 'F1:S99')).toMatchObject({ reason: 'expired' });
    expect(caps[0].reveal).not.toHaveBeenCalled();
    expect(await snapshots.reveal(first.id, 'F1:S1')).toEqual({ status: 'revealed' });
    expect(caps[0].reveal).toHaveBeenCalledTimes(1);
    const ninth = measured(await snapshots.measure('activeFile'));
    expect(snapshots.lookup(first.id)).toBeUndefined();
    expect(caps[0].dispose).toHaveBeenCalledTimes(1);
    const suggested = jest.spyOn(cadence, 'measureSuggestedLine');
    for (const id of [first.id, 'forged']) {
      expect(snapshots.word(id, 'F1:S1', 1)).toBeUndefined();
      expect(snapshots.isCurrentPronunciation(id)).toBe(false);
      expect(await snapshots.reveal(id, 'F1:S1')).toMatchObject({ reason: 'expired' });
      expect(await snapshots.remeasure(id)).toMatchObject({ reason: 'expired' });
      expect(await snapshots.measureSuggestedLine(id, 'Tea.')).toBeUndefined();
    }
    expect(suggested).not.toHaveBeenCalled();
    for (const ordinal of [0, -1, 0.5, 2]) { expect(snapshots.word(ninth.id, 'F1:S1', ordinal)).toBeUndefined(); }
    expect(caps[8].reveal).not.toHaveBeenCalled();
    expect(captureCadenceSource).toHaveBeenCalledTimes(9);
    snapshots.dispose();
    for (const cap of caps) { expect(cap.dispose).toHaveBeenCalledTimes(1); }
  });

  it('releases superseded scans immediately, refuses their late successes or failures, and keeps earlier good records', async () => {
    const { snapshots, cadence, captureCadenceSource } = setup();
    const good = capture('Tea.');
    const late = capture('Old tea.');
    const newest = capture('Iced tea.');
    const atClose = capture('More tea.');
    for (const cap of [good, late, newest, atClose]) { captureCadenceSource.mockReturnValueOnce(cap); }
    const saved = measured(await snapshots.measure('selection'));
    const rows = snapshots.lookup(saved.id)!.sentences;
    let finish!: (rows: readonly CadenceSentence[]) => void;
    const scanner = jest.spyOn(cadence, 'scanWithBasis').mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const old = snapshots.measure('selection');
    const current = measured(await snapshots.measure('selection'));
    expect(late.dispose).toHaveBeenCalledTimes(1);
    finish(rows);
    expect(await old).toEqual({ status: 'superseded' });
    expect(snapshots.lookup(current.id)?.text).toBe(newest.text);
    expect(snapshots.lookup(saved.id)?.text).toBe(good.text);
    let fail!: (reason: Error) => void;
    scanner.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
    const closing = snapshots.measure('selection');
    snapshots.dispose();
    fail(new Error('Late exception with private text'));
    expect(await closing).toEqual({ status: 'superseded' });
    for (const cap of [good, late, newest, atClose]) { expect(cap.dispose).toHaveBeenCalledTimes(1); }
    expect(snapshots.lookup(saved.id)).toBeUndefined();
    expect(await snapshots.measure('selection')).toMatchObject({ reason: 'expired' });
  });
});
