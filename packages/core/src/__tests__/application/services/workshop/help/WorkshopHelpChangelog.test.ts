import * as fs from 'fs';
import * as path from 'path';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { normalizeWorkshopText } from '@/application/services/workshop/WorkshopTextSearch';
import { WorkshopHelpCapability } from '@/application/services/workshop/help/WorkshopHelpCapability';
import {
  parseWorkshopHelpChangelog,
  WORKSHOP_HELP_CHANGELOG_AREA
} from '@/application/services/workshop/help/WorkshopHelpChangelog';
import {
  searchWorkshopHelp,
  WorkshopHelpReference,
  WORKSHOP_HELP_AREAS,
  type WorkshopHelpSection
} from '@/application/services/workshop/help/WorkshopHelpReference';
import { workshopHelpReadCall } from '@/application/services/workshop/help/WorkshopHelpRenderer';
import {
  bundledHelpReference,
  changelogPath,
  helpDirectory,
  helpVersion
} from '@/__tests__/application/services/workshop/help/bundledHelpReference';

const newLog = () => ({ appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() });
const logged = (log: ReturnType<typeof newLog>): string[] => log.appendLine.mock.calls.map(([line]) => String(line));
const turn = { signal: new AbortController().signal };
const realRead = (file: string) => fs.promises.readFile(file);
const codec = new WorkshopCapabilityXmlCodec();
const ALICE_CHANGELOG = '/alice/CHANGELOG.md';

/** A reference read from disk beside a changelog given as text, or one that throws. */
function referenceWith(changelog: string | Buffer | (() => never), log = newLog(), installed = '3.1.0') {
  const readFile = jest.fn(async (file: string) => {
    if (file !== ALICE_CHANGELOG) {
      return realRead(file);
    }
    return typeof changelog === 'function' ? changelog() : Buffer.from(changelog);
  });
  const reference = new WorkshopHelpReference({ readFile }, helpDirectory, installed, log, ALICE_CHANGELOG);
  return { reference, readFile, log, capability: new WorkshopHelpCapability(reference, log, turn) };
}

const aliceChangelog = [
  '# Changelog', '',
  '## [Unreleased]', '', '### Added', '', '- **The Looking-Glass.** Not yet.', '',
  '## [3.1.0] - 2026-12-01', '', '### Added', '', '- **The White Rabbit\'s watch** keeps time in every tab.', '',
  '### Upgrade notes', '', '- Your **Tea Party** settings carry over.', '',
  '## [3.0.0] - 2026-11-01', '', '### Fixed', '', '- The **Cheshire Cat** no longer fades mid-sentence.', '',
  '## Support & Feedback', '', 'Write to the Queen of Hearts.', ''
].join('\n');

