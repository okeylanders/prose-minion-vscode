/** @jest-environment jsdom */

/**
 * The model in the bubble header (ADR 2026-11-03 D8, amended 2026-11-04),
 * through the real App. A stamped reply's participant label reads
 * "Jill · Model A", by the shared rule `workshopTurnModelLabel`, with names
 * from `MODEL_DATA` and the raw id as the fallback. An unstamped turn names
 * nothing after the participant, the retired served-by note is drawn nowhere,
 * the label's tooltip still names the raw ids, and the model's span is the
 * part a narrow column cuts short.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR,
  DEFAULT_WORKSHOP_WRITER_PROFILE,
  MessageType,
  ModelScope,
  WorkshopEffectiveModel,
  WorkshopSessionSnapshot,
  WorkshopSessionStateMessage,
  WorkshopTurn
} from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('../../../presentation/webview/hooks/useVSCodeApi');
jest.mock('../../../presentation/webview/styles/workshop/tokens.css', () => ({}));
jest.mock('../../../presentation/webview/styles/workshop/shell.css', () => ({}));
jest.mock('../../../presentation/webview/styles/workshop/context.css', () => ({}));
jest.mock('../../../presentation/webview/styles/workshop/session.css', () => ({}));
jest.mock('../../../presentation/webview/styles/workshop/memory.css', () => ({}));
jest.mock('../../../presentation/webview/components/workshop/widgets/gesturePlayground/gesturePlayground.css', () => ({}));
jest.mock('../../../presentation/webview/components/workshop/widgets/lexicalGravity/lexicalGravity.css', () => ({}));
jest.mock('../../../presentation/webview/components/workshop/widgets/creativeVariations/creativeVariations.css', () => ({}));
jest.mock('../../../presentation/webview/components/workshop/widgets/showVsTell/showVsTell.css', () => ({}));
jest.mock('../../../presentation/webview/components/workshop/standingDirectiveRail.css', () => ({}));
jest.mock('../../../presentation/webview/components/workshop/schematic/schematic.css', () => ({}));
jest.mock('../../../presentation/webview/components/shared/PmLogo', () => ({ PmLogo: () => null }));

import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { WorkshopApp } from '@/presentation/webview/WorkshopApp';
import { WORKSHOP_TURN_ID_ATTRIBUTE } from '@components/workshop/WorkshopTurnBubble';
import { formatWorkshopTurnTime } from '@components/workshop/WorkshopTurnTime';

const AUTO = 'vendor/auto';
const A = 'vendor/model-a';
const B = 'vendor/model-b';
const UNLISTED = 'vendor/model-unlisted';

const stamp = (requestedModelId: string, servedModelIds = [requestedModelId], scope: ModelScope = 'assistant') =>
  ({ scope, requestedModelId, servedModelIds });

let clock = 0;
const writer = (id: string, overrides: Partial<WorkshopTurn> = {}): WorkshopTurn => ({
  id,
  role: 'user',
  kind: 'message',
  participant: 'writer',
  artifact: 'persona_message',
  content: `Question ${id}`,
  timestamp: ++clock,
  excerptVersion: 0,
  ...overrides
});

const reply = (id: string, overrides: Partial<WorkshopTurn> = {}): WorkshopTurn => ({
  id,
  role: 'assistant',
  kind: 'message',
  participant: 'host',
  artifact: 'persona_message',
  personaId: 'jill',
  personaLabel: 'Jill',
  content: `Reply ${id}`,
  timestamp: ++clock,
  excerptVersion: 0,
  ...overrides
});

const dictionaryCard = (id: string, model: ReturnType<typeof stamp>): WorkshopTurn => reply(id, {
  kind: 'tool_run',
  participant: 'tool',
  artifact: 'dictionary_lookup',
  personaId: undefined,
  personaLabel: undefined,
  toolLabel: 'Dictionary',
  capability: {
    operation: 'dictionary.lookup',
    status: 'success',
    requestSummary: 'liminal',
    requestedByPersonaId: 'jill',
    invokedBy: { kind: 'host' }
  } as WorkshopTurn['capability'],
  model
});

const session = (turns: WorkshopTurn[], overrides: Partial<WorkshopSessionSnapshot> = {}): WorkshopSessionStateMessage => ({
  type: MessageType.WORKSHOP_SESSION_STATE,
  source: 'extension.workshop',
  payload: {
    session: {
      scope: 'open',
      participantSubjectReady: true,
      excerptVersion: 0,
      replacementCount: 0,
      roomRevision: 1,
      contextRevision: 0,
      contextAttachments: [],
      pendingMessageAttachments: [],
      widgetConfigs: [],
      standingDirectives: [],
      todos: [],
      bookmarks: [],
      reactions: [],
      turns,
      turnRewindability: {},
      totalTurns: turns.length,
      truncatedTurns: 0,
      roomHasMemory: true,
      participants: {
        host: { personaId: 'jill', hasConversation: true },
        toolSidecars: [],
        personaGuests: [],
        chatTarget: { kind: 'host' }
      },
      conversationBehavior: { ...DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR },
      ...overrides
    },
    writerProfile: { ...DEFAULT_WORKSHOP_WRITER_PROFILE },
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  },
  timestamp: 0
});

const modelData = {
  type: MessageType.MODEL_DATA,
  source: 'extension.configuration',
  timestamp: 1,
  payload: {
    options: [
      { id: AUTO, label: 'Auto router' },
      { id: A, label: 'Model A' },
      { id: B, label: 'Model B' }
    ],
    selections: { assistant: A }
  }
};

const deliver = (message: unknown) =>
  act(() => window.dispatchEvent(new MessageEvent('message', { data: message })));

const bubble = (turnId: string) =>
  document.querySelector<HTMLElement>(`[${WORKSHOP_TURN_ID_ATTRIBUTE}="${turnId}"]`)!;
const label = (turnId: string) => bubble(turnId).querySelector<HTMLElement>('.pm-ws-turn-head > .pm-ws-eyebrow')!;
/** What the label reads, as one phrase. */
const labelText = (turnId: string) => [...label(turnId).childNodes]
  .filter(node => node.nodeName !== 'TIME').map(node => node.textContent ?? '').join('').replace(/\s+/g, ' ').trim();
