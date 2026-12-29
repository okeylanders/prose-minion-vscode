import * as fs from 'fs';
import * as path from 'path';
import { WORKSHOP_RAIL_TABS } from '@hooks/domain/workshop/controllers/useWorkshopRailTabs';
import { WORKSHOP_CONVERSATION_SETTINGS_TABS } from '@components/workshop/settings/workshopConversationSettingsTabs';
import { WorkshopHelpCapability } from '@/application/services/workshop/help/WorkshopHelpCapability';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { CADENCE_PRONUNCIATION_LIMITS } from '@shared/constants/cadencePronunciationLimits';
import { MODEL_SCOPE_FOLLOWS } from '@messages/configuration';
import { searchWorkshopHelp } from '@/application/services/workshop/help/WorkshopHelpReference';
import { parseWorkshopHelpChangelog } from '@/application/services/workshop/help/WorkshopHelpChangelog';
import {
  bundledHelpReference,
  changelogPath,
  helpDirectory
} from '@/__tests__/application/services/workshop/help/bundledHelpReference';

const appDirectory = path.resolve(helpDirectory, '../../../../apps/vscode-extension');
interface Manifest {
  version: string;
  contributes: {
    commands: Array<{ command: string }>;
    configuration: { properties: Record<string, unknown> };
  };
}

const manifest: Manifest = JSON.parse(fs.readFileSync(path.join(appDirectory, 'package.json'), 'utf8'));
const { generateHelpTables } = require(path.join(appDirectory, 'scripts/generate-help-tables.js')) as {
  generateHelpTables(input: Manifest, overview: string): Record<string, string>;
};
const helpFile = (name: string): string => fs.readFileSync(path.join(helpDirectory, name), 'utf8');

