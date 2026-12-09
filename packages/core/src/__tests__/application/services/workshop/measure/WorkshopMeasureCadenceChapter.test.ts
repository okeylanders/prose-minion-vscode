import { AgentRunEngine } from '@orchestration/AgentRunEngine';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { ConversationManager } from '@orchestration/ConversationManager';
import { estimateTextTokens } from '@orchestration/RequestContextPreflight';
import type { OpenRouterMessage } from '@providers/OpenRouterChatContracts';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { CadenceService } from '@services/measurement/CadenceService';
import { workshopCadenceRows } from '@services/measurement/WorkshopMeasureCadenceRows';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { createCadenceDictionaryLoader } from '@/tools/measure/cadence/CadenceDictionary';
import { scanCadenceSource, type CadenceSentence } from '@/tools/measure/cadence/scanCadenceSource';
import { projectWorkshopMeasureHost } from '../../../../infrastructure/api/services/measurement/projectWorkshopMeasureHost';
import { buildCadenceTestAsset } from '../../../../tools/measure/cadence/cadenceTestAsset';
import { measurePersona } from './workshopMeasurePersonaFixture';

function cadenceChapter() {
  const travelers = ['Alice', 'Mary', 'Martha', 'Ruth', 'Clara'];
  const landmarks = ['orchard', 'harbor', 'river', 'market', 'mill', 'garden', 'village'];
  const skies = ['silver', 'amber', 'gray', 'pink'];
  return Array.from({ length: 50 }, (_, index) => {
    const traveler = travelers[index % travelers.length];
    const landmark = landmarks[index % landmarks.length];
    const sky = skies[index % skies.length];
    return [
      `${traveler} put down the lamp.`,
      `${traveler} put down the key.`,
      `There was a turn in the road to the ${landmark} where the rain had washed the stones clean.`,
      'The last train swept past, sending sparks into the ditch and waking the dogs.',
      '“Must we wait until morning?”',
      'A child in a blue coat watched from the bridge and made no sound.',
      'Behind the glass, the old clock shivered; then its heavy hands began to move.',
      `Clouds crossed the ${sky} sky as the last streak of light left the water.`,
      'She waited… and heard the quick knock of a stick against the gate.',
      'It swung wide—once in each direction.',
      'Nobody remembered who had scratched the name on the brass plate: Quenzivar.'
    ].join(' ');
  }).join('\n\n');
}

/** Independent projections of the direct scan. These fit in a single row for each sentence in this chapter. */
function heavyPileups(sentence: CadenceSentence): number {
  return sentence.pileups.filter(boundary => boundary.consonants >= 5).length;
}

function expectedSummary(scan: readonly CadenceSentence[]) {
  const breaths = scan.flatMap(sentence => sentence.breaths.map(breath => breath.syllables)).sort((a, b) => a - b);
  const median = (breaths[Math.floor((breaths.length - 1) / 2)] + breaths[Math.floor(breaths.length / 2)]) / 2;
  const terminals = (['stressed', 'weak', 'unknown', 'none'] as const)
    .map(ending => `${ending} ${scan.filter(s => s.terminal === ending).length}`).join(', ');
  const syllables = scan.reduce((total, sentence) => total + sentence.syllables, 0);
  const twins = scan.filter(sentence => sentence.twin).length;
  const sags = scan.flatMap(sentence => sentence.sags).length;
  const pileups = scan.flatMap(sentence => sentence.pileups).length;
  const heavy = scan.reduce((count, sentence) => count + heavyPileups(sentence), 0);
  const flags = scan.filter(sentence => sentence.twin || sentence.sags.length || heavyPileups(sentence));
  return [
    `F1 · sentences ${scan.length} · syllables ${syllables} · twins ${twins} · sags ${sags} · terminal ${terminals}` +
      ` · breaths ${breaths.length} · median breath ${median} syllables · longest breath ${breaths.at(-1)} syllables · pileups ${pileups} (5+ consonants: ${heavy})`,
    ...flags.map(s => `${s.id} · twin ${s.twin ?? 'none'} · sags ${s.sags.length} · 5+ consonant pileups ${heavyPileups(s)}`)
  ];
}

const views = ['summary', 'sentences', 'words'] as const;
type View = typeof views[number];
const selected = ['F1:S2', 'F1:S4', 'F1:S11'];

function request(view: View) {
  const scope = '<path group="chapters">one.md</path>';
  // Omit the view deliberately for the production default.
  const fields = view === 'sentences' ? '' : `<view>${view}</view>`;
  const ids = view === 'words' ? selected.map(id => `<sentence>${id}</sentence>`).join('') : '';
  return `<prose-minion-tool-call name="measure.cadence">${scope}${fields}${ids}</prose-minion-tool-call>`;
}