const modelSpan = (turnId: string) => label(turnId).querySelector('.pm-ws-turn-model');

const ROOM: WorkshopTurn[] = [
  writer('u-1'), reply('a-1', { model: stamp(A) }),
  writer('u-2'), reply('a-2', { model: stamp(A, []) }),
  writer('u-3'), reply('a-3', { model: stamp(AUTO, [B]) }),
  writer('u-4'), reply('a-4', { model: stamp(A, [A, B]) }),
  writer('u-5'), reply('a-5', { model: stamp(AUTO, [UNLISTED]) }),
  writer('u-6'), dictionaryCard('d-6', stamp(B, [B], 'dictionary')), reply('a-6', { model: stamp(A) }),
  writer('u-7'), reply('a-7'),
  reply('g-8', { participant: 'guest', personaId: 'felix', personaLabel: 'Felix', model: stamp(AUTO, [A, B]) })
];

describe('the model in the bubble header', () => {
  beforeEach(() => {
    (useVSCodeApi as jest.Mock).mockReturnValue(createMockVSCode());
    Element.prototype.scrollIntoView = jest.fn();
  });

  const renderRoom = (turns: WorkshopTurn[] = ROOM) => {
    render(<WorkshopApp />);
    deliver(modelData);
    deliver(session(turns));
  };

  it('names each stamped reply’s model after its participant, by the shared rule', () => {
    renderRoom();

    expect(labelText('a-1')).toBe('Jill · Model A');
    expect(labelText('a-2')).toBe('Jill · Model A');
    expect(labelText('a-3')).toBe('Jill · Model B via Auto router');
    expect(labelText('a-4')).toBe('Jill · Model A, Model B');
    expect(labelText('a-5')).toBe(`Jill · ${UNLISTED} via Auto router`);
    expect(labelText('d-6')).toBe('Dictionary · Model B');
    expect(labelText('g-8')).toBe('Felix · Model A, Model B via Auto router');
  });

  it('names raw ids until MODEL_DATA arrives', () => {
    render(<WorkshopApp />);
    deliver(session(ROOM));

    expect(labelText('a-1')).toBe(`Jill · ${A}`);
    expect(labelText('a-3')).toBe(`Jill · ${B} via ${AUTO}`);
    deliver(modelData);
    expect(labelText('a-3')).toBe('Jill · Model B via Auto router');
  });

  it('names nothing after the participant on an unstamped reply, or on the writer’s turns', () => {
    renderRoom();

    expect(labelText('a-7')).toBe('Jill');
    expect(modelSpan('a-7')).toBeNull();
    for (const turnId of ['u-1', 'u-3', 'u-7']) {
      expect(bubble(turnId).querySelector('.pm-ws-turn-model')).toBeNull();
      expect(bubble(turnId).textContent).not.toMatch(/Model [AB]|vendor\//);
    }
  });

  it('draws no under-body served-by note anywhere', () => {
    renderRoom();
    const thread = document.querySelector<HTMLElement>('[aria-label="Session thread"]')!;

    expect(thread.querySelector('.pm-ws-turn-served-by')).toBeNull();
    expect(thread.textContent).not.toMatch(/served by/i);
    // The model is named once per bubble, in its header.
    expect(bubble('a-3').textContent!.split('Auto router')).toHaveLength(2);
  });

  it('keeps the label’s tooltip naming the raw ids', () => {
    renderRoom();

    expect(label('a-1').getAttribute('title')).toBe(`${A} · requested and served`);
    expect(label('a-2').getAttribute('title')).toBe(`Requested ${A} · the provider named no model`);
    expect(label('a-3').getAttribute('title')).toBe(`Requested ${AUTO} · served by ${B}`);
    expect(label('a-7').hasAttribute('title')).toBe(false);
  });

  it('keeps the usage, private label and truncation notice beside the model', () => {
    renderRoom([
      writer('u-1', { artifact: 'direct_tool_message', toolLabel: 'Prose Assistant' }),
      reply('a-1', {
        participant: 'tool',
        artifact: 'direct_tool_response',
        toolLabel: 'Prose Assistant',
        personaId: undefined,
        personaLabel: undefined,
        truncated: true,
        usage: { promptTokens: 1_000, completionTokens: 200, totalTokens: 1_200, requestCount: 2 },
        model: stamp(AUTO, [B])
      })
    ]);

    expect(labelText('a-1')).toBe('Prose Assistant · Model B via Auto router');
    const head = label('a-1').parentElement!;
    expect(head.querySelector('.pm-ws-private-thread-label')?.textContent).toContain('Prose Assistant');
    const usage = within(head).getByRole('button', { name: 'Usage details. 2 calls.' });
    fireEvent.focus(usage);
    expect(within(head).getByRole('tooltip').textContent).toContain('Reported tokens processed: 1,200.');
    expect(bubble('a-1').querySelector('.pm-ws-turn-truncated')?.textContent)
      .toBe('Response hit the max-token limit and was truncated.');
    expect(bubble('a-1').textContent!.split('Model B via Auto router')).toHaveLength(2);
  });

  it('renders a hostile model id as inert text', () => {
    const hostile = '<img src=x onerror="alert(1)">\n### Injected';
    renderRoom([writer('u-1'), reply('a-1', { model: stamp(AUTO, [hostile]) })]);

    expect(label('a-1').querySelector('img')).toBeNull();
    expect(labelText('a-1')).toBe('Jill · <img src=x onerror="alert(1)"> ### Injected via Auto router');
  });

  it('renders the reply time beside its model without replacing the model tooltip', () => {
    const timestamp = new Date(2026, 10, 26, 11, 10, 5).getTime();
    renderRoom([reply('a-1', { model: stamp(A), timestamp })]);

    const time = label('a-1').querySelector('time');
    expect(time?.previousElementSibling).toBe(modelSpan('a-1'));
    expect(time?.dateTime).toBe(new Date(timestamp).toISOString());
    expect(time?.getAttribute('title')).toBe(new Intl.DateTimeFormat(undefined,
      { dateStyle: 'full', timeStyle: 'long' }).format(timestamp));
    expect(label('a-1').getAttribute('title')).toBe(`${A} · requested and served`);
  });

  it('formats date names and the clock in the reader’s locale regardless of whether the date is today', () => {
    const timestamp = new Date(2026, 10, 26, 11, 10, 5).getTime();
    expect(formatWorkshopTurnTime(timestamp, 'en-US')?.display.replace(/\s/g, ' '))
      .toBe('Nov 26, Thursday 11:10 AM');
    expect(formatWorkshopTurnTime(timestamp, 'de-DE')?.display.replace(/\s/g, ' '))
      .toBe('26. Nov., Donnerstag 11:10');
    expect(formatWorkshopTurnTime(Number.NaN)).toBeUndefined();
  });

  it('marks the model’s span, not the name, as the part that shrinks', () => {
    renderRoom();

    // The name is the label's own text; the model text alone has its span.
    const span = modelSpan('a-3')!;
    expect(span.textContent).toBe('· Model B via Auto router');
    expect([...label('a-3').childNodes].filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent).join('').trim()).toBe('Jill');

    const css = fs.readFileSync(
      path.resolve(__dirname, '..', '..', '..', 'presentation', 'webview', 'styles', 'workshop', 'shell.css'),
      'utf8'
    );
    const rule = (selector: string) => {
      const start = css.indexOf(`${selector} {`);
      expect(start).toBeGreaterThanOrEqual(0);
      return css.slice(start, css.indexOf('}', start));
    };
    const model = rule('[data-pm-surface="workshop"] .pm-ws-turn-model');
    for (const declaration of ['min-width: 0;', 'overflow: hidden;', 'text-overflow: ellipsis;']) {
      expect(model).toContain(declaration);
    }
    // Held to one line, the name's min-content is its whole width: it never shrinks.
    const eyebrow = rule('[data-pm-surface="workshop"] .pm-ws-turn-head > .pm-ws-eyebrow');
    expect(eyebrow).toContain('white-space: nowrap;');
    expect(eyebrow).toContain('min-width: 0;');
    // Nor does the icon, which a flex item would otherwise give up first.
    expect(rule('[data-pm-surface="workshop"] .pm-ws-turn-head > .pm-ws-eyebrow > svg')).toContain('flex-shrink: 0;');
  });
});

