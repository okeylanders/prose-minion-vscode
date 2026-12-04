/** Guard the four persona-facing numeric ceilings against prompt/validator drift. */
import * as fs from 'fs';
import * as path from 'path';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';

describe('persona analysis prompt ↔ validator budgets', () => {
  it('decodes the documented configured-file Scansion call as a catalog reference', () => {
    const prompt = fs.readFileSync(path.resolve(__dirname,
      '../../../resources/system-prompts/workshop-personas/analysis-capability.md'), 'utf8');
    const examples = Array.from(prompt.matchAll(/```xml\s*([\s\S]*?)```/g), match => match[1].trim());
    const example = examples.find(call => call.includes('<toolId>scansion</toolId>'));
    expect(example).toBeDefined();
    expect(new WorkshopCapabilityXmlCodec().inspect(example!)).toEqual({
      kind: 'request', request: { capability: 'analysis.run', toolId: 'scansion', excerpt: { mode: 'inherit' },
        path: { group: 'chapters', path: 'chapters/Alice.md' }, context: { mode: 'omit' } }
    });
  });

  it.each([
    ['excerpt', PROMPT_BUDGETS.personaExcerpt],
    ['context', PROMPT_BUDGETS.contextAttachments]
  ] as const)('quotes the current %s word and character ceilings', (slot, budget) => {
    const prompt = fs.readFileSync(path.resolve(__dirname,
      '../../../resources/system-prompts/workshop-personas/analysis-capability.md'), 'utf8');
    const match = new RegExp(`Persona-supplied ${slot} text may contain at most ([\\d,]+) words and ([\\d,]+) characters`).exec(prompt);
    expect(match).not.toBeNull();
    expect(Number(match![1].replace(/,/g, ''))).toBe(budget.words);
    expect(Number(match![2].replace(/,/g, ''))).toBe(budget.characters);
  });
});
