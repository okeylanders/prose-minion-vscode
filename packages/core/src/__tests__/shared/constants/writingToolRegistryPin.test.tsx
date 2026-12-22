/**
 * @jest-environment jsdom
 *
 * Pins every value derived from the writing-tool catalog (ADR 2026-07-03,
 * addendum of 2026-12-19): ids, labels, groups, order, the "Streaming …"
 * labels, saved-report tool names and file prefixes, the type guards, and
 * both pickers' cards. Only the description text may move, so descriptions
 * are snapshotted apart from everything else: the snapshot's diff across the
 * registry change shows description lines and nothing more.
 */

import * as React from 'react';
import { createHash } from 'crypto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AllToolsModal } from '@components/tabs/AllToolsModal';
import { WORKSHOP_TOOL_ICONS } from '@components/workshop/workshopToolIcons';
import { WORKSHOP_TOOL_CATALOG, isWorkshopToolId, workshopToolLabel } from '@shared/constants/workshopTools';
import {
  ASSISTANT_RESULT_FILE_PREFIXES,
  WORKSHOP_RESULT_TOOL_NAMES,
  assistantResultFilePrefix,
  resultToolNameForWorkshopTool
} from '@shared/constants/resultToolNames';
import { isWritingToolsFocus } from '@/tools/assist/writingToolsAssistant';
import { AnalysisHandler } from '@/application/handlers/domain/AnalysisHandler';
import { MessageRouter } from '@/application/handlers/MessageRouter';
import { MessageType, WebviewToExtensionMessage, WorkshopToolId } from '@/shared/types/messages';
import type { AssistantFocus, WritingToolsFocus } from '@messages';
import { createFakeSettings } from '../../mocks/platform';

/** This test's own copy of the ids, so a change to the code's list shows here. */
const WRITING_TOOL_IDS: readonly WritingToolsFocus[] = [
  'gestures', 'cliche', 'repetition', 'decision-points', 'show-and-tell', 'choreography',
  'stock-and-signature', 'craft-steering', 'placeholders', 'scansion',
  'restraint-and-resonance', 'verbs-and-vitality', 'style', 'editor', 'continuity', 'fresh'
];
const WORKSHOP_IDS: readonly WorkshopToolId[] = ['dialogue', 'prose', ...WRITING_TOOL_IDS];
const DIALOGUE_FOCUSES = ['dialogue', 'microbeats', 'both'] as const;

describe('writing-tool registry: derived values', () => {
  afterEach(cleanup);

  it('keeps the Workshop catalog: ids, labels, groups, order and icons', () => {
    expect(WORKSHOP_TOOL_CATALOG.map(({ id, label, group }) => ({ id, label, group, icon: WORKSHOP_TOOL_ICONS[id] })))
      .toMatchSnapshot();
    expect(WORKSHOP_TOOL_CATALOG.map((tool) => tool.id)).toEqual(WORKSHOP_IDS);
    expect(WORKSHOP_IDS.map((id) => workshopToolLabel(id))).toEqual(WORKSHOP_TOOL_CATALOG.map((tool) => tool.label));
  });

  it('keeps the type guards', () => {
    const probes: readonly string[] = [...WORKSHOP_IDS, ...DIALOGUE_FOCUSES, 'unknown', 'toString', '__proto__', ''];
    expect(Object.fromEntries(probes.map((probe) => [probe, {
      workshopTool: isWorkshopToolId(probe),
      writingTool: isWritingToolsFocus(probe as AssistantFocus)
    }]))).toMatchSnapshot();
  });

  it('keeps every saved-report tool name and file prefix', () => {
    expect(WORKSHOP_RESULT_TOOL_NAMES).toMatchSnapshot();
    expect(WORKSHOP_IDS.map((id) => resultToolNameForWorkshopTool(id))).toEqual(WORKSHOP_IDS.map((id) => WORKSHOP_RESULT_TOOL_NAMES[id]));
    const sorted = Object.fromEntries(Object.entries(ASSISTANT_RESULT_FILE_PREFIXES).sort(([a], [b]) => a.localeCompare(b)));
    expect(sorted).toMatchSnapshot();
    expect(Object.keys(sorted).map((name) => assistantResultFilePrefix(name))).toEqual(Object.values(sorted));
    expect(assistantResultFilePrefix('writing_tools_unknown')).toBeUndefined();
  });

  it('keeps the sidebar picker: groups, order, names and what each card runs', () => {
    const calls: unknown[] = [];
    const props = {
      open: true,
      disabled: false,
      onClose: () => undefined,
      onDialogue: (focus: unknown) => calls.push({ dialogue: focus }),
      onProse: () => calls.push('prose'),
      onWritingTool: (focus: unknown) => calls.push({ writingTool: focus })
    };
    const { container } = render(<AllToolsModal {...props} />);
    const rows: unknown[] = [];
    let group = '';
    container.querySelectorAll('.pm-rule-row .pm-eyebrow, .tm-card').forEach((node) => {
      if (node.classList.contains('pm-eyebrow')) {
        group = node.textContent ?? '';
        return;
      }
      const name = node.querySelector('.tm-n')?.textContent;
      const svg = node.querySelector('.tm-ic svg')?.outerHTML ?? '';
      const icon = createHash('sha256').update(svg).digest('hex').slice(0, 12);
      calls.length = 0;
      fireEvent.click(node);
      rows.push({ group, name, icon, runs: calls[0] });
    });
    expect(rows).toMatchSnapshot();
    expect(screen.getAllByRole('button').length).toBeGreaterThan(0);
  });

  it('keeps every "Streaming …" status label', async () => {
    const postMessage = jest.fn().mockResolvedValue(undefined);
    const service = {
      analyzeWritingTools: jest.fn().mockResolvedValue({ content: 'REPORT', toolName: 'x' }),
      addStatusListener: jest.fn(() => jest.fn())
    };
    const handler = new AnalysisHandler(service as never, postMessage, createFakeSettings());
    const router = new MessageRouter();
    handler.registerRoutes(router);
    const labels: Record<string, string | undefined> = {};
    for (const focus of WRITING_TOOL_IDS) {
      postMessage.mockClear();
      await router.route({
        type: MessageType.ANALYZE_WRITING_TOOLS,
        source: 'webview.test',
        timestamp: 1,
        payload: { text: 'Alice sat on the bank.', focus }
      } as WebviewToExtensionMessage);
      labels[focus] = postMessage.mock.calls
        .map(([message]) => message)
        .find((message) => message?.type === MessageType.STATUS && /^Streaming /.test(message.payload.message))
        ?.payload.message;
    }
    expect(labels).toMatchSnapshot();
  });
});

describe('writing-tool registry: descriptions (the only text this change may move)', () => {
  afterEach(cleanup);

  it('Workshop palette descriptions', () => {
    expect(Object.fromEntries(WORKSHOP_TOOL_CATALOG.map((tool) => [tool.id, tool.description]))).toMatchSnapshot();
  });

  it('sidebar picker descriptions', () => {
    const { container } = render(
      <AllToolsModal open disabled={false} onClose={jest.fn()} onDialogue={jest.fn()} onProse={jest.fn()} onWritingTool={jest.fn()} />
    );
    expect([...container.querySelectorAll('.tm-card')].map((card) => [
      card.querySelector('.tm-n')?.textContent,
      card.querySelector('.tm-d')?.textContent
    ])).toMatchSnapshot();
  });
});