describe('the Workshop session model pin', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  const following: WorkshopEffectiveModel = {
    modelId: A, label: 'Model A', pinned: false, settingModelId: A, settingLabel: 'Model A', available: true
  };
  const pinned = { ...following, pinned: true };
  const pinnedAndDifferent = { ...pinned, settingModelId: B, settingLabel: 'Model B' };
  const sendState = (effectiveModel: WorkshopEffectiveModel, overrides?: Partial<WorkshopSessionSnapshot>) => {
    const state = session([], overrides);
    deliver({ ...state, payload: { ...state.payload, effectiveModel } });
  };
  const pin = () => screen.getByRole('button', { name: /^Pin(?:ned)? (?:this session|to)/ });
  const requests = () => vscode.postMessage.mock.calls.map(([message]) => message)
    .filter(message => message.type === MessageType.WORKSHOP_SET_MODEL_PIN);
  const announcement = () => document.querySelector('.pm-ws-model-pin-group [role="status"]')?.textContent;

  beforeEach(() => {
    vscode = createMockVSCode();
    jest.mocked(useVSCodeApi).mockReturnValue(vscode);
    Element.prototype.scrollIntoView = jest.fn();
    render(<WorkshopApp />);
    deliver(modelData);
  });

  it('pins the displayed model and announces only after the host updates the room', () => {
    expect(pin().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(pin());
    expect(requests()).toHaveLength(0);

    sendState(following);
    expect(screen.getByRole('button', { name: 'Browse assistant model options. Current model: Model A, Standard' })).toBeTruthy();
    pin().focus();
    fireEvent.click(pin());
    expect(requests().at(-1)?.payload).toEqual({ modelId: A, settingModelId: A, roomRevision: 1, pinned: true });
    expect(announcement()).toBe('');
    sendState(pinned);
    expect(announcement()).toBe('Pinned. This session stays on Model A.');
    expect(document.activeElement).toBe(pin());
    expect(pin().hasAttribute('aria-pressed')).toBe(false);

    fireEvent.click(pin());
    expect(requests().at(-1)?.payload).toEqual({ modelId: A, settingModelId: A, roomRevision: 1, pinned: false });
    expect(screen.queryByRole('dialog', { name: 'Unpin this session?' })).toBeNull();
    sendState(following);
    expect(announcement()).toBe('Unpinned. This session follows the Workshop model setting, Model A.');
  });

  const openPicker = () => {
    fireEvent.click(screen.getByRole('button', { name: /Browse assistant model options/ }));
    return within(screen.getByRole('dialog', { name: 'Assistant Model browser' }));
  };
  const scopeWrites = () => vscode.postMessage.mock.calls.map(([message]) => message)
    .filter(message => [MessageType.SET_MODEL_SELECTION, MessageType.SET_MODEL_RUN_PREFERENCES].includes(message.type));

  it('checks the pin and requests a room-bound model change without writing the setting', () => {
    sendState(pinnedAndDifferent);
    expect(screen.getByText('Workshop setting:')).toBeTruthy();
    expect(announcement()).toBe('');
    const chip = screen.getByRole('button', {
      name: 'Browse assistant model options. Current model: Model A, Standard, pinned to this session. Workshop setting: Model B'
    });
    const browser = openPicker();
    expect(browser.getByText("This session is pinned. A choice here changes this session's model; the Workshop setting stays Model B. A new model starts a new cache. In an open room, the next turn reads at full price once.")).toBeTruthy();
    expect(browser.getByRole('button', { name: /Model A/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(browser.getByRole('button', { name: /Auto router/ }));
    expect(requests().at(-1)?.payload).toEqual({
      roomRevision: 1, pinned: true, modelId: A, settingModelId: B, pick: { modelId: AUTO }
    });
    expect(scopeWrites()).toEqual([]);
    expect(screen.getByRole('button', { name: /pinned to this session/ })).toBe(chip);
    expect(browser.getByRole('button', { name: /Model A/ }).getAttribute('aria-pressed')).toBe('true');
    sendState({ ...pinnedAndDifferent, modelId: AUTO, label: 'Auto router' });
    expect(browser.getByRole('button', { name: /Auto router/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('reads the pinned model capabilities and edits the room’s checked speed and reasoning', () => {
    const model: WorkshopEffectiveModel = { ...pinnedAndDifferent, serviceTier: 'fast', reasoningEffort: 'high' };
    sendState(model);
    const browser = openPicker();
    const read = vscode.postMessage.mock.calls.map(([message]) => message)
      .filter(message => message.type === MessageType.REQUEST_MODEL_RUN_PREFERENCES).at(-1);
    expect(read?.payload).toMatchObject({ scope: 'assistant', modelId: A });
    deliver({ type: MessageType.MODEL_RUN_PREFERENCES, payload: {
      ...read?.payload, status: 'ready',
      capabilities: { tiers: ['standard', 'fast'], percentChange: {}, reasoningEfforts: ['low', 'high'],
        supportsReasoning: true, mandatoryReasoning: false, reducedPrecisionEconomy: false },
      preferences: { serviceTier: 'standard', reasoningEffort: 'low' },
      effective: { serviceTier: 'standard', reasoningEffort: 'low' }
    } });
    expect(browser.getByText('For this session')).toBeTruthy();
    expect(browser.getByRole<HTMLInputElement>('radio', { name: 'Fast' }).checked).toBe(true);
    expect(browser.getByRole<HTMLInputElement>('radio', { name: 'High' }).checked).toBe(true);
    fireEvent.click(browser.getByRole('radio', { name: 'Standard' }));
    expect(requests().at(-1)?.payload).toMatchObject({ roomRevision: 1, modelId: A, pinned: true,
      serviceTier: 'fast', reasoningEffort: 'high', pick: { modelId: A, preferences: { serviceTier: 'standard' } } });
    sendState({ ...model, serviceTier: 'standard' });
    expect(browser.getByRole<HTMLInputElement>('radio', { name: 'Standard' }).checked).toBe(true);
    fireEvent.click(browser.getByRole('radio', { name: 'Low' }));
    expect(requests().at(-1)?.payload).toMatchObject({ roomRevision: 1, modelId: A, pinned: true,
      serviceTier: 'standard', reasoningEffort: 'high', pick: { modelId: A, preferences: { reasoningEffort: 'low' } } });
    sendState({ ...model, serviceTier: 'standard', reasoningEffort: 'low' });
    expect(browser.getByRole<HTMLInputElement>('radio', { name: 'Low' }).checked).toBe(true);
    expect(scopeWrites()).toEqual([]);
  });

  it('closes the pin’s picker on room replacement and uses the setting when reopened unpinned', () => {
    sendState(pinnedAndDifferent);
    const oldCard = openPicker().getByRole('button', { name: /Auto router/ });
    sendState(following, { roomRevision: 2 });
    expect(screen.queryByRole('dialog', { name: 'Assistant Model browser' })).toBeNull();
    fireEvent.click(oldCard);
    expect(requests()).toHaveLength(0);
    expect(scopeWrites()).toHaveLength(0);
    const browser = openPicker();
    expect(browser.queryByText(/This session is pinned/)).toBeNull();
    fireEvent.click(browser.getByRole('button', { name: /Auto router/ }));
    expect(scopeWrites()).toEqual([expect.objectContaining({
      type: MessageType.SET_MODEL_SELECTION, payload: { scope: 'assistant', modelId: AUTO }
    })]);
    expect(requests()).toHaveLength(0);
  });

  it('confirms a model-changing unpin and returns focus on Escape and confirmation', async () => {
    sendState(pinnedAndDifferent);
    pin().focus();
    fireEvent.click(pin());
    const dialog = () => within(screen.getByRole('dialog', { name: 'Unpin this session?' }));
    expect(dialog().getByText('The next reply will use Model B, the Workshop model setting, instead of Model A. A new model starts a new provider cache.')).toBeTruthy();
    expect(dialog().getByRole('button', { name: 'Keep pinned' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(requests()).toHaveLength(0);
    await waitFor(() => expect(document.activeElement).toBe(pin()));

    fireEvent.click(pin());
    fireEvent.click(dialog().getByRole('button', { name: 'Unpin' }));
    expect(requests().at(-1)?.payload).toEqual({ modelId: A, settingModelId: B, roomRevision: 1, pinned: false, unpinMode: 'confirmed' });
    await waitFor(() => expect(document.activeElement).toBe(pin()));
  });

  it('closes stale confirmation and stays focusable without allowing a pin change during a run', () => {
    sendState(pinnedAndDifferent);
    fireEvent.click(pin());
    sendState({ ...pinned, settingModelId: AUTO, settingLabel: 'Auto router' });
    expect(screen.queryByRole('dialog', { name: 'Unpin this session?' })).toBeNull();

    sendState(pinnedAndDifferent, { activeRequestId: 'live-reply' });
    pin().focus();
    expect(document.activeElement).toBe(pin());
    expect(pin().getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(pin().getAttribute('aria-describedby')!)?.textContent)
      .toBe('Wait for the reply to finish.');
    fireEvent.click(pin());
    expect(requests()).toHaveLength(0);
  });

  it('asks again for the new setting after another tab invalidates the displayed Unpin choice', () => {
    sendState(pinnedAndDifferent);
    fireEvent.click(pin());
    expect(within(screen.getByRole('dialog')).getByText(/The next reply will use Model B/)).toBeTruthy();

    sendState({ ...pinned, settingModelId: AUTO, settingLabel: 'Auto router' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(requests()).toHaveLength(0);

    fireEvent.click(pin());
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/The next reply will use Auto router/)).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'Unpin' }));
    expect(requests().at(-1)?.payload).toEqual({ modelId: A, settingModelId: AUTO, roomRevision: 1, pinned: false, unpinMode: 'confirmed' });
  });

  it('shows the unavailable banner only for confirmed removal and offers immediate unpin', () => {
    sendState({ ...pinnedAndDifferent, available: undefined });
    expect(screen.queryByText('Not available')).toBeNull();
    sendState({ ...pinnedAndDifferent, available: false });
    expect(screen.getByRole('button', {
      name: 'Browse assistant model options. Current model: Model A, Standard, pinned to this session, no longer available'
    })).toBeTruthy();
    expect(screen.getByText('Not available')).toBeTruthy();
    const unpin = screen.getByRole('button', { name: 'Unpin and use Model B' });
    expect(unpin.closest('[role="alert"]')?.textContent).toContain('OpenRouter no longer offers');
    fireEvent.click(unpin);
    expect(requests().at(-1)?.payload).toEqual({ modelId: A, settingModelId: B, roomRevision: 1, pinned: false, unpinMode: 'unavailable' });
    expect(screen.queryByRole('dialog', { name: 'Unpin this session?' })).toBeNull();
    expect(document.activeElement).toBe(pin());
  });

  it('names a tier tag and reasoning in the pin, and confirms same-model option changes', () => {
    const paid: WorkshopEffectiveModel = {
      ...pinned, serviceTier: 'economy', reasoningEffort: 'low', settingServiceTier: 'standard', settingReasoningEffort: 'medium'
    };
    sendState(paid);
    const chip = screen.getByRole('button', {
      name: 'Browse assistant model options. Current model: Model A, Economy, Low reasoning, pinned to this session. Workshop setting: Standard, Medium reasoning'
    });
    expect(within(chip).getByText('Economy')).toBeTruthy();
    expect(pin().getAttribute('aria-label')).toBe('Pinned to Model A, Economy, Low reasoning. Unpin this session');
    expect(screen.getByText('Standard · Medium reasoning')).toBeTruthy();
    fireEvent.click(pin());
    const dialog = within(screen.getByRole('dialog', { name: 'Unpin this session?' }));
    expect(dialog.getByText(/Standard at Medium reasoning.*instead of Economy at Low reasoning.*new speed starts a new provider cache/)).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'Unpin' }));
    expect(requests().at(-1)?.payload).toMatchObject({
      pinned: false, modelId: A, settingModelId: A, serviceTier: 'economy', reasoningEffort: 'low',
      settingServiceTier: 'standard', settingReasoningEffort: 'medium'
    });
  });

  it('confirms reasoning-only changes without a cache warning', () => {
    sendState({ ...pinned, reasoningEffort: 'low', settingReasoningEffort: 'medium' });
    expect(screen.getByText('Medium reasoning')).toBeTruthy();
    fireEvent.click(pin());
    const dialog = within(screen.getByRole('dialog', { name: 'Unpin this session?' }));
    expect(dialog.getByText(/Standard at Medium reasoning.*Standard at Low reasoning/)).toBeTruthy();
    expect(dialog.queryByText(/starts a new provider cache/)).toBeNull();
  });

  it('asks again when the other tab changes the tier and reasoning during Unpin confirmation', () => {
    const shown: WorkshopEffectiveModel = {
      ...pinned, serviceTier: 'economy', reasoningEffort: 'low',
      settingServiceTier: 'standard', settingReasoningEffort: 'medium'
    };
    sendState(shown);
    fireEvent.click(pin());
    expect(within(screen.getByRole('dialog')).getByText(/Standard at Medium reasoning/)).toBeTruthy();
    sendState({ ...shown, settingServiceTier: 'fast', settingReasoningEffort: 'high' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(requests()).toHaveLength(0);

    fireEvent.click(pin());
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/Fast at High reasoning/)).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'Unpin' }));
    expect(requests().at(-1)?.payload).toMatchObject({
      pinned: false, modelId: A, settingModelId: A, settingServiceTier: 'fast', settingReasoningEffort: 'high'
    });
  });

  it('keeps the matching cache estimate visible when the Workshop setting changes', () => {
    const contextBudget = {
      label: 'Jill', cacheEstimate: { estimatedCacheExpiresAt: Date.now() + 120_000, cacheRequestModelId: A }
    };
    sendState(pinnedAndDifferent, { contextBudget });
    expect(screen.getByText(/Est. Cache Time Remaining/)).toBeTruthy();
    sendState({ ...pinnedAndDifferent, serviceTier: 'economy' }, { contextBudget });
    expect(screen.queryByText(/Est. Cache Time Remaining/)).toBeNull();
    sendState({
      modelId: B, label: 'Model B', pinned: false, settingModelId: B, settingLabel: 'Model B', available: true
    }, { contextBudget });
    expect(screen.queryByText(/Est. Cache Time Remaining/)).toBeNull();
  });

  it('keeps the tool sidecar clock when the pinned persona uses a different model', () => {
    sendState(pinned, {
      participants: {
        host: { personaId: 'jill', hasConversation: true },
        personaGuests: [],
        toolSidecars: [{
          toolId: 'prose', latestReportTurnId: 'tool-turn', hasConversation: true,
          availableForDirectFollowUp: true, activeTarget: true
        }],
        chatTarget: { kind: 'tool', toolId: 'prose' }
      },
      contextBudget: {
        label: 'Prose context', cacheEstimate: { estimatedCacheExpiresAt: Date.now() + 120_000, cacheRequestModelId: B }
      }
    });
    expect(screen.getByText(/Est. Cache Time Remaining/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pinned to Model A, Standard. Unpin this session' })).toBeTruthy();
  });
});