describe('the changelog section rule', () => {
  it('reads one section per part of the shipped changelog, skipping Unreleased, and every id decodes', () => {
    const parsed = parseWorkshopHelpChangelog(fs.readFileSync(changelogPath, 'utf8'));
    const ids = parsed.sections.map(section => section.id);
    expect(parsed.refused).toBe(0);
    expect(ids).toEqual(expect.arrayContaining([
      'changelog#2-18-0-added', 'changelog#2-18-0-changed', 'changelog#2-18-0-fixed'
    ]));
    expect(ids.some(id => id.includes('unreleased'))).toBe(false);
    expect(new Set(ids).size).toBe(ids.length);
    const added = parsed.sections.find(section => section.id === 'changelog#2-18-0-added')!;
    expect(added.heading).toBe('2.18.0: Added');
    expect(added.body.split('\n')[0]).toBe('Prose Minion 2.18.0, released 2026-12-09.');
    expect(added.body).toContain('Find in chat');
    expect(added.body).not.toContain('### Changed');
    /* The newest release is the manifest's version (the release-prep gate), never a pinned one. */
    const manifestVersion: string = JSON.parse(
      fs.readFileSync(path.join(path.dirname(changelogPath), 'package.json'), 'utf8')
    ).version;
    const latestPrefix = `changelog#${manifestVersion.replace(/\./g, '-')}-`;
    expect(parsed.latest).toEqual({ version: manifestVersion, sectionIds: ids.filter(id => id.startsWith(latestPrefix)) });
    for (const section of parsed.sections) {
      expect(section.id.startsWith(WORKSHOP_HELP_CHANGELOG_AREA + '#')).toBe(true);
      expect((`## ${section.heading}\n${section.body}`).length).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopHelp.sectionCharacters);
      expect(codec.inspect(workshopHelpReadCall([section.id]))).toEqual({
        kind: 'request', request: { capability: 'help.read', sections: [section.id] }
      });
    }
  });

  it('slugs whatever part heading is there', () => {
    const parsed = parseWorkshopHelpChangelog(fs.readFileSync(changelogPath, 'utf8'));
    const ids = parsed.sections.map(section => section.id);
    for (const part of ['upgrade-notes', 'technical-details', 'security', 'removed', 'ui-ux-improvements']) {
      expect(ids.some(id => id.endsWith('-' + part))).toBe(true);
    }
  });

  it('ends a release at a heading that is not one, and keeps the date in the body', () => {
    const parsed = parseWorkshopHelpChangelog(aliceChangelog);
    expect(parsed.sections.map(section => section.id)).toEqual([
      'changelog#3-1-0-added', 'changelog#3-1-0-upgrade-notes', 'changelog#3-0-0-fixed'
    ]);
    expect(parsed.releases).toBe(2);
    expect(parsed.sections[2].body).toBe('Prose Minion 3.0.0, released 2026-11-01.\n\n- The **Cheshire Cat** no longer fades mid-sentence.');
    expect(parsed.latest).toEqual({ version: '3.1.0', sectionIds: ['changelog#3-1-0-added', 'changelog#3-1-0-upgrade-notes'] });
  });

  it('refuses a release whose part is too long, and only that release', () => {
    const long = '- ' + 'Alice grew taller. '.repeat(Math.ceil(PROMPT_BUDGETS.workshopHelp.sectionCharacters / 19));
    const parsed = parseWorkshopHelpChangelog(aliceChangelog.replace('- **The White Rabbit\'s watch** keeps time in every tab.', long));
    expect(parsed.refused).toBe(1);
    expect(parsed.sections.map(section => section.id)).toEqual(['changelog#3-0-0-fixed']);
    expect(parsed.latest?.version).toBe('3.0.0');
  });

  it('refuses a release heading repeated for one version, keeping the first, so Latest changes names only its notes', () => {
    const repeated = aliceChangelog.replace('## [3.0.0] - 2026-11-01',
      '## [3.1.0] - 2026-11-15\n\n### Added\n\n- The Mock Turtle\'s old song.\n\n## [3.0.0] - 2026-11-01');
    const parsed = parseWorkshopHelpChangelog(repeated);
    expect(parsed.refused).toBe(1);
    const ids = parsed.sections.map(section => section.id);
    expect(new Set(ids).size).toBe(ids.length);
    const added = parsed.sections.find(section => section.id === 'changelog#3-1-0-added')!;
    expect(added.body).toContain('White Rabbit');
    expect(added.body).not.toContain('Mock Turtle');
    expect(parsed.latest?.sectionIds).toEqual(['changelog#3-1-0-added', 'changelog#3-1-0-upgrade-notes']);
  });

  it.each([
    ['notes before its first part', '## [3.1.0] - 2026-12-01\n\nThe Duchess sneezed.\n\n### Added'],
    ['two parts with one slug', '## [3.1.0] - 2026-12-01\n\n### Fixed\n\n- Pepper.\n\n### Added'],
    ['no part at all', '## [3.1.0] - 2026-12-01\n\n## [3.0.9]\n\n### Added']
  ])('refuses a release with %s, and keeps the others', (name, replacement) => {
    const document = aliceChangelog.replace('## [3.1.0] - 2026-12-01\n\n### Added', replacement)
      .replace('### Upgrade notes', name === 'two parts with one slug' ? '### Fixed' : '### Upgrade notes');
    const parsed = parseWorkshopHelpChangelog(document);
    expect(parsed.refused).toBe(1);
    expect(parsed.sections.map(section => section.id)).toContain('changelog#3-0-0-fixed');
    expect(parsed.sections.some(section => section.id.startsWith('changelog#3-1-0-'))).toBe(false);
  });
});

