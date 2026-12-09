import {
  WORKSHOP_IMAGE_INTAKE_REFUSALS,
  workshopImageHistoryNote,
  workshopImageIntakeRefusalWords,
  workshopImageIntakeWords,
  workshopImageLineParts,
  workshopImageModelBlindLine
} from '@shared/constants/workshopImageWords';

describe('the words for an image refused at the door (ADR 2026-12-09 D3; design C9–C12)', () => {
  it('says each refusal as the design writes it, its numbers from the bounds', () => {
    expect(workshopImageIntakeRefusalWords('format')).toBe('Not attached. That file isn\'t a PNG, JPEG, WebP or GIF image.');
    expect(workshopImageIntakeRefusalWords('unreadable'))
      .toBe('Not attached. That image couldn\'t be read. It may be damaged, or not the kind of file its name says.');
    expect(workshopImageIntakeRefusalWords('too-large', { bytes: 14.2 * 1024 * 1024 }))
      .toBe('Not attached. That image is 14.2 MB, and an image can be at most 10 MB.');
    expect(workshopImageIntakeRefusalWords('too-large')).toBe('Not attached. That image is over 10 MB, the most an image can be.');
    expect(workshopImageIntakeRefusalWords('too-many-pixels')).toBe('Not attached. That image is over 50 megapixels, the most an image can be.');
    expect(workshopImageIntakeRefusalWords('gif-too-many-pixels'))
      .toBe('Not attached. A GIF is sent as it is, and that one is over 2.5 megapixels, the most a GIF can be.');
    expect(workshopImageIntakeRefusalWords('per-message')).toBe('Not attached. A message can carry 4 images. Remove one to attach another.');
    expect(workshopImageIntakeRefusalWords('slots')).toBe('Not attached. A message can carry 7 attachments. Remove one to attach another.');
    expect(workshopImageIntakeRefusalWords('per-room')).toBe('Not attached. This conversation already holds 20 images, the most it can.');
    expect(workshopImageIntakeRefusalWords('no-workspace'))
      .toBe('Not attached. Images are kept in the project\'s folder, and this window has none open.');
    expect(workshopImageIntakeRefusalWords('multi-root'))
      .toBe('Not attached. Images are kept in the project\'s folder, and this window has several open.');
  });

  it('starts every refusal with what happened, and names no one by pronoun', () => {
    for (const reason of WORKSHOP_IMAGE_INTAKE_REFUSALS) {
      const words = workshopImageIntakeRefusalWords(reason);
      expect(words.startsWith('Not attached. ')).toBe(true);
      expect(words).not.toMatch(/\b(he|she|him|her|his|hers)\b/i);
    }
  });

  it('counts several first, then each reason, in one line', () => {
    expect(workshopImageIntakeWords(5, { 'too-large': 1, 'per-message': 1 }))
      .toBe('2 of 5 images weren\'t attached: 1 was over 10 MB, and a message can carry 4.');
    expect(workshopImageIntakeWords(4, { format: 2, unreadable: 1, 'per-room': 1 }))
      .toBe('4 of 4 images weren\'t attached: 2 weren\'t PNG, JPEG, WebP or GIF images, 1 couldn\'t be read, and this conversation can hold 20.');
    expect(workshopImageIntakeWords(3, { format: 1 })).toBe('1 of 3 images weren\'t attached: 1 wasn\'t a PNG, JPEG, WebP or GIF image.');
  });

  it('says one image\'s refusal in its own words, and nothing when every image was staged', () => {
    expect(workshopImageIntakeWords(1, { 'too-large': 1 }, { bytes: 12 * 1024 * 1024 }))
      .toBe('Not attached. That image is 12 MB, and an image can be at most 10 MB.');
    expect(workshopImageIntakeWords(3, {})).toBeUndefined();
    expect(workshopImageIntakeWords(2, { format: 0 })).toBeUndefined();
  });

  it('says what a model that can\'t see images means, before the send and later', () => {
    expect(workshopImageModelBlindLine('Llama 3.3 70B', 1))
      .toBe('Llama 3.3 70B can\'t see images. Choose a model that can, or remove the image, to send.');
    expect(workshopImageModelBlindLine('Llama 3.3 70B', 2)).toContain('remove the images, to send.');
    expect(workshopImageHistoryNote('Llama 3.3 70B', 1))
      .toBe('Llama 3.3 70B can\'t see the image in this conversation. It\'s told what was attached.');
    expect(workshopImageHistoryNote('Llama 3.3 70B', 3)).toContain('can\'t see the 3 images in this conversation.');
  });

  it('finds the lead a line draws bold', () => {
    expect(workshopImageLineParts('Not sent. Llama 3.3 70B can\'t see images. Choose a model that can.'))
      .toEqual({ lead: 'Not sent.', rest: 'Llama 3.3 70B can\'t see images. Choose a model that can.' });
    expect(workshopImageLineParts('Not attached. That image couldn\'t be read.')).toEqual({ lead: 'Not attached.', rest: 'That image couldn\'t be read.' });
    expect(workshopImageLineParts('2 of 5 images weren\'t attached: 1 was over 10 MB.'))
      .toEqual({ lead: '2 of 5 images weren\'t attached:', rest: '1 was over 10 MB.' });
    expect(workshopImageLineParts(workshopImageModelBlindLine('Model 5.5', 1)))
      .toEqual({ lead: 'Model 5.5 can\'t see images.', rest: 'Choose a model that can, or remove the image, to send.' });
    expect(workshopImageLineParts('Something else entirely.')).toEqual({ lead: '', rest: 'Something else entirely.' });
  });
});
