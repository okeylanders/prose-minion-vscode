import { cadenceListenSentence } from '@/application/services/cadence/cadenceListenSentence';
import type { CadenceSnapshotRecord } from '@/application/services/cadence/CadenceSnapshots';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { PromptLoader } from '@/tools/shared/prompts';

const asks = ['claimSentences', 'momentWords', 'whoWords', 'readingWords', 'suggestionWords', 'lineWords', 'sectionWords'] as const;

export async function loadCadenceListenPrompt(loader: Pick<PromptLoader, 'loadPrompts'>): Promise<string> {
  let system = await loader.loadPrompts(['cadence-listen/00-cadence-listen.md', 'cadence-listen/10-example.md']);
  for (const name of asks) {
    system = system.split('{{cadence.listen.' + name + '}}').join(String(PROMPT_BUDGETS.cadence.listen[name]));
  }
  if (system.includes('{{')) { throw new Error('Unresolved Cadence prompt placeholder'); }
  return system;
}

export function buildCadenceListenRequest(record: Pick<CadenceSnapshotRecord, 'text' | 'sentences'>): string {
  const header = '{"task":"cadence-listen","passage":' + JSON.stringify(record.text) + ',"sentences":[';
  return [header, record.sentences.map(sentence => JSON.stringify(cadenceListenSentence(sentence))).join(',\n'), ']}'].join('\n');
}