describe('loading the changelog apart from the reference', () => {
  it('joins the index under its own area, never as a reference file, and names the newest release on every result', async () => {
    const { capability, reference, log } = referenceWith(aliceChangelog);
    expect(WORKSHOP_HELP_AREAS).not.toContain(WORKSHOP_HELP_CHANGELOG_AREA as never);
    const loaded = await reference.load();
    expect(loaded?.changelog).toEqual({
      kind: 'loaded', latest: { version: '3.1.0', sectionIds: ['changelog#3-1-0-added', 'changelog#3-1-0-upgrade-notes'] }
    });
    const read = await capability.fulfill({ capability: 'help.read', sections: ['changelog#3-1-0-added'] });
    expect(read.status).toBe('success');
    expect(read.content!.split('\n')[1]).toBe('Latest changes, version 3.1.0: changelog#3-1-0-added, changelog#3-1-0-upgrade-notes.');
    expect(read.content).toContain('White Rabbit');
    expect(logged(log)).toContain('[WorkshopHelpReference] changelog releases=2 sections=3 refused=0');
  });

  it('adds the version caveat when the newest release is not the installed version, and logs it once', async () => {
    const { capability, log } = referenceWith(aliceChangelog, newLog(), '3.2.0');
    await capability.fulfill({ capability: 'help.search', query: 'watch' });
    const search = await capability.fulfill({ capability: 'help.search', query: 'watch' });
    expect(search.content!.split('\n')[1]).toBe(
      'Latest changes, version 3.1.0: changelog#3-1-0-added, changelog#3-1-0-upgrade-notes. ' +
      'The installed version is 3.2.0; these versions differ.'
    );
    expect(logged(log).filter(line => line.includes('changelog version mismatch'))).toEqual([
      '[WorkshopHelpReference] changelog version mismatch latest=3.1.0 installed=3.2.0'
    ]);
  });

  it.each([
    ['missing', () => { throw new Error('ENOENT /private/alice/CHANGELOG.md'); }],
    ['not UTF-8', Buffer.from([0x23, 0x20, 0xff, 0xfe])],
    ['without a usable release', '# Changelog\n\n## [Unreleased]\n\n### Added\n\n- Soon.\n']
  ] as const)('keeps every reference section working when the changelog is %s', async (_case, changelog) => {
    const { capability, log } = referenceWith(changelog as string | Buffer | (() => never));
    const search = await capability.fulfill({ capability: 'help.search', query: 'pin a file' });
    const read = await capability.fulfill({ capability: 'help.read', sections: ['workshop#pinned-context'] });
    for (const result of [search, read]) {
      expect(result.status).toBe('success');
      expect(result.content!.split('\n')[1]).toBe('The changelog could not be read.');
    }
    expect(read.content).toContain('workshop#pinned-context');
    const lines = logged(log);
    expect(lines.filter(line => line.includes('changelog unavailable'))).toEqual(['[WorkshopHelpReference] changelog unavailable']);
    expect(lines.join('\n')).not.toMatch(/private|alice|ENOENT/i);
  });

  it('reads the changelog again after a failure, without reading the reference again', async () => {
    let fail = true;
    const { reference, readFile } = referenceWith(() => {
      if (fail) {
        throw new Error('busy');
      }
      return Buffer.from(aliceChangelog) as never;
    });
    expect((await reference.load())?.changelog).toEqual({ kind: 'unavailable' });
    fail = false;
    const loaded = await reference.load();
    expect(loaded?.changelog.kind).toBe('loaded');
    expect(loaded?.sections.has('changelog#3-0-0-fixed')).toBe(true);
    expect(await reference.load()).toBe(loaded);
    const reads = readFile.mock.calls.map(([file]) => file);
    expect(reads.filter(file => file === ALICE_CHANGELOG)).toHaveLength(2);
    expect(reads.filter(file => file !== ALICE_CHANGELOG)).toHaveLength(WORKSHOP_HELP_AREAS.length);
  });

  it('gives a host that passes no changelog no area and no line', async () => {
    const log = newLog();
    const reference = new WorkshopHelpReference({ readFile: realRead }, helpDirectory, helpVersion, log);
    const loaded = await reference.load();
    expect(loaded?.changelog).toEqual({ kind: 'none' });
    expect([...loaded!.sections.keys()].some(id => id.startsWith('changelog#'))).toBe(false);
    const search = await new WorkshopHelpCapability(reference, log, turn).fulfill({ capability: 'help.search', query: 'pin a file' });
    expect(search.content!.split('\n')[1]).toMatch(/^- /);
    expect(logged(log).join('\n')).not.toContain('changelog');
  });
});

