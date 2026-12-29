import { approvalKey, sameApproval, sameForAnyVoice, type ReadAloudApproval } from '@/application/services/readAloud/readAloudApproval';

const approval: ReadAloudApproval = {
  account: 'a', model: 'm', voice: 'george', format: 'mp3', text: 'Alice sat.', sent: { text: '[quietly] Alice sat.' }, usd: 0.01,
  route: { only: ['elevenlabs'], zeroRetention: true, rates: { prompt: 0.00004, completion: 0 }, maxCharacters: 5000 }, rhythm: { key: 'r' },
  pick: { model: 'small', account: 'b', systemMessage: 's', userMessage: 'u', ask: { maxTokens: 10 } }
};

it.each<[string, Partial<ReadAloudApproval>]>([
  ['who pays', { account: 'z' }], ['the model', { model: 'z' }], ['the format', { format: 'wav' }], ['the words', { text: 'Alice stood.' }],
  ['what is sent', { sent: { text: 'Alice sat.' } }], ['the note', { sent: { ...approval.sent, instructions: 'Slowly.' } }], ['the price', { usd: 0.02 }], ['having a price', { usd: undefined }],
  ['where it may go', { route: { ...approval.route, only: ['elevenlabs', 'other'] } }], ['who may keep it', { route: { ...approval.route, zeroRetention: false } }],
  ['what its safety checks may keep', { keeps: 'flagged' }], ['the rate', { route: { ...approval.route, rates: { prompt: 0.00005, completion: 0 } } }], ['the rhythm', { rhythm: { key: 'z' } }], ['the words picked', { rhythm: { key: 'r', picks: [] } }],
  ['the pick’s model', { pick: { ...approval.pick!, model: 'z' } }], ['the pick’s thinking', { pick: { ...approval.pick!, ask: { maxTokens: 99 } } }], ['having a pick', { pick: undefined }]
])('is another approval when %s changes, for a reading and a sample', (_what, change) => {
  expect(sameApproval(approval, { ...approval, ...change })).toBe(false);
  expect(sameForAnyVoice(approval, { ...approval, ...change })).toBe(false);
});

it('is the same whatever order it was put together in, and only a sample may change the voice', () => {
  const turned = Object.fromEntries(Object.entries(approval).reverse()) as unknown as ReadAloudApproval;
  expect(approvalKey(turned)).toBe(approvalKey(approval));
  expect(sameApproval(approval, { ...approval, voice: 'adam' })).toBe(false);
  expect(sameForAnyVoice(approval, { ...approval, voice: 'adam' })).toBe(true);
});