describe('bundled product help', () => {
  it('ships the current version and the exact tables regenerated from the manifest', () => {
    const generated = generateHelpTables(manifest, helpFile('overview.md'));
    for (const [file, contents] of Object.entries(generated)) {
      expect(helpFile(file)).toBe(contents);
    }
    expect(generated['overview.md'].split('\n')).toContain('Reference version: ' + manifest.version);
    for (const { command } of manifest.contributes.commands) {
      expect(generated['commands.md']).toContain('| ' + command + ' |');
    }
    for (const key of Object.keys(manifest.contributes.configuration.properties)) {
      expect(generated['settings.md']).toContain('| ' + key + ' |');
    }
  });

  it('assigns every command and setting to an existing hand-written section', async () => {
    const ownership: Record<string, string> = JSON.parse(helpFile('index.json'));
    const ids = [
      ...manifest.contributes.commands.map(entry => entry.command),
      ...Object.keys(manifest.contributes.configuration.properties)
    ];
    expect(Object.keys(ownership).sort()).toEqual(ids.sort());
    const index = (await bundledHelpReference({ appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() }).load())?.sections;
    expect(index).toBeDefined();
    for (const owner of Object.values(ownership)) {
      expect(owner).not.toMatch(/^(settings|commands)#/);
      expect(index?.get(owner)?.id).toBe(owner);
    }
  });

  it('finds the Workshop tab commands and closed-room recovery in the bundled help', async () => {
    const reference = await bundledHelpReference({ appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() }).load();
    if (!reference) throw new Error('Bundled Workshop help could not be loaded');

    for (const query of ['multiple Workshop tabs', 'new Workshop tab', 'reopen closed Workshop room']) {
      const { hits } = searchWorkshopHelp(reference.sections, query);
      expect(hits.map(hit => hit.id)).toContain('workshop#multiple-workshop-tabs');
    }
  });

  it('finds and reads Cadence and its project pronunciation instructions with the shipped settings and limits', async () => {
    const log = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
    const capability = new WorkshopHelpCapability(bundledHelpReference(log), log, new AbortController());
    const cadence = 'sidebar-tools#cadence';
    const pronunciations = 'workshop#project-pronunciations';
    const ownership = JSON.parse(helpFile('index.json'));
    expect(ownership['proseMinion.cadenceModel']).toBe(cadence);
    expect(ownership['proseMinion.cadence.pronunciations']).toBe(pronunciations);
    expect(manifest.contributes.configuration.properties['proseMinion.cadenceModel']).toMatchObject({ type: 'string', default: '' });
    expect(MODEL_SCOPE_FOLLOWS.cadence).toBe('assistant');

    const search = await capability.fulfill({ capability: 'help.search', query: 'Cadence' });
    expect(search.content).toContain(`- ${cadence} · Cadence`);
    const section = await capability.fulfill({ capability: 'help.read', sections: [cadence] });
    expect(section.status).toBe('success');
    for (const text of [
      `${PROMPT_BUDGETS.workshopMeasure.cadenceBytes / 1024} KiB`,
      `${PROMPT_BUDGETS.cadence.listen.passageWords.toLocaleString('en-US')} words`,
      `${CADENCE_PRONUNCIATION_LIMITS.entries} entries`, 'Same as Workshop', 'one paid call', 'Copy the measures as text',
      'Read from an earlier version of this text', 'workshop.md#project-pronunciations'
    ]) {
      expect(section.content).toContain(text);
    }

    expect(section.content).toMatch(/\*\*Measure\*\* and \*\*Rhythm reading\*\* sit side by side/);
    expect(section.content).toContain('Opening the quote is free.');
    expect(section.content).toMatch(/Press \*\*Start reading\*\*[^.]+one paid call/);
    expect(section.content).toContain('A completed reading opens **Analysis**.');
    expect(section.content).toMatch(/sentence chip[^.]+\*\*Measured\*\*[^.]+focus that sentence/);
    expect(section.content).toMatch(/claim tag[^.]+return to the claim in \*\*Analysis\*\*/);

    const entries = await capability.fulfill({ capability: 'help.read', sections: [pronunciations] });
    expect(entries.status).toBe('success');
    for (const text of ['D AY1 N AH0', '1 0 0', 'Pronunciations in this project',
      `${CADENCE_PRONUNCIATION_LIMITS.nameCharacters} characters`, `${CADENCE_PRONUNCIATION_LIMITS.phonemes} phonemes`]) {
      expect(entries.content).toContain(text);
    }
  });

  it('ships a changelog whose newest release is the manifest version and whose every part fits a help section', async () => {
    // The release-prep gate (ADR 2026-11-17, addendum 2026-12-10, C6): a long Added list fails here,
    // never by quietly leaving a release out of the personas' help.
    const document = fs.readFileSync(changelogPath, 'utf8');
    const newest = /^## \[(\d+\.\d+\.\d+[^\]]*)\]/m.exec(document)?.[1];
    expect(newest).toBe(manifest.version);
    const parsed = parseWorkshopHelpChangelog(document);
    expect(parsed.refused).toBe(0);
    expect(parsed.latest?.version).toBe(manifest.version);
    // One heading per release: a version written twice would be refused, never merged (PR #463 P3).
    const versions = [...document.matchAll(/^## \[(\d+\.\d+\.\d+[^\]]*)\]/gm)].map(match => match[1]);
    expect(new Set(versions).size).toBe(versions.length);
    const ids = parsed.sections.map(section => section.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const section of parsed.sections) {
      expect((`## ${section.heading}\n${section.body}`).length).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopHelp.sectionCharacters);
      expect(section.id.length).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopHelp.sectionIdCharacters);
    }
    const loaded = await bundledHelpReference({ appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() }).load();
    expect(loaded?.changelog).toEqual({ kind: 'loaded', latest: parsed.latest });
    for (const section of parsed.sections) {
      expect(loaded?.sections.get(section.id)?.body).toBe(section.body);
    }
  });

  it('names every Workshop rail and conversation settings tab as a control', () => {
    const workshop = helpFile('workshop.md');
    for (const tab of WORKSHOP_RAIL_TABS) {
      expect(workshop.toLowerCase()).toContain('**' + tab.toLowerCase() + '**');
    }
    for (const { label } of WORKSHOP_CONVERSATION_SETTINGS_TABS) {
      expect(workshop).toContain('**' + label + '**');
    }
  });
});