describe('ranking reference sections and release notes', () => {
  const section = (id: string, heading: string, body: string): WorkshopHelpSection =>
    ({ id, heading, body, searchText: normalizeWorkshopText(heading + '\n' + body) });

  it('puts the how-to section first on an equal match, whatever the index order', () => {
    const index = new Map([
      ['changelog#3-1-0-added', section('changelog#3-1-0-added', '3.1.0: Added', 'Pin the Rabbit hole to every room.')],
      ['workshop#rabbit-hole', section('workshop#rabbit-hole', 'Rabbit hole', 'Pin the Rabbit hole to every room.')]
    ]);
    expect(searchWorkshopHelp(index, 'pin rabbit hole').hits.map(hit => hit.id)).toEqual([
      'workshop#rabbit-hole', 'changelog#3-1-0-added'
    ]);
  });

  it('still ranks release notes first when they match more of the query', () => {
    const index = new Map([
      ['workshop#rabbit-hole', section('workshop#rabbit-hole', 'Rabbit hole', 'Pin the hole to every room.')],
      ['changelog#3-1-0-added', section('changelog#3-1-0-added', '3.1.0: Added', 'Pin the Rabbit hole to every room in 3.1.0.')]
    ]);
    const { hits } = searchWorkshopHelp(index, 'rabbit hole tea');
    expect(hits[0].id).toBe('workshop#rabbit-hole');
    expect(searchWorkshopHelp(index, 'pin rabbit 3.1.0').hits.map(hit => hit.id)[0]).toBe('changelog#3-1-0-added');
  });

  it('answers a how-to question from the reference and finds a feature\'s release by its name', async () => {
    const loaded = await bundledHelpReference(newLog()).load();
    expect(loaded?.changelog.kind).toBe('loaded');
    expect(searchWorkshopHelp(loaded!.sections, 'pin a file').hits[0].id.startsWith('changelog#')).toBe(false);
    expect(searchWorkshopHelp(loaded!.sections, 'Find in chat').hits.map(hit => hit.id))
      .toContain('changelog#2-18-0-added');
  });

  it('reaches every changelog section through its own heading', async () => {
    const sections = (await bundledHelpReference(newLog()).load())!.sections;
    for (const entry of sections.values()) {
      if (entry.id.startsWith('changelog#')) {
        expect(searchWorkshopHelp(sections, entry.heading).hits[0].id).toBe(entry.id);
      }
    }
  });

  it('logs counts and section ids only, never the query', async () => {
    const log = newLog();
    const capability = new WorkshopHelpCapability(bundledHelpReference(log), log, turn);
    await capability.fulfill({ capability: 'help.search', query: 'Cheshire looking glass Cadence' });
    const lines = logged(log).join('\n');
    expect(lines).toMatch(/changelog releases=\d+ sections=\d+ refused=0/);
    expect(lines).not.toMatch(/cheshire|looking|glass|cadence/i);
  });
});
