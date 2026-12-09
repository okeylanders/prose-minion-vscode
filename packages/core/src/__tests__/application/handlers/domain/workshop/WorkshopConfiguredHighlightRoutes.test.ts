import { FileType } from '@/platform';
import { MessageType, type WorkshopHighlightPrompt, type WorkshopTurn } from '@messages';
import { WORKSHOP_HIGHLIGHT_FRAME_REASON_WORDS } from '@shared/constants/workshopTrailerOutcomeWords';
import { parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';
import { workshopTrailerOutcomesFrameFor } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerOutcomesFrame';
import { analysisResult, createWorkshopRouteTestHarness, message } from './WorkshopRouteTestHarness';

const target = { group: 'characters', path: 'Characters/raven.md' };
const set = { title: 'A private motif', places: [{ start: { quote: 'marked token' }, note: 'A private clue.' }] };
const source = { sourceUri: 'file:///ws/Characters/raven.md', relativePath: target.path };
const trailer = (file?: unknown) =>
  `<prose-minion-highlights>${JSON.stringify({ ...set, ...(file === undefined ? {} : { file }) })}</prose-minion-highlights>`;
const fixture = require('../../../../fixtures/workshop-session-v2-before-group-match.json');

function rig() {
  const drawn = jest.fn(() => ({ placed: 1, dropped: { ambiguous: 0, unanchored: 0, unordered: 0, protected: 0 } }));
  const show = jest.fn();
  const h = createWorkshopRouteTestHarness({ workshopHighlights: { showOpen: drawn, show, clear: jest.fn(), retain: jest.fn() } });
  jest.spyOn(h.workspace, 'workspaceFolders').mockReturnValue([{ name: 'Book', path: '/ws' }]);
  jest.spyOn(h.workspace, 'asRelativePath').mockImplementation(path => path.replace(/^\/ws\//, ''));
  const localFiles = h.resourceFiles.map(file => file.absolutePath);
  jest.spyOn(h.fileSystem, 'stat').mockImplementation(async path => {
    const type = localFiles.includes(path) ? FileType.File : FileType.Directory;
    if (type === FileType.Directory && !localFiles.some(file => file.startsWith(path + '/'))) { throw new Error('Missing path'); }
    return { type, ctime: 0, mtime: 0, size: 50 };
  });
  h.session.setSessionScope('open');
  const readText = jest.fn(async () => []);
  h.resourceProviderFactory.createProvider.mockImplementation(async () => ({
    listResources: () => h.resourceFiles.map(({ content: _content, ...entry }) => entry), loadResources: readText
  }));
  const readFile = jest.spyOn(h.fileSystem, 'readFile');
  const questions: WorkshopHighlightPrompt[] = [];
  async function reply(frames: string, participant: 'host' | 'guest' = 'host', beforeApply?: () => void) {
    let answer: Promise<unknown> | undefined;
    h.postMessage.mockImplementation(async msg => {
      const prompt = msg.type === MessageType.WORKSHOP_SESSION_STATE && msg.payload.highlightPrompt;
      if (prompt?.kind !== 'proposal' || questions.some(seen => seen.promptId === prompt.promptId)) { return; }
      questions.push(prompt);
      beforeApply?.();
      answer = h.router.route(message(MessageType.WORKSHOP_ANSWER_HIGHLIGHT_PROMPT, {
        roomRevision: prompt.roomRevision, promptId: prompt.promptId, choice: 'apply'
      }) as never);
    });
    const result = analysisResult(`The image returns.\n${frames}`, { conversationId: `${participant}-c1` });
    if (participant === 'guest') {
      h.service.startWorkshopGuestConversation.mockResolvedValueOnce(result);
      await h.router.route(message(MessageType.WORKSHOP_INVITE_GUEST, { personaId: 'margot', openingMessage: 'Find the image.' }) as never);
    } else {
      h.service.startWorkshopPersonaConversation.mockResolvedValueOnce(result);
      await h.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Find the image.' }) as never);
    }
    await answer;
    return h.session.readRoomLedger().at(-1)!;
  }
  return { h, drawn, show, questions, readFile, readText, reply };
}

function persisted(turn: WorkshopTurn) {
  const data = JSON.parse(JSON.stringify(fixture));
  const owner = data.workshop.turns.find((entry: WorkshopTurn) => entry.role === 'assistant' && entry.participant === 'host');
  owner.highlights = turn.highlights;
  owner.trailerOutcomes = turn.trailerOutcomes;
  return { owner, data };
}

describe('configured highlight proposals through a writer-directed persona turn', () => {
  it.each(['host', 'guest'] as const)('adopts a %s set on its configured file, with the exact saved shape', async participant => {
    const { h, drawn, reply, questions } = rig();
    try {
      const turn = await reply(trailer({ ...target, path: 'characters/RAVEN.md' }), participant);
      expect(questions).toHaveLength(1);
      expect(h.groupFiles.listGroupFiles.mock.calls).toEqual([[['characters']], [['characters']]]);
      expect(turn).toMatchObject({ participant, content: 'The image returns.', highlights: { source, set } });
      expect(turn.highlights).toEqual({ source, set });
      expect(drawn).toHaveBeenCalledWith(turn.id, '/ws/Characters/raven.md', turn.personaLabel, set);
      expect(turn.trailerOutcomes?.highlights).toEqual({ placed: 1, closed: 0, dropped: [], rejected: [] });
      const { owner, data } = persisted(turn);
      expect(parseWorkshopPersistedSession(data).workshop.turns.find(saved => saved.id === owner.id)?.highlights).toEqual({ source, set });
      owner.highlights = { source, set: { ...set, file: target } };
      expect(() => parseWorkshopPersistedSession(data)).toThrow();
      const logs = JSON.stringify((h.log.appendLine as jest.Mock).mock.calls);
      for (const privateText of [target.path, set.title, set.places[0].note, set.places[0].start.quote]) {
        expect(logs).not.toContain(privateText);
      }
    } finally { h.handler.dispose(); }
  });

  it.each([
    ['no excerpt', undefined, 'no-target'],
    ['manual excerpt', undefined, 'no-target'],
    ['an absolute path', { ...target, path: '/ws/Characters/raven.md' }, 'file-not-found'],
    ['parent traversal', { ...target, path: 'Characters/../Characters/raven.md' }, 'file-not-found'],
    ['a file outside the group', { ...target, path: 'Themes/echoes.md' }, 'file-not-found'],
    ['an unknown file', { ...target, path: 'unlisted.md' }, 'file-not-found'],
    ['ambiguous case-folded names', { ...target, path: 'characters/RAVEN.md' }, 'file-ambiguous'],
    ['an unreadable group listing', target, 'file-unverified']
  ] as const)('counts %s once, without a prompt, drawing or text read', async (scenario, file, reason) => {
    const { h, reply, drawn, questions, readText, readFile } = rig();
    try {
      if (scenario === 'manual excerpt') {
        h.session.setExcerpt({ source: { kind: 'manual' }, text: 'A pasted passage.' });
      } else if (scenario === 'ambiguous case-folded names') {
        h.resourceFiles.push({ ...h.resourceFiles[0], path: 'Characters/Raven.md', absolutePath: '/ws/Characters/Raven.md' });
      } else if (scenario === 'an unreadable group listing') {
        h.groupFiles.listGroupFiles.mockRejectedValueOnce(new Error('Private project directory'));
      }
      const turn = await reply(trailer(file));
      expect(turn.highlights).toBeUndefined();
      expect(turn.trailerOutcomes?.highlights?.rejected).toEqual([{ reason, count: 1 }]);
      expect(workshopTrailerOutcomesFrameFor(h.session.readRoomLedger(), { kind: 'host' }))
        .toContain(`1 set rejected (${WORKSHOP_HIGHLIGHT_FRAME_REASON_WORDS[reason]})`);
      expect(questions).toHaveLength(0);
      expect(drawn).not.toHaveBeenCalled();
      expect(readText).not.toHaveBeenCalled();
      expect(readFile).not.toHaveBeenCalled();
    } finally { h.handler.dispose(); }
  });

  it('does not rebind a removed external configured target to a like-named workspace file on Show', async () => {
    const { h, reply, show } = rig();
    try {
      h.resourceFiles[0].absolutePath = '/external/Characters/raven.md';
      const turn = await reply(trailer(target));
      expect(turn.highlights?.source).toEqual({
        sourceUri: 'file:///external/Characters/raven.md', relativePath: 'External file: raven.md'
      });
      h.resourceFiles.splice(0, 1);
      await h.router.route(message(MessageType.WORKSHOP_SHOW_HIGHLIGHTS, {
        roomRevision: h.session.readRoomRevision(), turnId: turn.id
      }) as never);
      expect(show).not.toHaveBeenCalled();
    } finally { h.handler.dispose(); }
  });

  it('does not let an excerpt alias target the pinned file', async () => {
    const { h, reply, drawn, questions } = rig();
    try {
      h.session.setExcerpt({ source: { kind: 'file', ...source }, text: 'A chapter.' });
      const turn = await reply(trailer({ group: 'excerpt' }));
      expect(turn.trailerOutcomes?.highlights?.rejected).toEqual([{ reason: 'malformed', count: 1 }]);
      expect(questions).toHaveLength(0);
      expect(drawn).not.toHaveBeenCalled();
    } finally { h.handler.dispose(); }
  });

  it('prefers an exact match among case variants and counts a second target as extra', async () => {
    const { h, reply, drawn, questions } = rig();
    try {
      h.resourceFiles.unshift({ ...h.resourceFiles[0], path: 'Characters/Raven.md', absolutePath: '/ws/Characters/Raven.md' });
      const turn = await reply(`${trailer(target)}\n${trailer({ group: 'themes', path: 'Themes/echoes.md' })}`);
      expect(turn.highlights).toEqual({ source, set });
      expect(turn.trailerOutcomes?.highlights?.rejected).toEqual([{ reason: 'extra', count: 1 }]);
      expect(questions).toHaveLength(1);
      expect(drawn).toHaveBeenCalledTimes(1);
    } finally { h.handler.dispose(); }
  });

  it.each(['same file', 'different file'] as const)('applies the excerpt version guard only for the %s', async relation => {
    const { h, reply, drawn, questions } = rig();
    try {
      const path = relation === 'same file' ? target.path : 'Themes/echoes.md';
      const excerpt = { text: 'First version.', source: { kind: 'editor-selection' as const, sourceUri: `file:///ws/${path}`, relativePath: path } };
      h.session.setExcerpt(excerpt);
      const turn = await reply(trailer(target), 'host', () => h.session.setExcerpt({ ...excerpt, text: 'Changed version.' }));
      expect(questions).toHaveLength(1);
      if (relation === 'same file') {
        expect(turn.highlights).toBeUndefined();
        expect(drawn).not.toHaveBeenCalled();
      } else {
        expect(turn.highlights).toEqual({ source, set });
        expect(drawn).toHaveBeenCalledTimes(1);
      }
    } finally { h.handler.dispose(); }
  });

  it('checks the room again after the initial group listing, before offering a choice', async () => {
    const { h, reply, drawn, questions } = rig();
    try {
      const list = h.groupFiles.listGroupFiles.getMockImplementation()!;
      h.groupFiles.listGroupFiles.mockImplementationOnce(async groups => {
        const files = await list(groups);
        h.session.invalidatePendingRoomReads();
        return files;
      });
      const turn = await reply(trailer(target));
      expect(questions).toHaveLength(0);
      expect(turn.highlights).toBeUndefined();
      expect(drawn).not.toHaveBeenCalled();
    } finally { h.handler.dispose(); }
  });

  it.each([
    ['another host file', 'file-unverified'], ['missing', 'file-not-found'],
    ['ambiguous', 'file-ambiguous'], ['unverified', 'file-unverified'], ['a replaced room', 'unavailable']
  ] as const)('refuses Apply when the second authorization finds %s', async (change, reason) => {
      const { h, reply, drawn, questions } = rig();
      try {
        const turn = await reply(trailer(target), 'host', () => {
          if (change === 'another host file') {
            h.resourceFiles[0].absolutePath = '/other-root/Characters/raven.md';
          } else if (change === 'missing') {
            h.resourceFiles.splice(0, 1);
          } else if (change === 'ambiguous') {
            h.resourceFiles.push({ ...h.resourceFiles[0], absolutePath: '/other-root/Characters/raven.md' });
          } else if (change === 'unverified') {
            h.groupFiles.listGroupFiles.mockRejectedValueOnce(new Error('Private scan failure'));
          } else {
            const list = h.groupFiles.listGroupFiles.getMockImplementation()!;
            h.groupFiles.listGroupFiles.mockImplementationOnce(async groups => {
              const files = await list(groups);
              h.session.invalidatePendingRoomReads();
              return files;
            });
          }
        });
        expect(questions).toHaveLength(1);
        expect(turn.highlights).toBeUndefined();
        expect(drawn).not.toHaveBeenCalled();
        expect(turn.trailerOutcomes?.highlights?.rejected).toEqual([{ reason, count: 1 }]);
        if (change !== 'a replaced room') {
          expect(h.posted(MessageType.ERROR).at(-1)?.payload).toEqual({
            source: 'workshop', message: 'The highlight target changed or could not be verified. No highlights were applied.', details: undefined
          });
        }
      } finally { h.handler.dispose(); }
    }
  );
});