it('reads the summary, every sentence and three detailed readings of a 6,000-word chapter in one 200k Workshop turn', async () => {
  const chapter = cadenceChapter();
  expect(chapter.trim().split(/\s+/)).toHaveLength(6000);
  expect(Buffer.byteLength(chapter)).toBe(32511);
  const table = await buildCadenceTestAsset();
  const dictionary = await createCadenceDictionaryLoader(async () => table)();
  const direct = scanCadenceSource(chapter, 1, dictionary, new Map());
  expect(direct).toHaveLength(550);
  const cadence = new CadenceService(async () => table, () => ({}));
  const scan = jest.spyOn(cadence, 'scan');
  const host = projectWorkshopMeasureHost(cadence);
  host.readFile.mockResolvedValue(Buffer.from(chapter));
  const { capability, run, session, log } = measurePersona();
  run.mockImplementation(host.measures.run.bind(host.measures));
  const reads = jest.spyOn(capability, 'prepareEvidence');
  const deliveries: { view: View; frame: string }[] = [];
  let index = 0;
  const createChatCompletion = jest.fn(async (messages: OpenRouterMessage[]) => {
    const frame = messages[messages.length - 1].content;
    deliveries.push({ view: views[index], frame });
    const hint = /&lt;prose-minion-tool-call name="measure.cadence"&gt;&lt;cursor&gt;[^&]+&lt;\/cursor&gt;&lt;\/prose-minion-tool-call&gt;/.exec(frame);
    if (hint) {
      // If the continuation reads new text, the chapter's IDs and measurements will no longer agree.
      host.readFile.mockResolvedValue(Buffer.from('A changed manuscript.'));
      return { content: hint[0].replace(/&lt;/g, '<').replace(/&gt;/g, '>') };
    }
    index++;
    host.readFile.mockResolvedValue(Buffer.from(chapter));
    return { content: index < views.length ? request(views[index]) : 'Finished all three readings.' };
  }).mockResolvedValueOnce({ content: request('summary') });
  const model = jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(200_000);
  const engine = new AgentRunEngine({ createChatCompletion } as never, new ConversationManager(), undefined, log);
  try {
    const result = await engine.runInitial({ toolName: 'host', systemMessage: 'Workshop', userMessage: 'Study the cadence of this chapter.',
      policy: AGENT_RUN_POLICIES.workshopHost, capability });
    expect(result.content).toBe('Finished all three readings.');
    const cards = session.readRoomLedger().filter(turn => turn.capability);
    expect(cards).toHaveLength(deliveries.length);
    expect(reads).toHaveBeenCalledTimes(deliveries.length);
    expect(deliveries.length).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopCapability.callsPerTurn);
    const expected: Record<View, string[]> = {
      summary: expectedSummary(direct),
      sentences: direct.map(s => `${s.id} · syllables ${s.syllables} · terminal ${s.terminal} · twin ${s.twin ?? 'none'}` +
        ` · sags ${s.sags.length} · breaths ${s.breaths.length} · pileups ${s.pileups.length} · stress: ${s.stress}`),
      words: workshopCadenceRows(chapter, direct.filter(sentence => selected.includes(sentence.id)))
    };
    const rowsByView: Record<View, string[]> = { summary: [], sentences: [], words: [] };
    for (const [i, { view, frame }] of deliveries.entries()) {
      const win = reads.mock.calls[i][1]!;
      expect(win.contextLength).toBe(200_000);
      expect(estimateTextTokens(frame)).toBeLessThanOrEqual(Math.floor(win.freeInputTokens / 2));
      const card = cards[i];
      const page = card.content.split('\n').filter(line => /^F\d+(?::S\d+)? ·/.test(line));
      const total = 1 + expected[view].length;
      const offset = rowsByView[view].length;
      expect(card.content).toContain(`Rows ${offset + 1}–${offset + page.length} of ${total}.`);
      expect(card.capability).toMatchObject({ operation: 'measure.cadence',
        status: offset + page.length === total ? 'success' : 'partial', metadata: { shown: page.length, rows: total } });
      expect(page.length).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopMeasure.rows);
      rowsByView[view].push(...page);
    }
    for (const view of views) {
      expect(rowsByView[view]).toEqual(['F1 · "one.md"', ...expected[view]]);
    }
    const pageSizes = views.map(view => cards.filter((_, i) => deliveries[i].view === view)
      .map(card => card.capability!.metadata!.shown));
    expect(rowsByView.summary.filter(row => /^F1:S/.test(row))).toHaveLength(350);
    expect(pageSizes).toEqual([[200, 152], [200, 200, 151], [58]]);
    expect(host.readFile).toHaveBeenCalledTimes(3);
    expect(scan).toHaveBeenCalledTimes(3);
    expect(run).toHaveBeenCalledTimes(3);
    expect(createChatCompletion).toHaveBeenCalledTimes(1 + deliveries.length);
    expect(result.inferenceCalls?.map(call => call.purpose)).toEqual(['reply', ...deliveries.map(() => 'capability-follow-up')]);
    const logText = JSON.stringify([log.appendLine.mock.calls, host.logs.appendLine.mock.calls]);
    for (const privateText of ['one.md', 'Quenzivar', 'A changed manuscript', 'the brass plate', host.secretRoot]) {
      expect(logText).not.toContain(privateText);
    }
  } finally {
    engine.dispose();
    model.mockRestore();
  }
}, 30_000);
