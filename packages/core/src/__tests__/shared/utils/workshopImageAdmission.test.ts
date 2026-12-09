import { workshopImageAdmission } from '@shared/utils/workshopImageAdmission';

const empty = { attachments: 0, images: 0, sentImages: 0 };

describe('how many images a room can take (ADR 2026-12-09 D2, P13)', () => {
  it('admits up to four images a message, in order', () => {
    expect(workshopImageAdmission(3, empty)).toEqual({ admitted: 3, refused: {} });
    expect(workshopImageAdmission(6, empty)).toEqual({ admitted: 4, refused: { 'per-message': 2 } });
    expect(workshopImageAdmission(2, { attachments: 3, images: 3, sentImages: 0 })).toEqual({ admitted: 1, refused: { 'per-message': 1 } });
  });

  it('gives an image one of the message\'s seven attachment slots', () => {
    expect(workshopImageAdmission(2, { attachments: 6, images: 0, sentImages: 0 })).toEqual({ admitted: 1, refused: { slots: 1 } });
    expect(workshopImageAdmission(1, { attachments: 7, images: 1, sentImages: 0 })).toEqual({ admitted: 0, refused: { slots: 1 } });
  });

  it('counts the conversation\'s sent and staged images toward twenty, the widest bound naming the refusal', () => {
    expect(workshopImageAdmission(3, { attachments: 1, images: 1, sentImages: 17 })).toEqual({ admitted: 2, refused: { 'per-room': 1 } });
    expect(workshopImageAdmission(1, { attachments: 7, images: 4, sentImages: 16 })).toEqual({ admitted: 0, refused: { 'per-room': 1 } });
    expect(workshopImageAdmission(0, empty)).toEqual({ admitted: 0, refused: {} });
  });
});
