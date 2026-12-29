/**
 * App-shell architecture witnesses (ADR 2026-06-18 composition root, ADR
 * 2026-07-03 Workshop panel).
 *
 * These live app-side — next to the adapter source they verify — so core's
 * boundary suite never reads across the monorepo split (PR #66 review,
 * Marcus). Same scan idiom as core's boundaries.test.ts: fs + regex +
 * empty-offenders-list. Pure file-content witnesses; no vscode API touched.
 */

// The whole core barrel cannot load under jest (an ESM dependency), so the
// runtime values these witnesses use are required from their modules.
/* eslint-disable @typescript-eslint/naming-convention -- the mocked barrel's export names. */
jest.mock('@prose-minion/core', () => ({
  CRAFT_FLAG_CATEGORIES: jest.requireActual('@/domain/models/CraftFlag').CRAFT_FLAG_CATEGORIES,
  CRAFT_FLAGS_REASONING_LEVELS: jest.requireActual('@/domain/models/ReasoningLevel').CRAFT_FLAGS_REASONING_LEVELS,
  DRAFT_EDIT_LANGUAGE_IDS: jest.requireActual('@/domain/models/DraftEdit').DRAFT_EDIT_LANGUAGE_IDS,
  PROOFREAD_SPELLING_CONVENTIONS: jest.requireActual('@/domain/models/DraftEdit').PROOFREAD_SPELLING_CONVENTIONS,
  DRAFT_EDIT_PASS_POLICIES: jest.requireActual('@/domain/models/DraftEdit').DRAFT_EDIT_PASS_POLICIES,
  REASONING_LEVELS: jest.requireActual('@/domain/models/ReasoningLevel').REASONING_LEVELS,
  describeDraftEditOutcome: jest.requireActual('@/application/services/draftEdit/draftEditSummary').describeDraftEditOutcome
}));
/* eslint-enable @typescript-eslint/naming-convention */

import * as fs from 'fs';
import * as path from 'path';
import { LIGHTBOX_FILE_LANGUAGE_IDS } from '@app/application/commands/openFileInLightbox';
import {
  CRAFT_FLAG_CATEGORIES,
  CRAFT_FLAGS_REASONING_LEVELS,
  DRAFT_EDIT_LANGUAGE_IDS,
  DRAFT_EDIT_PASS_POLICIES,
  PROOFREAD_SPELLING_CONVENTIONS,
  REASONING_LEVELS
} from '@prose-minion/core';
import {
  PROOFREAD_CLEAR_COMMAND,
  PROOFREAD_DISMISS_COMMAND,
  PROOFREAD_FIX_ALL_COMMAND,
  PROOFREAD_FIX_COMMAND,
  PROOFREAD_FLAG_COMMAND,
  PROOFREAD_REPLACE_COMMAND
} from '@app/application/commands/proofreadCommands';
import {
  CRAFT_FLAGS_CLEAR_COMMAND,
  CRAFT_FLAGS_COMMAND,
  CRAFT_FLAGS_DISMISS_COMMAND
} from '@app/application/commands/craftFlagsCommands';

// __dirname = apps/vscode-extension/src/__tests__/architecture -> app src root.
const APP_SRC_ROOT = path.resolve(__dirname, '..', '..');
const PROVIDERS_ROOT = path.join(APP_SRC_ROOT, 'application', 'providers');
const EXTENSION_ENTRY = path.join(APP_SRC_ROOT, 'extension.ts');
const EXTENSION_MANIFEST = path.resolve(APP_SRC_ROOT, '..', 'package.json');

/** The parts of the extension manifest these witnesses read. */
interface ExtensionManifest {
  activationEvents?: string[];
  contributes: {
    commands: Array<{ command: string; title: string; category?: string; icon?: string }>;
    submenus?: Array<{ id: string; label: string }>;
    /** A menu entry names a command, or a submenu (whose items are the menu of that id). */
    menus: Record<string, Array<{ command?: string; submenu?: string; when?: string; group?: string }>>;
  };
}

const readManifest = (): ExtensionManifest =>
  JSON.parse(fs.readFileSync(EXTENSION_MANIFEST, 'utf8')) as ExtensionManifest;

/** The editor context menu's Prose Minion submenu (Draft Edit Slice 3): its items are the menu of this id. */
const EDITOR_CONTEXT_SUBMENU = 'prose-minion.editorContext';

/** Each command as the Command Palette names it: "category: title". */
const paletteCommands = (manifest: ExtensionManifest) => manifest.contributes.commands.map(({ category, title, ...rest }) =>
  ({ ...rest, title: category ? `${category}: ${title}` : title }));

/**
 * Providers assemble nothing: every service arrives via the CoreServices
 * bundle built in extension.ts. `new MessageHandler` is the ONE sanctioned
 * construction — the per-webview message seam. This is a suffix-convention
 * net (it catches service-shaped class names, not arbitrary classes): Handler
 * IS in the net, so a `new WorkshopRoomHandler(...)` inside a provider
 * fails here rather than slipping through (PR #66 review, Cal).
 */
const FORBIDDEN_SERVICE_CONSTRUCTION = new RegExp(
  String.raw`\bnew\s+(?!MessageHandler\b)[A-Z]\w*(?:Service|Manager|Client|Resolver|Repository|Provider|Orchestrator|Handler|Adapter|Cache|Gateway|Factory)\b`
);

function collectSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      // Skip ANY __tests__ dir in the walk so a future colocated fixture
      // (e.g. a FakeSomethingService test double) can't trip the witness.
      if (entry.name === '__tests__') {
        continue;
      }
      collectSourceFiles(full, acc);
    } else if (entry.isFile() && /\.tsx?$/.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

describe('app-shell provider assembly', () => {
  it('webview providers construct no services — CoreServices is injected, MessageHandler is the only sanctioned new', () => {
    const offenders = collectSourceFiles(PROVIDERS_ROOT)
      .filter((file) => FORBIDDEN_SERVICE_CONSTRUCTION.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(APP_SRC_ROOT, file));

    expect(offenders).toEqual([]);
  });

  it('lets only the surfaces with a player load kept audio, from one folder in the extension’s own storage (ADR 2026-12-29 D7)', () => {
    const roots = collectSourceFiles(PROVIDERS_ROOT)
      .flatMap((file) => [...fs.readFileSync(file, 'utf8').matchAll(/localResourceRoots: (.+?)(?:, retain|\s*[,}]?\s*[};]*\n)/g)]
        .map((match) => `${path.basename(file)}: ${match[1].trim()}`));
    expect([...new Set(roots)].sort()).toEqual([
      'LightboxPanelProvider.ts: [this.extensionUri]',
      'ProseToolsViewProvider.ts: webviewAudioRoots(this.extensionUri, this.audioFolder)',
      'WorkshopPanelProvider.ts: webviewAudioRoots(this.extensionUri, this.audioFolder)',
      'WorkshopPanelTab.ts: readonly vscode.Uri[] = [extensionUri]'
    ]);
    expect(fs.readFileSync(EXTENSION_ENTRY, 'utf8')).toContain(
      "const audioFolder = vscode.Uri.joinPath(context.storageUri ?? context.globalStorageUri, 'read-aloud');");
  });

  it('binds the Workshop handler to services acquired for its attached room', () => {
    const source = fs.readFileSync(path.join(PROVIDERS_ROOT, 'WorkshopPanelProvider.ts'), 'utf8');
    expect(source).toContain([
      "const { services, ready } = opening?.purpose === 'branch'",
      '      ? opening.acquired',
      '      : this.rooms.acquire(roomId);'
    ].join('\n'));
    expect(source.match(/\bthis\.rooms\.acquire\(/g)).toHaveLength(1);
    expect(source).toMatch(/new WorkshopPanelTab\(\s*roomId, panel, this\.extensionUri, services, ready/);
    const extension = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    expect(extension).toMatch(/new WorkshopPanelProvider\(\s*context\.extensionUri,\s*workshopRooms,/);
  });

  it('acquires the reserved Branch room once before creating its panel and passes that acquisition to the tab', () => {
    // docs/adr/2026-11-25-workshop-tabs.md D8. The failure and reopen cases live in workshopTabs.integration.test.ts.
    const source = fs.readFileSync(path.join(PROVIDERS_ROOT, 'WorkshopPanelProvider.ts'), 'utf8');
    expect(source).toMatch(/await openWorkshopBranch\(this\.rooms, destinationId, checkpoint, drafts,\s*opening => this\.createPanel\(destinationId, opening, column\), \(\) => this\.tabs\.get\(destinationId\)\)/);
    const branch = fs.readFileSync(path.join(PROVIDERS_ROOT, 'openWorkshopBranch.ts'), 'utf8');
    const acquire = branch.indexOf('const acquired = rooms.acquire(roomId, checkpoint);');
    const create = branch.indexOf("const tab = create({ purpose: 'branch', checkpoint, acquired });");
    expect(branch.match(/\brooms\.acquire\(/g)).toHaveLength(1);
    expect(branch.match(/\bcreate\(/g)).toHaveLength(1);
    expect(acquire).toBeGreaterThan(-1);
    expect(create).toBeGreaterThan(acquire);
    expect(branch.indexOf('await tab.ready;')).toBeGreaterThan(create);
    expect(branch).toContain('await rooms.release(roomId)');
  });

  it('WorkshopPanelProvider seeds excerpts through the webview workshop source convention', () => {
    const providerSource = fs.readFileSync(
      path.join(PROVIDERS_ROOT, 'WorkshopPanelTab.ts'),
      'utf8'
    );

    expect(providerSource).toContain("source: 'webview.workshop'");
    expect(providerSource).not.toContain('extension.command.workshop_selection');
  });

  it('routes the Workshop API-key CTA through the existing settings-overlay command', () => {
    const providerSource = fs.readFileSync(
      path.join(PROVIDERS_ROOT, 'WorkshopPanelTab.ts'),
      'utf8'
    );
    const extensionSource = fs.readFileSync(EXTENSION_ENTRY, 'utf8');

    expect(providerSource).toMatch(
      /new MessageHandler\([\s\S]*?this\.outputChannel,\s*this\.uiActions\s*\)/
    );
    expect(extensionSource).toMatch(
      /openAssistantSettings:[\s\S]*?executeCommand\('prose-minion\.openSettingsOverlay'\)/
    );
  });

  it('restores the historical and current Workshop editor types through the normal attachment path', () => {
    const providerSource = fs.readFileSync(path.join(PROVIDERS_ROOT, 'WorkshopPanelProvider.ts'), 'utf8');
    expect(providerSource).toContain('implements vscode.Disposable, vscode.WebviewPanelSerializer');
    expect(providerSource).toContain('return this.attachPanel(panel, roomId, panel.active).ready');
    expect(providerSource).toContain('return this.attachPanel(panel, roomId, true, opening)');

    // VS Code may activate the extension from any of these saved editor types.
    // The activation integration test checks which provider actually receives each registration.
    const manifest = JSON.parse(fs.readFileSync(EXTENSION_MANIFEST, 'utf8')) as { activationEvents: string[] };
    expect(manifest.activationEvents.filter(event => event.startsWith('onWebviewPanel:')).sort()).toEqual([
      'onWebviewPanel:prose-minion.lightbox',
      'onWebviewPanel:prose-minion.workshop',
      'onWebviewPanel:prose-minion.workshop.primary',
      'onWebviewPanel:prose-minion.workshop.tab'
    ]);
  });

  it('authorizes the file-edit excerpt through a counts-only catalog, so the write path logs no path (ADR 2026-11-05 D13; PR #229 N-01)', () => {
    const extensionSource = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    expect(extensionSource).toMatch(
      /workshopExcerptFileEditDocument\(\s*workshopSessionService,\s*new WorkshopContextIntakeService\(\s*contextResourceResolver\.countsOnly\(\),/
    );
  });

  it('LightboxPanelProvider is wired from the composition root with window services (ADR 2026-10-19 D1)', () => {
    const providerSource = fs.readFileSync(path.join(PROVIDERS_ROOT, 'LightboxPanelProvider.ts'), 'utf8');
    expect(providerSource).toMatch(/coreServices:\s*WindowServices/);
    expect(providerSource).toMatch(
      /new MessageHandler\(\s*this\.coreServices,[\s\S]*?this\.outputChannel,\s*this\.uiActions\s*\)/
    );

    const extensionSource = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    const start = extensionSource.indexOf('new LightboxPanelProvider(');
    expect(start).toBeGreaterThan(-1);
    const end = extensionSource.indexOf(');', start);
    expect(extensionSource.slice(start, end)).toContain('windowServices');
    // The board service is built here, once, and carried in the bundle.
    expect(extensionSource.match(/new LightboxService\(/g)).toHaveLength(1);
    expect(extensionSource).toMatch(/const windowServices: WindowServices = \{[\s\S]*?\blightboxService\b[\s\S]*?\};/);
  });

  it('builds the Lightbox\'s own model engine only here, through the one AI resource manager (Slice 4L)', () => {
    const extensionSource = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    // One manager builds every scope's engine and client, the Lightbox's included, and rides in the bundle.
    expect(extensionSource.match(/\bnew\s+AIResourceManager\s*\(/g)).toHaveLength(1);
    expect(extensionSource).toMatch(/const windowServices: WindowServices = \{[\s\S]*?\baiResourceManager,[\s\S]*?\};/);
    // The Lightbox's runner reads its engine from that manager.
    const start = extensionSource.indexOf('new LightboxReadingRunner(');
    expect(start).toBeGreaterThan(-1);
    expect(extensionSource.slice(start, extensionSource.indexOf(');', start)))
      .toMatch(/^new LightboxReadingRunner\(\s*aiResourceManager,/);
    // No app module builds an engine, a client or a second manager of its own.
    const offenders = collectSourceFiles(APP_SRC_ROOT)
      .filter((file) => /\bnew\s+(?:AgentRunEngine|OpenRouterClient)\s*\(/.test(fs.readFileSync(file, 'utf8')) ||
        (file !== EXTENSION_ENTRY && /\bnew\s+AIResourceManager\s*\(/.test(fs.readFileSync(file, 'utf8'))))
      .map((file) => path.relative(APP_SRC_ROOT, file));
    expect(offenders).toEqual([]);
  });

  it('declares the Lightbox model setting, unset by default so the Lightbox follows the Workshop (Slice 4L)', () => {
    const manifest = JSON.parse(fs.readFileSync(EXTENSION_MANIFEST, 'utf8')) as {
      contributes: { configuration: { properties: Record<string, { type?: string; default?: unknown; markdownDescription?: string }> } };
    };
    const setting = manifest.contributes.configuration.properties['proseMinion.lightboxModel'];
    expect(setting).toMatchObject({ type: 'string', default: '' });
    expect(setting.markdownDescription).toMatch(/Leave empty to use the same model as the Workshop/);
  });

  it('registers one Lightbox panel serializer that reuses the normal attachment path', () => {
    const providerSource = fs.readFileSync(path.join(PROVIDERS_ROOT, 'LightboxPanelProvider.ts'), 'utf8');
    const extensionSource = fs.readFileSync(EXTENSION_ENTRY, 'utf8');

    expect(providerSource).toContain("public static readonly viewType = 'prose-minion.lightbox';");
    expect(providerSource).toContain('implements vscode.Disposable, vscode.WebviewPanelSerializer');
    expect(providerSource).toContain('retainContextWhenHidden: true');
    expect(providerSource).toMatch(/deserializeWebviewPanel\([\s\S]*?this\.attachPanel\(panel,\s*'restored'\)/);
    expect(providerSource).toMatch(/openOrReveal\(\)[\s\S]*?this\.attachPanel\(panel,\s*'opened'\)/);
    // Serializer state is not a second board store (D12).
    expect(providerSource).toContain('_state: unknown');
    expect(providerSource).not.toMatch(/_state\.\w+/);
    expect(extensionSource).toMatch(
      /registerWebviewPanelSerializer\(\s*LightboxPanelProvider\.viewType,\s*lightboxPanelProvider\s*\)/
    );
  });

  it('seeds Lightbox sources through the panel\'s own handler, under the ticket the command took (PR #152 F-01)', () => {
    const providerSource = fs.readFileSync(path.join(PROVIDERS_ROOT, 'LightboxPanelProvider.ts'), 'utf8');
    const seed = providerSource.slice(providerSource.indexOf('public seedSource('));
    // An overtaken ticket opens nothing; a current one reveals the tab, then boards under that ticket.
    expect(seed).toMatch(
      /if \(!this\.coreServices\.lightboxService\.isCurrentRequest\(ticket\)\) \{\s*return false;\s*\}\s*this\.openOrReveal\(\);\s*void this\.messageHandler\?\.seedLightboxSource\(payload, ticket\);/
    );
    // The ticket never travels in a message a webview could also send.
    expect(seed).not.toMatch(/LIGHTBOX_SET_SOURCE|handleMessage\(/);
    // The Lightbox never reaches into the Workshop's session (D10).
    expect(providerSource).not.toMatch(/WORKSHOP_|workshopSessionService/);
  });

  it('carries a Lightbox handoff into the Workshop only through the Workshop panel\'s own handler (ADR 2026-10-19 D11)', () => {
    const providerSource = fs.readFileSync(path.join(PROVIDERS_ROOT, 'WorkshopPanelTab.ts'), 'utf8');
    for (const type of ['WORKSHOP_OPEN_LEXICAL_GRAVITY_BUILD', 'WORKSHOP_STAGE_LIGHTBOX_TILE']) {
      expect(providerSource).toContain(`type: MessageType.${type}`);
    }
    const extension = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    expect(extension).toContain('captureWorkshopHandoff: () => workshopPanelProvider?.captureLightboxTarget()');
    // The routed seed, its per-panel grant, receiver and focus races have behavior witnesses in
    // WorkshopPanelProviderBuildSeed and the three browser-side seed delivery integrations.
    // The Lightbox's own provider never names a Workshop route.
    const lightboxProvider = fs.readFileSync(path.join(PROVIDERS_ROOT, 'LightboxPanelProvider.ts'), 'utf8');
    expect(lightboxProvider).not.toMatch(/WORKSHOP_|seedLexicalGravityBuild/);
  });

  it('declares the Lightbox commands, context menu and activation events', () => {
    const manifest = readManifest();
    const extensionSource = fs.readFileSync(EXTENSION_ENTRY, 'utf8');

    expect(manifest.activationEvents).toEqual(expect.arrayContaining([
      'onWebviewPanel:prose-minion.lightbox',
      'onCommand:prose-minion.openLightbox',
      'onCommand:prose-minion.lightboxSelection',
      'onCommand:prose-minion.openFileInLightbox'
    ]));
    expect(paletteCommands(manifest)).toEqual(expect.arrayContaining([
      { command: 'prose-minion.openLightbox', title: 'Prose Minion: Open Lightbox' },
      { command: 'prose-minion.lightboxSelection', title: 'Prose Minion: Open Selection in Lightbox' },
      // The icon is what the editor title's navigation group draws: tiles on a board.
      { command: 'prose-minion.openFileInLightbox', title: 'Prose Minion: Open File in Lightbox', icon: '$(layout)' }
    ]));
    expect(manifest.contributes.menus[EDITOR_CONTEXT_SUBMENU]).toEqual(expect.arrayContaining([
      expect.objectContaining({ command: 'prose-minion.lightboxSelection', when: 'editorHasSelection' })
    ]));
    for (const command of ['prose-minion.openLightbox', 'prose-minion.lightboxSelection', 'prose-minion.openFileInLightbox']) {
      expect(extensionSource).toContain(`registerCommand('${command}'`);
    }
    expect(extensionSource).toMatch(/openLightbox: \(\) => lightboxPanelProvider\?\.openOrReveal\(\)/);
  });

  it('offers Open File in Lightbox on saved Markdown and plain-text files in the Explorer, editor title and editor context menus', () => {
    const { menus } = readManifest().contributes;
    const entries = (menu: string, command: string) => (menus[menu] ?? []).filter((entry) => entry.command === command);
    const OPEN_FILE = 'prose-minion.openFileInLightbox';

    // The Explorer and the editor title name the file's resource; the editor
    // context menu's Prose Minion submenu names the focused editor's language
    // (VS Code when-clause contexts). Folders, untitled buffers and non-disk
    // views get no entry.
    expect(entries('explorer/context', OPEN_FILE)).toEqual([{
      command: OPEN_FILE,
      group: 'prose-minion@1',
      when: '!explorerResourceIsFolder && resourceScheme == file && (resourceLangId == markdown || resourceLangId == plaintext)'
    }]);
    expect(entries('editor/title', OPEN_FILE)).toEqual([{
      command: OPEN_FILE,
      group: 'navigation',
      when: 'resourceScheme == file && (resourceLangId == markdown || resourceLangId == plaintext)'
    }]);
    // The Lightbox's slot in the editor menu: the selection entry with a
    // selection, the file entry without one. They never show together.
    expect(entries(EDITOR_CONTEXT_SUBMENU, OPEN_FILE)).toEqual([{
      command: OPEN_FILE,
      group: '2_open@3',
      when: '!editorHasSelection && resourceScheme == file && (editorLangId == markdown || editorLangId == plaintext)'
    }]);
    expect(entries(EDITOR_CONTEXT_SUBMENU, 'prose-minion.lightboxSelection')).toEqual([{
      command: 'prose-minion.lightboxSelection',
      group: '2_open@3',
      when: 'editorHasSelection'
    }]);

    // The menus offer exactly the languages the command boards.
    for (const [menu, key] of [['explorer/context', 'resourceLangId'], ['editor/title', 'resourceLangId'], [EDITOR_CONTEXT_SUBMENU, 'editorLangId']]) {
      const when = entries(menu, OPEN_FILE)[0].when ?? '';
      expect(when.match(new RegExp(`${key} == (\\w+)`, 'g'))).toEqual(
        LIGHTBOX_FILE_LANGUAGE_IDS.map((languageId) => `${key} == ${languageId}`)
      );
    }

    // No commandPalette rule: the command works from the palette on the
    // active editor's file, and the project hides no command there.
    expect(menus.commandPalette).toBeUndefined();
  });

  it('routes a whole file, from a menu or from the selection command with nothing selected, through Open File in Lightbox', () => {
    const extensionSource = fs.readFileSync(EXTENSION_ENTRY, 'utf8');

    expect(extensionSource).toMatch(
      /const handleOpenFileInLightbox = \(target\?: unknown\) => openFileInLightbox\(target, openFileInLightboxHost\);/
    );
    // The launch takes the shared service's ticket and hands it to the panel with the payload (PR #152 F-01).
    expect(extensionSource).toMatch(/beginSourceRequest: \(\) => lightboxService\.beginSourceRequest\(\)/);
    expect(extensionSource).toMatch(
      /seedSource: \(payload, ticket\) => lightboxPanelProvider\?\.seedSource\(payload, ticket\) \?\? false/
    );
    const selection = extensionSource.slice(
      extensionSource.indexOf('const handleLightboxSelection = () => {'),
      extensionSource.indexOf('const handleWordLookupSelection')
    );
    expect(selection).toMatch(/if \(!text\) \{\s*void handleOpenFileInLightbox\(\);\s*return;\s*\}/);
    expect(selection).toMatch(/lightboxPanelProvider\?\.seedSource\(payload\)/);
    // Both commands reach the board only through the panel's seedSource.
    expect(extensionSource.match(/lightboxPanelProvider\?\.seedSource\(/g)).toHaveLength(2);
  });

  it('offers Proofread and Flag on Markdown and plain text in the editor context menu (Draft Edit Slice 1)', () => {
    const manifest = readManifest();
    const extensionSource = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    const entries = (manifest.contributes.menus[EDITOR_CONTEXT_SUBMENU] ?? [])
      .filter((entry) => entry.command === PROOFREAD_FLAG_COMMAND);

    // With or without a selection (a selection narrows the run), on unsaved buffers too.
    expect(entries).toEqual([{
      command: PROOFREAD_FLAG_COMMAND,
      group: '3_proofread@1',
      when: 'editorLangId == markdown || editorLangId == plaintext'
    }]);
    expect((entries[0].when ?? '').match(/editorLangId == (\w+)/g)).toEqual(
      DRAFT_EDIT_LANGUAGE_IDS.map((languageId) => `editorLangId == ${languageId}`)
    );
    expect(paletteCommands(manifest)).toEqual(expect.arrayContaining([
      { command: PROOFREAD_FLAG_COMMAND, title: 'Prose Minion: Proofread and Flag' },
      { command: PROOFREAD_CLEAR_COMMAND, title: 'Prose Minion: Clear Proofread Flags' }
    ]));
    // Dismiss is a code action's command: registered, never contributed, so the palette never lists it.
    expect(manifest.contributes.commands.map((entry) => entry.command)).not.toContain(PROOFREAD_DISMISS_COMMAND);
    for (const command of ['PROOFREAD_FLAG_COMMAND', 'PROOFREAD_CLEAR_COMMAND', 'PROOFREAD_DISMISS_COMMAND']) {
      expect(extensionSource).toContain(`registerCommand(${command},`);
    }
    // Both ports are the composition root's adapters, threaded through Platform.
    expect(extensionSource).toMatch(/const documentEditor = new VsCodeDocumentEditor\(outputChannel\);\s+context\.subscriptions\.push\(documentEditor\);/);
    expect(extensionSource).toMatch(/documents: documentEditor/);
    expect(extensionSource).toMatch(/annotations: issueAnnotator/);
  });

  it('offers Proofread and Fix wherever it offers Flag, and keeps the quick fixes out of the palette (Draft Edit Slice 2)', () => {
    const manifest = readManifest();
    const extensionSource = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    const menu = manifest.contributes.menus[EDITOR_CONTEXT_SUBMENU] ?? [];
    const flag = menu.find((entry) => entry.command === PROOFREAD_FLAG_COMMAND);

    expect(menu.filter((entry) => entry.command === PROOFREAD_FIX_COMMAND)).toEqual([{
      command: PROOFREAD_FIX_COMMAND,
      group: '3_proofread@2',
      when: flag?.when
    }]);
    expect(paletteCommands(manifest)).toEqual(expect.arrayContaining([
      { command: PROOFREAD_FIX_COMMAND, title: 'Prose Minion: Proofread and Fix' }
    ]));
    const contributed = manifest.contributes.commands.map((entry) => entry.command);
    for (const quickFix of [PROOFREAD_REPLACE_COMMAND, PROOFREAD_FIX_ALL_COMMAND]) {
      expect(contributed).not.toContain(quickFix);
    }
    for (const command of ['PROOFREAD_FIX_COMMAND', 'PROOFREAD_REPLACE_COMMAND', 'PROOFREAD_FIX_ALL_COMMAND']) {
      expect(extensionSource).toContain(`registerCommand(${command},`);
    }
    // The applier is the composition root's: the one door to the writer's document.
    expect(extensionSource).toMatch(/new DraftEditApplier\(platform\.documents\)/);
  });

  it('declares how Fix reviews its fixes, Refactor Preview by default, under the key the host reads (Draft Edit Slice 2)', () => {
    const manifest = JSON.parse(fs.readFileSync(EXTENSION_MANIFEST, 'utf8')) as {
      contributes: { configuration: { properties: Record<string, { type?: string; enum?: string[]; default?: unknown }> } };
    };
    expect(manifest.contributes.configuration.properties['proseMinion.proofread.fixReview'])
      .toMatchObject({ type: 'string', enum: ['preview', 'apply'], default: 'preview' });
    expect(fs.readFileSync(EXTENSION_ENTRY, 'utf8'))
      .toContain(`getConfiguration('proseMinion').get<string>('proofread.fixReview') === 'apply'`);
  });

  it('declares the spelling convention Proofread holds the text to, the host\'s list plus auto, under the key the host reads (Draft Edit Slice 3)', () => {
    const manifest = JSON.parse(fs.readFileSync(EXTENSION_MANIFEST, 'utf8')) as {
      contributes: { configuration: { properties: Record<string, { type?: string; enum?: string[]; enumDescriptions?: string[]; default?: unknown }> } };
    };
    const setting = manifest.contributes.configuration.properties['proseMinion.proofread.spellingConvention'];
    expect(setting).toMatchObject({ type: 'string', enum: ['auto', ...PROOFREAD_SPELLING_CONVENTIONS], default: 'auto' });
    expect(setting.enumDescriptions).toHaveLength(setting.enum!.length);
    expect(fs.readFileSync(EXTENSION_ENTRY, 'utf8'))
      .toContain(`spellingConvention: () => vscode.workspace.getConfiguration('proseMinion').get<string>('proofread.spellingConvention')`);
  });

  it('declares the word list Proofread accepts, an array of strings, under the key the host reads (Draft Edit Slice 3b)', () => {
    const manifest = JSON.parse(fs.readFileSync(EXTENSION_MANIFEST, 'utf8')) as {
      contributes: { configuration: { properties: Record<string, { type?: string; items?: { type?: string }; default?: unknown }> } };
    };
    expect(manifest.contributes.configuration.properties['proseMinion.proofread.wordList'])
      .toMatchObject({ type: 'array', items: { type: 'string' }, default: [] });
    expect(fs.readFileSync(EXTENSION_ENTRY, 'utf8'))
      .toContain(`wordList: () => vscode.workspace.getConfiguration('proseMinion').get<unknown>('proofread.wordList')`);
  });

  it('offers Craft Flags beside Proofread, in its own group, with its own flags and no quick fix (Draft Edit Slice 3c)', () => {
    const manifest = readManifest();
    const extensionSource = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    const menu = manifest.contributes.menus[EDITOR_CONTEXT_SUBMENU] ?? [];
    const flag = menu.find((entry) => entry.command === PROOFREAD_FLAG_COMMAND);

    expect(menu.filter((entry) => entry.command === CRAFT_FLAGS_COMMAND)).toEqual([{
      command: CRAFT_FLAGS_COMMAND,
      group: '4_craft@1',
      when: flag?.when
    }]);
    expect(paletteCommands(manifest)).toEqual(expect.arrayContaining([
      { command: CRAFT_FLAGS_COMMAND, title: 'Prose Minion: Craft Flags' },
      { command: CRAFT_FLAGS_CLEAR_COMMAND, title: 'Prose Minion: Clear Craft Flags' }
    ]));
    expect(manifest.contributes.commands.map((entry) => entry.command)).not.toContain(CRAFT_FLAGS_DISMISS_COMMAND);
    for (const command of ['CRAFT_FLAGS_COMMAND', 'CRAFT_FLAGS_CLEAR_COMMAND', 'CRAFT_FLAGS_DISMISS_COMMAND']) {
      expect(extensionSource).toContain(`registerCommand(${command},`);
    }
    // Its own annotator, with Dismiss and Clear only: no replace or fix-all command to offer.
    expect(extensionSource).toContain(
      'new VsCodeIssueAnnotator({ dismiss: CRAFT_FLAGS_DISMISS_COMMAND, clear: CRAFT_FLAGS_CLEAR_COMMAND }, CRAFT_FLAGS)'
    );
    expect(extensionSource).toMatch(/craftAnnotations: craftAnnotator/);
    // Its run is built with no applier.
    const start = extensionSource.indexOf('new CraftFlagsUseCase(');
    const built = extensionSource.slice(start, extensionSource.indexOf('\n  );', start));
    expect(built).not.toMatch(/Applier/);
  });

  it('provides each room with its own highlights port over one window collection and read-only buffer adapter', () => {
    const [window, rooms] = fs.readFileSync(EXTENSION_ENTRY, 'utf8').split('const createRoomServices =');
    expect(window).toContain('new VsCodeIssueAnnotator(workshopHighlightCommands, WORKSHOP_HIGHLIGHTS)');
    expect(window).toContain('new WorkshopHighlightService(new VsCodeWorkshopHighlightDocuments(), workshopAnnotator)');
    expect(rooms).toContain('workshopHighlights: workshopHighlights.forRoom()');
    expect(rooms).toContain('registerCommand(workshopHighlightCommands.clear, () => workshopHighlights.clearAll())');
    expect(paletteCommands(readManifest())).toContainEqual({
      command: 'prose-minion.clearWorkshopHighlights', title: 'Prose Minion: Clear All Workshop Highlights'
    });
    const adapter = path.join(path.dirname(EXTENSION_ENTRY), 'platform', 'vscode', 'VsCodeWorkshopHighlightDocuments.ts');
    expect(fs.readFileSync(adapter, 'utf8')).not.toMatch(/\b(?:WorkspaceEdit|applyEdit|applyEdits|DocumentEditor)\b|\.(?:writeFile|edit|save)\(/);
  });

  it('declares the Craft Flags model, empty so it follows the Workshop\'s until picked (Draft Edit Slice 3c)', () => {
    const manifest = JSON.parse(fs.readFileSync(EXTENSION_MANIFEST, 'utf8')) as {
      contributes: { configuration: { properties: Record<string, { type?: string; default?: unknown }> } };
    };
    expect(manifest.contributes.configuration.properties['proseMinion.craftModel']).toMatchObject({ type: 'string', default: '' });
  });

  it('declares which Craft Flags categories run, every one on by default, under the key the host reads (Slice 3c part 2)', () => {
    const manifest = JSON.parse(fs.readFileSync(EXTENSION_MANIFEST, 'utf8')) as {
      contributes: { configuration: { properties: Record<string, {
        type?: string; uniqueItems?: boolean; default?: unknown; items?: { type?: string; enum?: string[]; enumDescriptions?: string[] };
      }> } };
    };
    const setting = manifest.contributes.configuration.properties['proseMinion.craftFlags.categories'];
    expect(setting).toMatchObject({ type: 'array', uniqueItems: true, items: { type: 'string', enum: [...CRAFT_FLAG_CATEGORIES] } });
    expect(setting.default).toEqual([...CRAFT_FLAG_CATEGORIES]);
    expect(setting.items?.enumDescriptions).toHaveLength(CRAFT_FLAG_CATEGORIES.length);
    expect(fs.readFileSync(EXTENSION_ENTRY, 'utf8'))
      .toContain(`craftFlagCategories: () => vscode.workspace.getConfiguration('proseMinion').get<unknown>('craftFlags.categories')`);
  });

  it('declares each pass\'s reasoning levels and default under the key the host reads', () => {
    const manifest = JSON.parse(fs.readFileSync(EXTENSION_MANIFEST, 'utf8')) as {
      contributes: { configuration: { properties: Record<string, { type?: string; default?: unknown; enum?: string[]; enumDescriptions?: string[] }> } };
    };
    const entry = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    const passes = [
      ['proofread', 'proofreadReasoning', DRAFT_EDIT_PASS_POLICIES.proofread.reasoning, REASONING_LEVELS],
      ['craftFlags', 'craftFlagsReasoning', DRAFT_EDIT_PASS_POLICIES.craft.reasoning, CRAFT_FLAGS_REASONING_LEVELS]
    ] as const;
    for (const [section, hostMethod, fallback, levels] of passes) {
      const setting = manifest.contributes.configuration.properties[`proseMinion.${section}.reasoning`];
      expect(setting).toMatchObject({ type: 'string', enum: [...levels], default: fallback });
      expect(setting.enumDescriptions).toHaveLength(levels.length);
      expect(entry).toContain(`${hostMethod}: () => vscode.workspace.getConfiguration('proseMinion').get<unknown>('${section}.reasoning')`);
    }
  });

  it('gives the shared AI manager its key and model subscriptions for the extension\'s lifetime, before any webview (PR #171 F-01)', () => {
    const extensionSource = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    expect(extensionSource).toMatch(/const aiResourceRefresh = new AIResourceRefresh\(aiResourceManager, secretsService, platform\.settings, outputChannel\);/);
    expect(extensionSource).toMatch(
      /context\.subscriptions\.push\(\s*aiResourceRefresh,\s*vscode\.workspace\.onDidChangeConfiguration\(event => aiResourceRefresh\.handleConfigurationChange\(section => event\.affectsConfiguration\(section\)\)\)\s*\)/
    );
    // Live from activation, so an editor command with no webview open sees every change.
    const built = extensionSource.indexOf('new AIResourceRefresh(');
    for (const provider of ['new ProseToolsViewProvider(', 'registerWebviewViewProvider(', 'registerCommand(PROOFREAD_FLAG_COMMAND,']) {
      expect(built).toBeLessThan(extensionSource.indexOf(provider));
    }
  });

  it('names only declared commands and submenus in its menus, each command with an activation event', () => {
    const manifest = readManifest();
    const declared = new Set(manifest.contributes.commands.map((entry) => entry.command));
    const submenus = new Set((manifest.contributes.submenus ?? []).map((entry) => entry.id));
    const activation = new Set(manifest.activationEvents ?? []);
    const entries = Object.entries(manifest.contributes.menus)
      .flatMap(([menu, items]) => items.map((entry) => ({ menu, ...entry })));
    const named = entries.flatMap(({ menu, command }) => (command ? [{ menu, command }] : []));

    expect(named.length).toBeGreaterThan(0);
    // Each entry names exactly one command or one submenu.
    expect(entries.filter((entry) => (entry.command === undefined) === (entry.submenu === undefined))).toEqual([]);
    expect(named.filter(({ command }) => !declared.has(command))).toEqual([]);
    expect(named.filter(({ command }) => !activation.has(`onCommand:${command}`))).toEqual([]);
    // A submenu named in a menu is declared, and has a menu of its own items.
    for (const { submenu } of entries.filter((entry) => entry.submenu !== undefined)) {
      expect(submenus.has(submenu!)).toBe(true);
      expect(manifest.contributes.menus[submenu!]?.length).toBeGreaterThan(0);
    }
  });

  it('quiesces each tab\'s handler before deactivation waits for what it owes', () => {
    const providerSource = fs.readFileSync(
      path.join(PROVIDERS_ROOT, 'WorkshopPanelProvider.ts'),
      'utf8'
    );
    const extensionSource = fs.readFileSync(EXTENSION_ENTRY, 'utf8');

    expect(providerSource).toMatch(/this\.detach\(tab\);\s*tab\.panel\.dispose\(\)/);
    expect(providerSource).toMatch(/tab\.dispose\(\);[\s\S]*?this\.rooms\.release\(tab\.roomId, canTrim\)/);
    expect(fs.readFileSync(path.join(PROVIDERS_ROOT, 'WorkshopPanelTab.ts'), 'utf8')).toContain('this.messageHandler?.dispose()');

    const deactivate = extensionSource.slice(
      extensionSource.indexOf('export async function deactivate()'),
      extensionSource.indexOf('\n}', extensionSource.indexOf('export async function deactivate()'))
    );
    // Every part goes to `shutDownExtension`, whose order its own test drives over the real handlers and store (PR #183 F-03).
    for (const part of [
      'workshopPanel: workshopPanelProvider',
      'lightboxPanel: lightboxPanelProvider',
      'workshopSessions: workshopRoomsForShutdown',
      'lightboxBoards: lightboxBoardLibrary'
    ]) {
      expect(deactivate).toContain(part);
    }
    expect(deactivate).toContain('await shutDownExtension(parts)');

    // The Lightbox mirrors the Workshop's order: handler before panel.
    const lightboxSource = fs.readFileSync(path.join(PROVIDERS_ROOT, 'LightboxPanelProvider.ts'), 'utf8');
    const lightboxDispose = lightboxSource.slice(
      lightboxSource.indexOf('public dispose(): void'),
      lightboxSource.indexOf('\n  }\n}', lightboxSource.indexOf('public dispose(): void'))
    );
    expect(lightboxDispose.indexOf('this.messageHandler?.dispose()'))
      .toBeLessThan(lightboxDispose.indexOf('panel?.dispose()'));
  });

  it('every MessageHandler in an attached webview is built over its injected coreServices bundle (PR #66 review #12)', () => {
    // The risk is not two panels — it is two independently-assembled service
    // bundles (e.g. a second polling AccountBalanceService) hiding behind
    // retainContextWhenHidden. Every `new MessageHandler(` in every provider
    // must take `this.coreServices` as its first argument, verbatim.
    const offenders: string[] = [];
    for (const file of collectSourceFiles(PROVIDERS_ROOT)) {
      const source = fs.readFileSync(file, 'utf8');
      let cursor = 0;
      for (;;) {
        const start = source.indexOf('new MessageHandler(', cursor);
        if (start === -1) {
          break;
        }
        const end = source.indexOf(');', start);
        const constructionArgs = source.slice(start, end === -1 ? source.length : end);
        if (!/new MessageHandler\(\s*this\.coreServices\b/.test(constructionArgs)) {
          offenders.push(path.relative(APP_SRC_ROOT, file));
        }
        cursor = start + 'new MessageHandler('.length;
      }
    }
    expect(offenders).toEqual([]);

    // And the Workshop and Lightbox providers actually HAVE their per-webview
    // seams — the witness above must be guarding something real.
    for (const provider of ['WorkshopPanelTab.ts', 'LightboxPanelProvider.ts']) {
      expect(fs.readFileSync(path.join(PROVIDERS_ROOT, provider), 'utf8')).toContain('new MessageHandler(');
    }
  });

  it('shares one saved report store across the sidebar and every room, and drains it at shutdown', () => {
    const source = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    expect(source.match(/new SavedReportStore\(/g)).toHaveLength(1);
    expect(source.match(/new SavedReports\(/g)).toHaveLength(1);
    expect(source.match(/new DictionaryHistoryStore\(/g)).toHaveLength(1);
    expect(source).toMatch(/onDidChangeWorkspaceFolders\(\(\) => \{\s*savedReports\.workspaceChanged\(\);\s*dictionaryHistoryStore\.workspaceChanged\(\);/);
    const room = source.indexOf('const createRoomServices');
    expect(room).toBeGreaterThan(0);
    expect(source.slice(0, room)).toMatch(/const savedReports = new SavedReports\(\s*new SavedReportStore\(/);
    expect(source.slice(0, room)).toMatch(/const windowServices: WindowServices = \{[\s\S]*?\bsavedReports,/);
    expect(source.slice(room)).toMatch(/new WorkshopPersonaCapabilityFactory\([^;]*windowServices\.savedReports,\s*windowServices\.dictionaryHistoryStore\s*\)/);
    expect(source).toContain('savedReportsForShutdown = savedReports;');
    expect(source).toContain('savedReports: savedReportsForShutdown');
  });

  it('builds one project measure adapter per window and shares it with each room (ADR 2026-11-30 D2)', () => {
    const source = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    const construction = /\bnew ProjectWorkshopMeasures\s*\(/g;
    expect(source.match(construction)).toHaveLength(1);
    const room = source.indexOf('const createRoomServices');
    const adapter = source.indexOf('const workshopMeasures = new ProjectWorkshopMeasures(');
    const bundle = source.indexOf('const windowServices: WindowServices = {');
    const cadence = source.indexOf('const cadence = new CadenceService(');
    expect(source.match(/\bnew CadenceService\s*\(/g)).toHaveLength(1);
    expect(source.match(/new CadencePronunciationWriter\(platform.settings, platform.workspace\)/g)).toHaveLength(1);
    expect(source.match(/new CadenceSnapshots\(editorContext, cadence\)/g)).toHaveLength(1);
    expect(source).toContain('context.subscriptions.push(cadenceSnapshots)');
    expect(source.match(/new CadenceListenService\(/g)).toHaveLength(1);
    expect(source).toMatch(/new CadenceListenService\(\s*cadenceSnapshots, aiResourceManager, resourceLoader\.getPromptLoader\(\),\s*liveCatalogFacts\(outputChannel, model => aiResourceManager\.captureRunPreferences\('cadence', model\)\)/);
    expect(cadence).toBeGreaterThan(-1);
    expect(adapter).toBeGreaterThan(cadence);
    expect(source.slice(cadence, adapter)).toMatch(
      /\(\) => platform\.fileSystem\.readFile\(path\.join\(context\.extensionPath, 'resources', 'cadence', 'pronunciations\.v2\.tsv\.gz'\)\),\s*\(\) => cadencePronunciations\.readRaw\(\)/
    );
    expect(bundle).toBeGreaterThan(adapter);
    expect(source.slice(adapter, source.indexOf(');', adapter))).toMatch(
      /projectScopeFiles,\s*proseStatsService,\s*styleFlagsService,\s*wordFrequencyService,\s*wordSearchService,\s*standardsService,\s*cadence\s*$/
    );
    expect(room).toBeGreaterThan(bundle);
    expect(source.slice(bundle, source.indexOf('\n  };', bundle))).toMatch(/^\s*workshopMeasures,?$/m);
    expect(source.slice(bundle, source.indexOf('\n  };', bundle))).toMatch(/^\s*cadenceSnapshots,?$/m);
    expect(source.slice(bundle, source.indexOf('\n  };', bundle))).toMatch(/^\s*cadencePronunciations,?$/m);
    expect(source.slice(bundle, source.indexOf('\n  };', bundle))).toMatch(/^\s*cadenceListen,?$/m);
    expect(source.slice(room)).toMatch(/new WorkshopPersonaCapabilityFactory\([^;]*windowServices\.workshopMeasures,\s*projectScopeFiles,\s*workshopCapabilityRepair,\s*windowServices\.savedReports,\s*windowServices\.dictionaryHistoryStore\s*\)/);
    expect(collectSourceFiles(APP_SRC_ROOT).filter(file =>
      file !== EXTENSION_ENTRY && fs.readFileSync(file, 'utf8').match(construction)
    )).toEqual([]);
  });

  it('builds session recall from the store, coordinator and live-room port, before the factory that alone consumes it (ADR 2026-10-05 §9)', () => {
    const source = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    const at = (needle: string): number => {
      const index = source.indexOf(needle);
      expect(index).toBeGreaterThan(-1);
      return index;
    };
    const recall = source.slice(at('new WorkshopTranscriptRecallService('));
    const recallArgs = recall.slice(0, recall.indexOf(');'));
    const factory = source.slice(at('new WorkshopPersonaCapabilityFactory('));
    const factoryArgs = factory.slice(0, factory.indexOf(');'));

    expect(recallArgs).toMatch(/\(\s*workshopSessionStore,\s*workshopSessionPersistenceCoordinator,\s*outputChannel,\s*\{/);
    // The open room's bookmarks reach recall only through its read-only port, built here over the
    // session's ledger and the room's own timezone (ADR 2026-11-05 D1).
    expect(recallArgs).toMatch(
      /liveRoom: new WorkshopLiveRoomBookmarkReader\(\s*workshopSessionService,\s*\(\) => workshopSessionTimeService\.exportState\(\)\.timezone\s*\),/
    );
    expect(source.match(/new WorkshopLiveRoomBookmarkReader\(/g)).toHaveLength(1);
    // And its reactions the same way, last (ADR 2026-12-04 D11).
    expect(recallArgs).toMatch(
      /liveReactions: new WorkshopLiveRoomReactionReader\(\s*workshopSessionService,\s*\(\) => workshopSessionTimeService\.exportState\(\)\.timezone\s*\),\s*openTabs: workshopOpenTabs\.forRoom\(roomId, \{\s*workshopSessionService, workshopSessionPersistenceCoordinator, workshopSessionTimeService\s*\}\)\s*\}\s*$/
    );
    expect(source.match(/new WorkshopLiveRoomReactionReader\(/g)).toHaveLength(1);
    // The window's open tabs are built once; each room gets its own view (amendment 2026-12-29 T7).
    expect(source.match(/new WorkshopOpenTabs\(/g)).toHaveLength(1);
    expect(recallArgs).toMatch(/liveSearch: new WorkshopLiveRoomSearchReader\(\s*workshopSessionService,\s*\(\) => workshopSessionPersistenceCoordinator\.openRoomIdentity\(\)\.sessionId\s*\)/);
    expect(source.match(/new WorkshopLiveRoomSearchReader\(/g)).toHaveLength(1);
    expect(collectSourceFiles(APP_SRC_ROOT).filter(file => file !== EXTENSION_ENTRY
      && /new WorkshopLiveRoomSearchReader\(/.test(fs.readFileSync(file, 'utf8')))).toEqual([]);
    // Both private read families receive their shared reader from the composition root.
    expect(factoryArgs).toMatch(/workshopTranscriptRecallService,\s*projectMemoryLibrary,\s*lexicalGravityLensRepository,\s*workshopHelpReference,\s*workshopHistoryPorts,\s*\{ scan: projectFolderScan, checker: contextPathChecker \},\s*\{ intake: fileAuthority, reader: workshopProblemsReader \},\s*windowServices\.workshopMeasures,\s*projectScopeFiles,\s*workshopCapabilityRepair,\s*windowServices\.savedReports,\s*windowServices\.dictionaryHistoryStore\s*$/);
    // Try again's helper for a rejected call is the window's one helper agent (ADR 2026-12-04 D9).
    expect(source).toMatch(/const workshopCapabilityRepair = \{\s*helper: helperAgentService,\s*settings: platform\.settings,/);
    // One scan, checker and writer serve Settings, a persona's calls and her card (ADR 2026-11-19 D18, D26, D27).
    expect(source.match(/new ContextPathProposalChecker\(/g)).toHaveLength(1);
    expect(source.match(/new ProjectFolderScan\(/g)).toHaveLength(1);
    expect(source).toMatch(/contextPathProposals: \{ checker: contextPathChecker, settings: contextPathSettings \}/);
    // A file's git history reads through the Platform's port, the saved file and the excerpt's authorization (ADR 2026-11-19 D11, D12).
    expect(source).toMatch(/fileHistory: new VsCodeFileHistory\(\)/);
    expect(source.match(/new VsCodeFileHistory\(/g)).toHaveLength(1);
    // One diff cache for every turn, so a continuation never aligns again (PR #286 F-03).
    expect(source.match(/new WorkshopHistoryDiffCache\(/g)).toHaveLength(1);
    expect(at('const workshopHistoryPorts = {')).toBeLessThan(at('new WorkshopPersonaCapabilityFactory('));
    expect(source.slice(at('const workshopHistoryPorts = {'), at('new WorkshopPersonaCapabilityFactory('))).toMatch(
      /history: platform\.fileHistory,\s*fileSystem: platform\.fileSystem,\s*excerpt: workshopHistoryExcerptFile\(\s*workshopSessionService, fileAuthority\)/
    );
    // Each room resolves files through its counts-only intake; every room sees the window's current Problems.
    expect(source).toMatch(/const fileAuthority = new WorkshopContextIntakeService\(\s*contextResourceResolver\.countsOnly\(\),\s*platform\.fileSystem,\s*platform\.workspace,\s*contextResourceResolver\s*\)/);
    expect(at('new VsCodeWorkshopProblemsReader(')).toBeLessThan(at('const createRoomServices'));
    expect(at('const createRoomServices')).toBeLessThan(at('const fileAuthority ='));
    expect(source.match(/new LexicalGravityLensRepository\(/g)).toHaveLength(1);
    expect(source.match(/new WorkshopHelpReference\(/g)).toHaveLength(1);
    expect(at('new WorkshopHelpReference(')).toBeLessThan(at('new WorkshopPersonaCapabilityFactory('));
    // Only the persona factory reads the reference; the handlers' bundle does not carry it.
    const bundle = source.slice(at('const coreServices: CoreServices = {'));
    expect(bundle.slice(0, bundle.indexOf('\n  };'))).not.toMatch(/\bworkshopHelpReference\b/);
    expect(at('new LexicalGravityLensRepository(')).toBeLessThan(at('new WorkshopPersonaCapabilityFactory('));
    expect(at('new WorkshopSessionStore(')).toBeLessThan(at('new WorkshopSessionPersistenceCoordinator('));
    expect(at('new WorkshopSessionPersistenceCoordinator(')).toBeLessThan(at('new WorkshopTranscriptRecallService('));
    expect(at('new WorkshopTranscriptRecallService(')).toBeLessThan(at('new WorkshopPersonaCapabilityFactory('));
    expect(at('new WorkshopPersonaCapabilityFactory(')).toBeLessThan(at('new RunWorkshopToolSidePass('));
    // Three consumers: the factory, project memory's provenance, and the Bookmarks screen's routes
    // through its one CoreServices field (ADR 2026-11-05 D8). Built once, here.
    expect(source.match(/workshopTranscriptRecallService/g)).toHaveLength(4);
    expect(source.match(/new WorkshopTranscriptRecallService\(/g)).toHaveLength(1);
    expect(source).toMatch(/const coreServices: CoreServices = \{[\s\S]*?\bworkshopTranscriptRecallService,\n\s*workshopSavedSessionTodos,\n\s*workshopSavedScreens,\n\s*workshopSessionFiles,\n\s*contextPathProposals: \{[^}]*\},[\s\S]*?\bworkshopPassageSearch: \{[^}]*\}\n\s*\};/);
    // A persona's passage search takes the one engine, the resolver's listing and the report file (ADR 2026-11-20 D20).
    expect(source).toMatch(/workshopPassageSearch: \{\s*engine: passageSearchEngine,\s*listing: contextResourceResolver,/);
    expect(source.match(/new PassageSearchReportExport\(/g)).toHaveLength(1);
    // A persona's saved-session to-do writes have their own port, over the store and coordinator, never recall (ADR 2026-11-19 D6).
    expect(source).toMatch(/new WorkshopSavedSessionTodoStore\(workshopSessionStore, workshopSessionPersistenceCoordinator, outputChannel\)/);
  });

  it('builds project memory\'s store, then its library, before the factory and the grammar check that read it (ADR 2026-11-04 D13)', () => {
    const source = fs.readFileSync(EXTENSION_ENTRY, 'utf8');
    const at = (needle: string): number => {
      const index = source.indexOf(needle);
      expect(index).toBeGreaterThan(-1);
      return index;
    };
    const library = source.slice(at('new ProjectMemoryLibrary('));
    const libraryArgs = library.slice(0, library.indexOf(');'));

    expect(libraryArgs).toMatch(
      /\(\s*projectMemoryStore,\s*workshopSessionPersistenceCoordinator,\s*workshopTranscriptRecallService,\s*platform\.settings,\s*outputChannel\s*$/
    );
    expect(at('new ProjectMemoryStore(')).toBeLessThan(at('const createRoomServices ='));
    expect(at('new WorkshopTranscriptRecallService(')).toBeLessThan(at('new ProjectMemoryLibrary('));
    expect(at('new ProjectMemoryStore(')).toBeLessThan(at('new ProjectMemoryLibrary('));
    expect(at('new ProjectMemoryLibrary(')).toBeLessThan(at('new WorkshopPersonaCapabilityFactory('));
    expect(source).toContain('assistantToolService.setWorkshopProjectMemoryGrammar(() => projectMemoryLibrary.teachesGrammar());');
    // Persona reactions' permission rides the prompt only while the setting is on (ADR 2026-11-07 Q8).
    expect(source).toContain('assistantToolService.setWorkshopReactionsGrammar(() => workshopConversationSettingsService.personaReactionsOpen());');
    // Next prompt suggestions are an optional instruction set (ADR 2026-12-09 D9): the table's one binding carries them, no seam of their own.
    expect(source).toContain('assistantToolService.setWorkshopOptionalInstructions(() => workshopConversationSettingsService.optionalInstructions());');
    expect(source).not.toContain('setWorkshopNextPromptGrammar');
    // How readily personas suggest notes picks the proposals prompt, read at each build (Round Two item B).
    expect(source).toContain('assistantToolService.setWorkshopMemorySuggestionLevel(() => workshopConversationSettingsService.memorySuggestionLevel());');
    // The store has one consumer in 2a, the library.
    expect(source.match(/projectMemoryStore\b/g)).toHaveLength(2);
  });
});
