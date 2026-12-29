/**
 * @jest-environment jsdom
 */

import * as React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';

jest.mock('marked', () => {
  const marked = Object.assign(jest.fn((content: string) => content), {
    setOptions: jest.fn()
  });
  return { marked };
});

import {
  parseVariations,
  WORKSHOP_TURN_ID_ATTRIBUTE,
  WorkshopTurnBubble
} from '@components/workshop/WorkshopTurnBubble';
import { WorkshopTurn } from '@messages';

const assistantTurn = (content: string): WorkshopTurn => ({
  id: 'turn-1',
  role: 'assistant',
  kind: 'tool_run',
  participant: 'tool',
  artifact: 'tool_report',
  toolId: 'prose',
  toolLabel: 'Prose',
  reportTurnId: 'turn-1',
  content,
  timestamp: 0,
  excerptVersion: 1
});

describe('a report that wasn’t saved (ADR 2026-12-15 D4b)', () => {
  const props = { quickActionToolId: 'prose' as const, onQuickAction: jest.fn(), onTalkDirectly: jest.fn(), onCopy: jest.fn(), onSave: jest.fn() };
  it('says so and why outside the folded card, for the writer’s run and a persona’s', () => {
    const line = 'Report not saved: the text isn’t an exact copy of what’s in the file now.';
    const turn = { ...assistantTurn('A measured pause.'), reportNotSaved: 'text-mismatch' as const };
    const { rerender } = render(<WorkshopTurnBubble turn={turn} {...props} />);
    expect(screen.getByText(line)).toBeTruthy();
    rerender(<WorkshopTurnBubble {...props} turn={{ ...turn, capability: {
      operation: 'analysis.run', status: 'success', requestSummary: 'Prose', requestedByPersonaId: 'jill', invokedBy: { kind: 'host' }
    } }} />);
    expect(screen.getByText(line).closest('details')).toBeNull();
    rerender(<WorkshopTurnBubble turn={assistantTurn('A measured pause.')} {...props} />);
    expect(screen.queryByText(/not saved/)).toBeNull();
  });
});

describe('parseVariations', () => {
  it('parses the prompted three-variation markdown shape', () => {
    const parsed = parseVariations(`Intro text.

### Variation 1 - Sharper
First version.

### Variation 2 - Softer
Second version.

### Variation 3 - Stranger
Third version.`);

    expect(parsed?.intro).toBe('Intro text.');
    expect(parsed?.variations).toEqual([
      { number: '1', label: 'Sharper', content: 'First version.' },
      { number: '2', label: 'Softer', content: 'Second version.' },
      { number: '3', label: 'Stranger', content: 'Third version.' }
    ]);
  });

  it('accepts small heading/label drift but requires at least two non-empty sections', () => {
    expect(parseVariations(`## Variation 1: One\nA\n\n#### Variation 2\nB`)?.variations)
      .toHaveLength(2);
    expect(parseVariations('### Variation 1 - One\nA')).toBeNull();
    expect(parseVariations('### Variation 1 - One\nA\n\n### Variation 2 - Two\n   ')).toBeNull();
  });
});

describe('WorkshopTurnBubble variation cards', () => {
  it('renders each web citation as an independently clickable context-style pill', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('Research findings.'),
          citations: [
            { url: 'https://www.anthropic.com/news/claude-opus-5', title: 'Introducing Claude Opus 5' },
            { url: 'https://platform.claude.com/docs/en/about-claude/models/whats-new-opus-5', title: 'What\'s new in Claude Opus 5' },
            { url: 'https://example.com/system-card.pdf' }
          ]
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    const citations = screen.getAllByRole('link');
    expect(citations).toHaveLength(3);
    expect(citations.map((citation) => citation.textContent)).toEqual([
      '1Introducing Claude Opus 5',
      "2What's new in Claude Opus 5",
      '3example.com'
    ]);
    expect(citations[0].classList.contains('pm-ws-ctx-pill')).toBe(true);
    expect(citations[0].classList.contains('pm-ws-turn-citation-pill')).toBe(true);
    expect(citations[1].getAttribute('href')).toBe(
      'https://platform.claude.com/docs/en/about-claude/models/whats-new-opus-5'
    );
  });

  it('renders the direct-run divider with the pinned revision', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          id: 'turn-request',
          role: 'user',
          kind: 'tool_run',
          participant: 'writer',
          artifact: 'tool_request',
          toolId: 'stock-and-signature',
          toolLabel: 'Stock & Signature',
          content: 'Run it.',
          timestamp: 0,
          excerptVersion: 3
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(screen.getByRole('separator').textContent)
      .toContain('Stock & Signature · direct run · excerpt v3');
  });

  it('renders host-owned direct-run provenance without altering report content', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('Verbatim report.'),
          analysisInputs: {
            excerpt: {
              mode: 'inherit',
              material: 'pinned excerpt v3',
              chosenBy: 'Writer',
              words: 240
            },
            context: {
              mode: 'inherit',
              material: 'no context attachments',
              chosenBy: 'Writer',
              words: 0
            }
          }
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(screen.getByText('Verbatim report.')).toBeTruthy();
    expect(screen.getByText(/Excerpt · inherit · pinned excerpt v3/)).toBeTruthy();
    expect(screen.getByText(/Context · inherit · no context attachments/)).toBeTruthy();
    expect(screen.queryByText(/Private · you/)).toBeNull();
  });

  it('marks both sides of a direct instrument follow-up as private', () => {
    const directUserTurn: WorkshopTurn = {
      id: 'direct-user',
      role: 'user',
      kind: 'message',
      participant: 'writer',
      artifact: 'direct_tool_message',
      toolId: 'dialogue',
      toolLabel: 'Dialogue & Beats',
      reportTurnId: 'report-1',
      content: 'Can you explain the second finding?',
      timestamp: 1,
      excerptVersion: 1
    };
    const directToolTurn: WorkshopTurn = {
      ...assistantTurn('The second finding is about beat placement.'),
      id: 'direct-tool',
      kind: 'message',
      artifact: 'direct_tool_response',
      toolId: 'dialogue',
      toolLabel: 'Dialogue & Beats',
      reportTurnId: 'report-1'
    };
    const props = {
      quickActionToolId: null,
      onQuickAction: jest.fn(),
      onTalkDirectly: jest.fn(),
      onCopy: jest.fn(),
      onSave: jest.fn()
    };
    const { rerender } = render(<WorkshopTurnBubble turn={directUserTurn} {...props} />);

    expect(screen.getByText('Private · you + Dialogue & Beats')).toBeTruthy();
    expect(document.querySelector('.pm-ws-turn-private')).toBeTruthy();

    rerender(<WorkshopTurnBubble turn={directToolTurn} {...props} />);
    expect(screen.getByText('Private · you + Dialogue & Beats')).toBeTruthy();
    expect(document.querySelector('.pm-ws-turn-private')).toBeTruthy();
  });

  it('renders persona-run divider and inspectable per-input provenance', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('Report.'),
          toolId: 'stock-and-signature',
          toolLabel: 'Stock & Signature',
          capability: {
            operation: 'analysis.run',
            status: 'success',
            requestSummary: 'excerpt replace, context omit',
            requestedByPersonaId: 'jill',
            invokedBy: { kind: 'host' },
            metadata: {
              analysisInputs: {
                excerpt: {
                  mode: 'replace',
                  material: 'persona-supplied excerpt (240 words)',
                  chosenBy: 'Jill',
                  words: 240
                },
                context: {
                  mode: 'omit',
                  material: 'omitted',
                  chosenBy: 'Jill',
                  words: 0
                }
              }
            }
          }
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(screen.getByRole('separator').textContent)
      .toContain('Stock & Signature · via Jill · persona-supplied passage, 240 words');
    fireEvent.click(screen.getByText(/requested by Jill/));
    expect(screen.getByText(/Excerpt · replace · persona-supplied excerpt/)).toBeTruthy();
    expect(screen.getByText(/Context · omit · omitted/)).toBeTruthy();
  });

  it('requires an explicit click to promote a structured finding', () => {
    const onAddTodo = jest.fn();
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('Report.\n\n### Next steps\n- Tighten the opening.'),
          actionableFindings: [
            { key: 'finding-1', ordinal: 1, text: 'Tighten the opening.' }
          ]
        }}
        quickActionToolId="prose"
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onAddTodo={onAddTodo}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(onAddTodo).not.toHaveBeenCalled();
    expect(document.querySelector(`[${WORKSHOP_TURN_ID_ATTRIBUTE}="turn-1"]`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^add$/i }));
    expect(onAddTodo).toHaveBeenCalledWith('turn-1', 'finding-1');
  });

  it('renders the same proposal menu for a guest persona turn', () => {
    const onAddTodo = jest.fn();
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('Felix review.\n\n### Next steps\n- Restore the breath.'),
          id: 'guest-turn',
          kind: 'message',
          participant: 'guest',
          artifact: 'persona_message',
          personaId: 'felix',
          personaLabel: 'Felix',
          actionableFindings: [
            { key: 'finding-1', ordinal: 1, text: 'Restore the breath.' }
          ]
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onAddTodo={onAddTodo}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(screen.getByText(/add a next step/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^add$/i }));
    expect(onAddTodo).toHaveBeenCalledWith('guest-turn', 'finding-1');
  });

  it('shows already-promoted findings without adding them again', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('Report.'),
          actionableFindings: [
            { key: 'finding-1', ordinal: 1, text: 'Tighten the opening.' }
          ]
        }}
        quickActionToolId={null}
        promotedFindingKeys={new Set(['finding-1'])}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /added/i }).hasAttribute('disabled')).toBe(true);
  });

  it('offers prioritized host proposals with an explicit Add all action', () => {
    const onAddTodo = jest.fn();
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('Here is the revision order.'),
          participant: 'host',
          artifact: 'persona_message',
          toolId: undefined,
          toolLabel: undefined,
          reportTurnId: undefined,
          personaId: 'jill',
          personaLabel: 'Jill',
          actionableFindings: [
            {
              key: 'finding-1', ordinal: 1, priority: 'high',
              text: 'Replace the beacon image.'
            },
            {
              key: 'finding-2', ordinal: 2, priority: 'medium',
              text: 'Audit the gravity metaphor.'
            }
          ]
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onAddTodo={onAddTodo}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(screen.getByText('high')).toBeTruthy();
    expect(screen.getByText('medium')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add all' }));
    expect(onAddTodo.mock.calls).toEqual([
      ['turn-1', 'finding-1'],
      ['turn-1', 'finding-2']
    ]);
  });

  it('renders duplicate model numbers with stable positional labels and wires copy/save content', () => {
    const onCopy = jest.fn();
    const onSave = jest.fn();

    render(
      <WorkshopTurnBubble
        turn={assistantTurn(`### Variation 1 - First\nAlpha\n\n### Variation 1 - Second\nBeta`)}
        quickActionToolId="prose"
        quickActionsDisabled
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={onCopy}
        onSave={onSave}
      />
    );

    expect(screen.getByText('Variation 1')).toBeTruthy();
    expect(screen.getByText('Variation 2')).toBeTruthy();

    const copyButtons = screen.getAllByRole('button', { name: /copy/i });
    const saveButtons = screen.getAllByRole('button', { name: /save to notes/i });

    fireEvent.click(copyButtons[1]);
    fireEvent.click(saveButtons[0]);

    expect(onCopy).toHaveBeenCalledWith('Beta', expect.objectContaining({ id: 'turn-1' }));
    expect(onSave).toHaveBeenCalledWith('Alpha', expect.objectContaining({ id: 'turn-1' }));
  });

  it('renders persona replies as conversation, never as inherited tool variation cards', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('### Variation 1 - One\nA\n\n### Variation 2 - Two\nB'),
          kind: 'message',
          participant: 'host',
          artifact: 'persona_message',
          toolId: undefined,
          toolLabel: undefined,
          personaId: 'jill',
          personaLabel: 'Jill'
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(screen.getByText('Jill')).toBeTruthy();
    expect(screen.getByRole('button', { name: /copy/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /save to notes/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /rewrite/i })).toBeNull();
  });

  it('reopens a committed one-shot widget from its writer-turn chip', () => {
    const onOpenWidgetConfig = jest.fn();

    render(
      <WorkshopTurnBubble
        turn={{
          id: 'widget-turn',
          role: 'user',
          kind: 'message',
          participant: 'writer',
          artifact: 'persona_message',
          content: 'Try these directions.',
          timestamp: 1,
          excerptVersion: 1,
          widgetCommit: {
            widgetId: 'gesture-playground',
            widgetConfigId: 'wc-7',
            rail: 'thread-artifact',
            artifactId: 'ta-8',
            selectionCount: 2
          }
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
        onOpenWidgetConfig={onOpenWidgetConfig}
      />
    );

    const chip = screen.getByRole('button', { name: /Gesture Playground/ });
    expect(chip.textContent).toContain('2 directions · re-open');
    fireEvent.click(chip);
    expect(onOpenWidgetConfig).toHaveBeenCalledWith('wc-7');
  });

  it('derives a one-shot chip label and selected-unit noun from its widget id', () => {
    const onOpenWidgetConfig = jest.fn();
    render(
      <WorkshopTurnBubble
        turn={{
          id: 'creative-widget-turn',
          role: 'user',
          kind: 'message',
          participant: 'writer',
          artifact: 'persona_message',
          content: 'Try these variations.',
          timestamp: 1,
          excerptVersion: 1,
          widgetCommit: {
            widgetId: 'creative-variations',
            widgetConfigId: 'wc-8',
            rail: 'thread-artifact',
            artifactId: 'ta-9',
            selectionCount: 3
          }
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
        onOpenWidgetConfig={onOpenWidgetConfig}
      />
    );

    const chip = screen.getByRole('button', { name: /Creative Variations Explorer/ });
    expect(chip.textContent).toContain('3 variations · re-open');
    expect(chip.textContent).not.toContain('Gesture Playground');
    expect(chip.textContent).not.toContain('directions');
    fireEvent.click(chip);
    expect(onOpenWidgetConfig).toHaveBeenCalledWith('wc-8');
  });

  describe('Show vs. Tell chip', () => {
    const turn = (selectionCount: number) => ({
      id: 'svt-widget-turn',
      role: 'user' as const,
      kind: 'message' as const,
      participant: 'writer' as const,
      artifact: 'persona_message' as const,
      content: "Ran “She hadn’t trusted him.” through the playground at hinge — here's how I want the beat carried.",
      timestamp: 1,
      excerptVersion: 1,
      widgetCommit: {
        widgetId: 'show-vs-tell' as const,
        widgetConfigId: 'wc-12',
        rail: 'thread-artifact' as const,
        artifactId: 'ta-13',
        selectionCount
      }
    });
    const summary = (keptCount: number, directionCount: number) => ({
      id: 'wc-12',
      widgetId: 'show-vs-tell' as const,
      revision: 1,
      createdAt: 1,
      beatPreview: 'She hadn’t trusted him.',
      keptCount,
      directionCount
    });
    const renderChip = (
      selectionCount: number,
      widgetConfigSummary?: React.ComponentProps<typeof WorkshopTurnBubble>['widgetConfigSummary']
    ) => {
      const onOpenWidgetConfig = jest.fn();
      render(
        <WorkshopTurnBubble
          turn={turn(selectionCount)}
          quickActionToolId={null}
          onQuickAction={jest.fn()}
          onTalkDirectly={jest.fn()}
          onCopy={jest.fn()}
          onSave={jest.fn()}
          onOpenWidgetConfig={onOpenWidgetConfig}
          widgetConfigSummary={widgetConfigSummary}
        />
      );
      return onOpenWidgetConfig;
    };

    it('reads `{N} kept · {M} as direction · re-open` with the eye icon and reopens its config', () => {
      const onOpenWidgetConfig = renderChip(2, summary(2, 1));

      const chip = screen.getByRole('button', { name: /Show vs\. Tell/ });
      expect(chip.textContent?.trim()).toBe('Show vs. Tell 2 kept · 1 as direction · re-open');
      expect(chip.textContent).not.toContain('Playground');
      expect(chip.querySelector('svg')).not.toBeNull();
      fireEvent.click(chip);
      expect(onOpenWidgetConfig).toHaveBeenCalledWith('wc-12');
    });

    it('omits the direction clause when no variant rides as direction', () => {
      renderChip(3, summary(3, 0));

      expect(screen.getByRole('button', { name: /Show vs\. Tell/ }).textContent?.trim())
        .toBe('Show vs. Tell 3 kept · re-open');
    });

    it('keeps the kept count, and omits the clause, when the summary is outside the visible window', () => {
      renderChip(2);

      expect(screen.getByRole('button', { name: /Show vs\. Tell/ }).textContent?.trim())
        .toBe('Show vs. Tell 2 kept · re-open');
    });

    it('is presentation-only, and never scores or recommends', () => {
      renderChip(2, summary(2, 1));
      const chip = screen.getByRole('button', { name: /Show vs\. Tell/ });

      expect(chip.getAttribute('title')).toBe('Presentation-only — the model never sees this chip');
      expect(chip.textContent).not.toMatch(/\b(?:score|best|better|ranked)\b/i);
    });
  });

  it('forwards the complete rich persona seed when its widget chip is opened', () => {
    const onOpenWidgetRecommendation = jest.fn();
    const recommendation = {
      widgetId: 'gesture-playground' as const,
      seed: {
        targetPhrase: 'His eyes stretched wide.',
        writerInstructions:
          'Preserve recognition rather than generic shock. Explore stillness and misreading.',
        contextText:
          'Micah looked past Jasper. His eyes stretched wide. Nate turned but saw nothing.',
        characterNotes:
          'Micah is containing fear for Nate. Recognition breaks that control in this beat.'
      }
    };

    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('The reaction needs a more specific pressure.'),
          kind: 'message',
          participant: 'host',
          artifact: 'persona_message',
          toolId: undefined,
          toolLabel: undefined,
          personaId: 'jill',
          personaLabel: 'Jill',
          widgetRecommendation: recommendation
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
        onOpenWidgetRecommendation={onOpenWidgetRecommendation}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Gesture Playground/ }));
    expect(onOpenWidgetRecommendation).toHaveBeenCalledWith(recommendation, 'Jill', 'jill');
  });

  it('correlates a Creative Variations prefill to the exact persona turn chip', () => {
    const onOpenWidgetRecommendation = jest.fn();
    const recommendation = {
      widgetId: 'creative-variations' as const,
      seed: {
        subjectText: 'She rotated the mug until the chip faced the wall.',
        mustSurvive: 'The refusal remains implicit.',
        mustNotChange: 'Keep the mug and close third person.',
        aim: 'Move the refusal into physical behavior.',
        distance: 'tail' as const,
        requestedCount: 4 as const
      }
    };

    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('Let us get unlike possibilities on the table.'),
          kind: 'message',
          participant: 'guest',
          artifact: 'persona_message',
          toolId: undefined,
          toolLabel: undefined,
          personaId: 'margot',
          personaLabel: 'Margot',
          widgetRecommendation: recommendation
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
        onOpenWidgetRecommendation={onOpenWidgetRecommendation}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Creative Variations Explorer/ }));
    expect(onOpenWidgetRecommendation).toHaveBeenCalledWith(
      recommendation,
      'Margot',
      'margot'
    );
  });

  describe('Show vs. Tell recommendation chip', () => {
    const renderChip = (seed: Partial<{ subject: string }>) => {
      const onOpenWidgetRecommendation = jest.fn();
      const recommendation = {
        widgetId: 'show-vs-tell' as const,
        seed: {
          beatText: 'She hadn’t trusted him since the funeral.',
          sourceReferences: [],
          mustSurvive: 'The distrust is old.',
          ...seed
        }
      };
      render(
        <WorkshopTurnBubble
          turn={{
            ...assistantTurn('That line carries a year in nine words.'),
            kind: 'message',
            participant: 'guest',
            artifact: 'persona_message',
            toolId: undefined,
            toolLabel: undefined,
            personaId: 'margot',
            personaLabel: 'Margot',
            widgetRecommendation: recommendation
          }}
          quickActionToolId={null}
          onQuickAction={jest.fn()}
          onTalkDirectly={jest.fn()}
          onCopy={jest.fn()}
          onSave={jest.fn()}
          onOpenWidgetRecommendation={onOpenWidgetRecommendation}
        />
      );
      return { onOpenWidgetRecommendation, recommendation };
    };

    it('reads "prefilled · {subject}" under the widget label and opens with the exact persona', () => {
      const { onOpenWidgetRecommendation, recommendation } = renderChip({
        subject: 'the funeral line'
      });
      const chip = screen.getByRole('button', { name: /Show vs\. Tell Playground/ });

      expect(chip.textContent).toContain('Show vs. Tell Playground');
      expect(chip.textContent).toContain('prefilled · the funeral line');
      fireEvent.click(chip);
      expect(onOpenWidgetRecommendation).toHaveBeenCalledWith(recommendation, 'Margot', 'margot');
    });

    it('falls back to a bare "prefilled" when the persona wrote no subject', () => {
      renderChip({});
      const chip = screen.getByRole('button', { name: /Show vs\. Tell Playground/ });
      expect(chip.querySelector('.pm-ws-widget-chip-meta')?.textContent).toBe('prefilled');
    });

    it('never shows the beat or the must-survive on the chip', () => {
      renderChip({ subject: 'the funeral line' });
      const chip = screen.getByRole('button', { name: /Show vs\. Tell Playground/ });
      expect(chip.textContent).not.toContain('trusted him');
      expect(chip.textContent).not.toContain('distrust');
    });
  });

  describe('per-reply usage', () => {
    const renderUsage = (fields: Partial<WorkshopTurn>) => render(
      <WorkshopTurnBubble
        turn={{ ...assistantTurn('A measured reply.'), ...fields }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );
    const trigger = () => document.querySelector<HTMLButtonElement>('.pm-ws-turn-usage-line')!;
    const details = () => within(screen.getByRole('tooltip'));
    const totalRow = () => within(details().getByRole('row', { name: /^Total/ })).getAllByRole('cell').map(cell => cell.textContent);

    it('keeps the served tier unknown when OpenRouter reports only billing', () => {
      renderUsage({
        inferenceCalls: [{ purpose: 'reply', calledServiceTier: 'fast',
          requestedModelId: '~example/model:nitro', billedCostUsd: 0.012 }]
      });
      expect(screen.getByText('Unknown tier')).toBeTruthy();
      expect(screen.queryByText('Fast')).toBeNull();
      expect(trigger().textContent).toContain('$0.012');
      fireEvent.focus(trigger());
      expect(details().getByText('Requested Fast')).toBeTruthy();
    });

    it('summarizes mixed tiers and opens the accessible call table on focus', () => {
      renderUsage({
        serviceTiers: { requested: 'economy', served: ['economy', 'standard'], standardFallback: 'capacity' },
        inferenceCalls: [
          { purpose: 'capability', calledServiceTier: 'economy', reportedServiceTier: 'economy', billedCostUsd: 0.012, promptTokens: 1000, cachedPromptTokens: 900, outputTokens: 300, reasoningTokens: 200 },
          { purpose: 'reply', calledServiceTier: 'standard', reportedServiceTier: 'standard', standardFallback: 'capacity', billedCostUsd: 0.078, promptTokens: 1500, cachedPromptTokens: 1200, outputTokens: 400, reasoningTokens: 100 }
        ]
      });

      const line = screen.getByRole('button', {
        name: 'Economy + Standard. Cost $0.09. 2 calls. 400 fresh prompt tokens, 2,100 read from cache.'
      });
      expect(line.textContent).not.toMatch(/processed/);
      expect(line.querySelector('.pm-ws-usage-fallback')?.textContent).toBe('Standard');
      expect(screen.getByText('Economy was busy; retried at Standard.')).toBeTruthy();
      expect(screen.queryByRole('tooltip')).toBeNull();

      fireEvent.focus(line);
      expect(line.getAttribute('aria-describedby')).toBe(screen.getByRole('tooltip').id);
      expect(details().getByRole('table', { name: 'Usage by call' })).toBeTruthy();
      expect(details().getByRole('rowheader', { name: '1. Capability call' })).toBeTruthy();
      expect(details().getByRole('rowheader', { name: '2. Reply' })).toBeTruthy();
      expect(totalRow()).toEqual(['400', '2,100', '700', '$0.09']);
      expect(details().getByText('3,200 tokens processed')).toBeTruthy();
      expect(details().getByText(/Out includes 300 reasoning tokens/)).toBeTruthy();
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('tooltip')).toBeNull();
    });

    it('shows measured zero and leaves plain Standard implicit', () => {
      renderUsage({
        inferenceCalls: [{ purpose: 'reply', calledServiceTier: 'standard', billedCostUsd: 0,
          promptTokens: 90, cachedPromptTokens: 0, outputTokens: 10, reasoningTokens: 0 }]
      });
      expect(trigger().getAttribute('aria-label')).toBe('Cost $0.00. 90 fresh prompt tokens, 0 read from cache.');
      expect(trigger().textContent).toContain('0 cached');
      expect(trigger().textContent).not.toMatch(/Standard|call/);
      fireEvent.click(trigger());
      expect(totalRow()).toEqual(['90', '0', '10', '$0.00']);
      expect(details().getByText(/Out includes 0 reasoning tokens/)).toBeTruthy();
      fireEvent.click(trigger());
      expect(screen.queryByRole('tooltip')).toBeNull();
    });

    it('keeps unavailable measurements out of whole-turn totals without filling gaps from legacy usage', () => {
      renderUsage({
        usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150, cachedTokens: 50, costUsd: 0.015, requestCount: 1 },
        inferenceCalls: [
          { purpose: 'reply', calledServiceTier: 'economy', reportedServiceTier: 'standard', billedCostUsd: 0.015,
            promptTokens: 100, cachedPromptTokens: 50, outputTokens: 50, reasoningTokens: 14 },
          { purpose: 'capability', promptTokens: 30, cachedPromptTokens: 40, outputTokens: 15, reasoningTokens: 25 }
        ]
      });
      expect(trigger().getAttribute('aria-label')).toBe('Standard + Unknown tier. 2 calls. Fresh prompt tokens unavailable.');
      fireEvent.mouseEnter(trigger().parentElement!);
      expect(details().getByText('195 tokens processed')).toBeTruthy();
      expect(totalRow()).toEqual(['—Not reported', '—Not reported', '65', '—Not reported']);
      expect(details().getByText('14 reasoning')).toBeTruthy();
      expect(details().queryByText(/25 reasoning/)).toBeNull();
    });

    it.each([2_400, 0])('preserves the recorded processed and cached numbers in a legacy tooltip (%s cached)', cachedTokens => {
      renderUsage({
        usage: { promptTokens: 8_000, completionTokens: 500, totalTokens: 8_500,
          requestCount: 2, cachedTokens, cacheWriteTokens: 0, costUsd: 0.123 }
      });
      expect(trigger().textContent).toBe('2 calls');
      fireEvent.focus(trigger());
      expect(details().getByText('Reported tokens processed: 8,500.')).toBeTruthy();
      expect(details().getByText(`Reported cache reads: ${cachedTokens.toLocaleString()} tokens. Reported cache writes: 0 tokens.`)).toBeTruthy();
      expect(details().queryByRole('table')).toBeNull();
      expect(screen.getByRole('tooltip').textContent).not.toContain('$0.123');
    });

    it('says whose key a BYOK reply billed, never $0.00, with the host’s estimate marked (#88)', () => {
      const call = { purpose: 'reply' as const, calledServiceTier: 'standard' as const, billedCostUsd: 0, promptTokens: 4414,
        cachedPromptTokens: 0, cacheWriteTokens: 4401, outputTokens: 4, byok: true, servedProvider: 'Anthropic' };
      const view = (text: string) => ({ text, figure: '≈ $0.0055', payer: 'your Anthropic key', approximate: true, complete: true, byok: true, parts: [], estimatedCalls: 1, unavailableCalls: 0 });
      renderUsage({
        inferenceCalls: [call],
        costView: { total: view('≈ $0.0055, estimated, billed to your Anthropic key'), calls: [view('≈ $0.0055, estimated, billed to your Anthropic key')] }
      });
      expect(trigger().getAttribute('aria-label')).toBe('Cost ≈ $0.0055, estimated, billed to your Anthropic key. 4,414 fresh prompt tokens, 0 read from cache.');
      expect(trigger().textContent).not.toContain('$0.00 ');
      fireEvent.focus(trigger());
      expect(totalRow()).toEqual(['4,414', '0', '4', '≈ $0.0055your Anthropic key']);
      expect(details().getAllByLabelText('≈ $0.0055, estimated, billed to your Anthropic key')).toHaveLength(2);
      expect(trigger().textContent).toContain('≈ $0.0055 · your Anthropic key');
      expect(details().getByText(/or to your own provider key when you bring one/)).toBeTruthy();
    });

    it('prices nothing it was not sent: a BYOK reply without the host’s view reads unavailable, never zero', () => {
      renderUsage({ inferenceCalls: [{ purpose: 'reply', billedCostUsd: 0, promptTokens: 14, cachedPromptTokens: 0,
        cacheWriteTokens: 0, outputTokens: 2, byok: true, servedProvider: 'OpenAI' }] });
      expect(trigger().getAttribute('aria-label')).toContain('Cost unavailable, billed to your OpenAI key.');
      expect(trigger().getAttribute('aria-label')).not.toContain('Cost Cost');
    });

    it('leaves replies with no usage evidence without a usage stop', () => {
      renderUsage({});
      expect(trigger()).toBeNull();
    });
  });

  it('renders excerpt revisions as participant-neutral thread dividers', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          id: 'revision-2',
          role: 'system',
          kind: 'divider',
          participant: 'session',
          artifact: 'excerpt_revision',
          excerptVersion: 2,
          content: 'Excerpt v2 pinned · chapter-two.md · retired: Cliché',
          timestamp: 2
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(screen.getByRole('separator').textContent).toContain('Excerpt v2 pinned');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders persona-requested dictionary evidence as a compact expandable artifact', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('# liminal\nThreshold-toned.'),
          artifact: 'dictionary_lookup',
          toolId: undefined,
          toolLabel: "Writer's Dictionary",
          reportTurnId: undefined,
          capability: {
            operation: 'dictionary.lookup',
            status: 'success',
            requestSummary: 'liminal',
            requestedByPersonaId: 'jill',
            invokedBy: { kind: 'host' }
          }
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(screen.getByText("Writer's Dictionary · liminal · requested by Jill")).toBeTruthy();
    expect(screen.getByText('success')).toBeTruthy();
    expect(document.querySelector('details.pm-ws-capability-artifact')).toBeTruthy();
    expect(document.body.textContent).not.toContain('prose-minion-tool-call');
  });

  it('keeps full-entry timing and partial failures inspectable', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('# Full entry'),
          artifact: 'dictionary_full_entry',
          toolId: undefined,
          toolLabel: "Writer's Dictionary",
          reportTurnId: undefined,
          capability: {
            operation: 'dictionary.full-entry',
            status: 'partial',
            requestSummary: 'liminal',
            requestedByPersonaId: 'jill',
            invokedBy: { kind: 'host' },
            metadata: {
              successCount: 14,
              totalBlocks: 15,
              totalDuration: 1_250,
              partialFailures: ['soundplay-rhyme']
            }
          }
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(screen.getByLabelText('Capability metadata').textContent).toContain('14/15');
    expect(screen.getByLabelText('Capability metadata').textContent).toContain('1.3s');
    expect(screen.getByLabelText('Capability metadata').textContent).toContain('soundplay-rhyme');
  });

  it('renders an analysis focus instead of repeating the tool label', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('The cup remains on the table.'),
          artifact: 'tool_report',
          toolId: 'continuity',
          toolLabel: 'Continuity',
          capability: {
            operation: 'analysis.run',
            status: 'success',
            requestSummary: 'Track the cup.',
            requestedByPersonaId: 'jill',
            invokedBy: { kind: 'host' }
          }
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(screen.getByText('Continuity · Track the cup. · requested by Jill')).toBeTruthy();
    expect(document.body.textContent).not.toContain('Continuity · Continuity');
  });

  it('shows the delivered bytes with numbering even when they exceed the original size', () => {
    render(<WorkshopTurnBubble
      turn={{
        ...assistantTurn('Tea'), artifact: 'resource_read', toolId: undefined, toolLabel: 'Project Resources',
        capability: {
          operation: 'resource.read', status: 'success', requestSummary: 'tea.md',
          requestedByPersonaId: 'jill', invokedBy: { kind: 'host' },
          metadata: { lineNumbers: true, bytes: 5, totalBytes: 3 }
        }
      }}
      quickActionToolId={null} onQuickAction={jest.fn()} onTalkDirectly={jest.fn()} onCopy={jest.fn()} onSave={jest.fn()}
    />);
    expect(screen.getByLabelText('Capability metadata').textContent).toBe('5 bytes delivered with line numbers');
  });

  it('renders project-resource provenance and bounds as an inspectable artifact', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('## Project resource · Raven\nSafe evidence.'),
          artifact: 'resource_read',
          toolId: undefined,
          toolLabel: 'Project Resources',
          reportTurnId: undefined,
          capability: {
            operation: 'resource.read',
            status: 'success',
            requestSummary: 'characters/raven.md',
            requestedByPersonaId: 'jill',
            invokedBy: { kind: 'host' },
            metadata: {
              group: 'characters',
              path: 'characters/raven.md',
              startLine: 41,
              endLine: 80,
              totalLines: 300,
              bytes: 128,
              totalBytes: 512,
              truncated: true
            }
          }
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    expect(screen.getByText('Project Resources · characters/raven.md · requested by Jill')).toBeTruthy();
    expect(screen.getByLabelText('Capability metadata').textContent).toContain('lines 41–80 of 300');
    expect(screen.getByLabelText('Capability metadata').textContent).toContain('128 of 512 bytes read');
    expect(screen.getByLabelText('Capability metadata').textContent).toContain('project-resource limits');
    expect(screen.queryByRole('button', { name: /talk directly/i })).toBeNull();
  });

  it.each([[undefined, 1], [true, 0]] as const)('calls a reply cut short only when it holds the participant\'s words (noMessage: %s)', (noMessage, notices) => {
    render(
      <WorkshopTurnBubble
        turn={{ ...assistantTurn('The model spent it all thinking.'), truncated: true, noMessage }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );
    expect(screen.queryAllByText(/hit the max-token limit and was truncated/)).toHaveLength(notices);
  });

  it('names a token limit, not project-resource limits, for a truncated dictionary result', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('# liminal'),
          reportTurnId: undefined,
          capability: {
            operation: 'dictionary.lookup',
            status: 'partial',
            requestSummary: 'liminal',
            requestedByPersonaId: 'jill',
            invokedBy: { kind: 'host' },
            metadata: { truncated: true }
          }
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    const metadata = screen.getByLabelText('Capability metadata').textContent;
    expect(metadata).toContain('Result reached its response-token limit');
    expect(metadata).not.toContain('project-resource limits');
  });

  it('distinguishes catalog-path search from file-content search', () => {
    render(
      <WorkshopTurnBubble
        turn={{
          ...assistantTurn('## Project resource search · “Micah”'),
          artifact: 'resource_search',
          toolId: undefined,
          toolLabel: 'Project Resources',
          reportTurnId: undefined,
          capability: {
            operation: 'resource.search',
            status: 'success',
            requestSummary: '“Micah” in characters',
            requestedByPersonaId: 'jill',
            invokedBy: { kind: 'host' },
            metadata: {
              group: 'characters',
              searchMode: 'catalog',
              catalogEntriesScanned: 98,
              filesScanned: 0,
              bytesScanned: 0,
              matchCount: 1,
              truncated: false
            }
          }
        }}
        quickActionToolId={null}
        onQuickAction={jest.fn()}
        onTalkDirectly={jest.fn()}
        onCopy={jest.fn()}
        onSave={jest.fn()}
      />
    );

    const metadata = screen.getByLabelText('Capability metadata').textContent;
    expect(metadata).toContain('98 configured paths searched');
    expect(metadata).toContain('1 match found');
    expect(metadata).not.toContain('0 configured files searched');
    expect(metadata).not.toContain('0 bytes searched');
  });
});

describe('WorkshopTurnBubble Rewind action (ADR 2026-09-30 §4)', () => {
  const noop = () => undefined;
  const hostReply: WorkshopTurn = {
    id: 'turn-4-assistant-1',
    role: 'assistant',
    kind: 'message',
    participant: 'host',
    artifact: 'persona_message',
    personaId: 'jill',
    personaLabel: 'Jill',
    content: 'A host reply.',
    timestamp: 0,
    excerptVersion: 1
  };
  const writerMessage: WorkshopTurn = {
    id: 'turn-3-user-1',
    role: 'user',
    kind: 'message',
    participant: 'writer',
    artifact: 'persona_message',
    content: 'What does the cup mean?',
    timestamp: 0,
    excerptVersion: 1
  };
  const renderBubble = (
    turn: WorkshopTurn,
    props: Partial<React.ComponentProps<typeof WorkshopTurnBubble>> = {}
  ) => render(
    <WorkshopTurnBubble
      turn={turn}
      quickActionToolId={null}
      onQuickAction={noop}
      onTalkDirectly={noop}
      onCopy={noop}
      onSave={noop}
      {...props}
    />
  );

  it('offers Rewind on an agent reply and calls back with the turn', () => {
    const onRewind = jest.fn();
    renderBubble(hostReply, { rewindability: { available: true }, onRewind });

    const action = screen.getByRole('button', { name: /Rewind to here/ });
    expect((action as HTMLButtonElement).disabled).toBe(false);
    expect(action.getAttribute('title')).toBe('Keep this reply and remove everything after it');
    fireEvent.click(action);
    expect(onRewind).toHaveBeenCalledWith(hostReply);
  });

  it('gives a writer message its own footer, where rewinding is an edit', () => {
    const onRewind = jest.fn();
    const { container } = renderBubble(writerMessage, {
      rewindability: { available: true },
      onRewind
    });

    expect(container.querySelector('.pm-ws-turn-user .pm-ws-turn-actions-writer')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Edit from here/ }));
    expect(onRewind).toHaveBeenCalledWith(writerMessage);
  });

  it('edits a widget-commit message in its widget, not the composer (Sprint 03 kickoff decision 3)', () => {
    const onRewind = jest.fn();
    const widgetMessage: WorkshopTurn = {
      ...writerMessage,
      widgetCommit: {
        widgetId: 'gesture-playground',
        widgetConfigId: 'wc-1',
        rail: 'thread-artifact',
        artifactId: 'ta-2',
        selectionCount: 1
      }
    };
    renderBubble(widgetMessage, { rewindability: { available: true }, onRewind });

    const action = screen.getByRole('button', { name: /Edit from here/ });
    expect(action.getAttribute('title'))
      .toBe('Remove this message and everything after it; its widget reopens so you can send it again');
    expect(screen.queryByRole('button', { name: /Rewind to here/ })).toBeNull();
    fireEvent.click(action);
    expect(onRewind).toHaveBeenCalledWith(widgetMessage);
  });

  it.each([
    ['before-rewind-support', 'Saved before rewind support'],
    ['before-directive-change', "Can't cross a prose directive change yet"],
    ['busy', 'Wait for the current response to finish']
  ] as const)('disables the action with its reason when the host says %s', (reason, text) => {
    const onRewind = jest.fn();
    renderBubble(hostReply, { rewindability: { available: false, reason }, onRewind });

    const action = screen.getByRole('button', { name: /Rewind to here/ });
    expect((action as HTMLButtonElement).disabled).toBe(true);
    expect(action.getAttribute('title')).toBe(text);
    fireEvent.click(action);
    expect(onRewind).not.toHaveBeenCalled();
  });

  it('pauses an available action while the room is busy, with the paused reason', () => {
    renderBubble(hostReply, {
      rewindability: { available: true },
      rewindPausedReason: 'Wait for the current session change to finish',
      onRewind: jest.fn()
    });

    const action = screen.getByRole('button', { name: /Rewind to here/ }) as HTMLButtonElement;
    expect(action.disabled).toBe(true);
    expect(action.getAttribute('title')).toBe('Wait for the current session change to finish');
  });

  it('offers nothing where the host published no verdict', () => {
    renderBubble(hostReply, { onRewind: jest.fn() });
    expect(screen.queryByRole('button', { name: /Rewind to here/ })).toBeNull();
  });

  describe('Branch action (ADR 2026-09-30 §7)', () => {
    it('sits beside Rewind on an agent reply and calls back with the turn', () => {
      const onBranch = jest.fn();
      renderBubble(hostReply, {
        rewindability: { available: true },
        onRewind: jest.fn(),
        branchability: { available: true },
        onBranch
      });

      const footer = screen.getByRole('button', { name: /Rewind to here/ }).parentElement!;
      const action = screen.getByRole('button', { name: /Branch from here/ });
      expect(action.parentElement).toBe(footer);
      expect(action.getAttribute('title'))
        .toBe('Open an unsaved tab ending with this reply');
      fireEvent.click(action);
      expect(onBranch).toHaveBeenCalledWith(hostReply);
    });

    it('sits beside Edit in a writer message\'s footer', () => {
      const onBranch = jest.fn();
      const { container } = renderBubble(writerMessage, {
        rewindability: { available: true },
        onRewind: jest.fn(),
        branchability: { available: true },
        onBranch
      });

      const footer = container.querySelector('.pm-ws-turn-actions-writer')!;
      expect(footer.querySelector('.pm-ws-rewind-action')).not.toBeNull();
      expect(footer.querySelector('.pm-ws-branch-action')?.getAttribute('title'))
        .toBe('Open an unsaved tab before this message and edit its text there');
      fireEvent.click(screen.getByRole('button', { name: /Branch from here/ }));
      expect(onBranch).toHaveBeenCalledWith(writerMessage);
    });

    it('stands alone where only Branch has a verdict, as on the latest reply', () => {
      const { container } = renderBubble(writerMessage, {
        branchability: { available: true },
        onBranch: jest.fn()
      });

      expect(screen.queryByRole('button', { name: /Edit from here/ })).toBeNull();
      expect(container.querySelector('.pm-ws-turn-actions-writer .pm-ws-branch-action')).not.toBeNull();
    });

    it.each([
      ['before-rewind-support', 'Saved before rewind support'],
      ['before-directive-change', "Can't cross a prose directive change yet"],
      ['busy', 'Wait for the current response to finish']
    ] as const)('disables the action with the host reason when it says %s', (reason, text) => {
      const onBranch = jest.fn();
      renderBubble(hostReply, { branchability: { available: false, reason }, onBranch });

      const action = screen.getByRole('button', { name: /Branch from here/ }) as HTMLButtonElement;
      expect(action.disabled).toBe(true);
      expect(action.getAttribute('title')).toBe(text);
      fireEvent.click(action);
      expect(onBranch).not.toHaveBeenCalled();
    });

    it('pauses with the room-wide reason during a session change', () => {
      renderBubble(hostReply, {
        branchability: { available: true },
        branchPausedReason: 'Wait for the current session change to finish',
        onBranch: jest.fn()
      });

      const action = screen.getByRole('button', { name: /Branch from here/ }) as HTMLButtonElement;
      expect(action.disabled).toBe(true);
      expect(action.getAttribute('title')).toBe('Wait for the current session change to finish');
    });
  });
});

describe('WorkshopTurnBubble Bookmark toggle (ADR 2026-11-03 D5)', () => {
  const noop = () => undefined;
  const base: WorkshopTurn = {
    id: 'turn-4-assistant-1',
    role: 'assistant',
    kind: 'message',
    participant: 'host',
    artifact: 'persona_message',
    personaId: 'jill',
    personaLabel: 'Jill',
    content: 'A host reply.',
    timestamp: 0,
    excerptVersion: 1
  };
  const writer: WorkshopTurn = {
    ...base,
    id: 'turn-3-user-1',
    role: 'user',
    participant: 'writer',
    personaId: undefined,
    personaLabel: undefined,
    content: 'What does the cup mean?'
  };
  const renderBubble = (
    turn: WorkshopTurn,
    props: Partial<React.ComponentProps<typeof WorkshopTurnBubble>> = {}
  ) => render(
    <WorkshopTurnBubble
      turn={turn}
      quickActionToolId={null}
      onQuickAction={noop}
      onTalkDirectly={noop}
      onCopy={noop}
      onSave={noop}
      onToggleBookmark={jest.fn()}
      {...props}
    />
  );

  it.each<[string, WorkshopTurn]>([
    ['a host reply', base],
    ['a guest reply', { ...base, participant: 'guest', personaId: 'margot', personaLabel: 'Margot' }],
    ['a tool report', { ...base, kind: 'tool_run', participant: 'tool', artifact: 'tool_report', toolId: 'prose', toolLabel: 'Prose', personaId: undefined }],
    ['a capability card', {
      ...base,
      kind: 'tool_run',
      participant: 'tool',
      artifact: 'resource_read',
      personaId: undefined,
      toolLabel: 'Project resources',
      capability: {
        operation: 'resource.read',
        status: 'success',
        requestSummary: 'notes/lantern.md',
        requestedByPersonaId: 'jill',
        invokedBy: { kind: 'host' }
      }
    }],
    ['a writer message', writer]
  ])('offers the toggle on %s', (_label, turn) => {
    renderBubble(turn);
    expect(screen.getByRole('button', { name: 'Bookmark' })).toBeTruthy();
  });

  it.each<[string, WorkshopTurn]>([
    ['a session divider', { ...base, role: 'system', kind: 'divider', participant: 'session', artifact: 'session_resume' }],
    ['an excerpt revision', { ...base, role: 'system', kind: 'divider', participant: 'session', artifact: 'excerpt_revision' }],
    ['a direct tool-run request', { ...writer, kind: 'tool_run', artifact: 'tool_request', toolId: 'prose', toolLabel: 'Prose' }]
  ])('offers nothing on %s', (_label, turn) => {
    renderBubble(turn);
    expect(screen.queryByRole('button', { name: /^Bookmark/ })).toBeNull();
  });

  it('offers nothing without a handler', () => {
    renderBubble(base, { onToggleBookmark: undefined });
    expect(screen.queryByRole('button', { name: /^Bookmark/ })).toBeNull();
  });

  it('posts the change it shows, and reflects the host\'s answer in aria-pressed and its label', () => {
    const onToggleBookmark = jest.fn();
    const { rerender } = renderBubble(base, { onToggleBookmark });

    const toggle = screen.getByRole('button', { name: 'Bookmark' });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle);
    expect(onToggleBookmark).toHaveBeenCalledWith('turn-4-assistant-1', true);

    rerender(
      <WorkshopTurnBubble
        turn={base}
        quickActionToolId={null}
        onQuickAction={noop}
        onTalkDirectly={noop}
        onCopy={noop}
        onSave={noop}
        bookmarked
        onToggleBookmark={onToggleBookmark}
      />
    );
    const pressed = screen.getByRole('button', { name: 'Bookmarked' });
    expect(pressed.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(pressed);
    expect(onToggleBookmark).toHaveBeenLastCalledWith('turn-4-assistant-1', false);
  });

  it('sits in the writer message\'s footer when nothing else does', () => {
    const { container } = renderBubble(writer);
    expect(container.querySelector('.pm-ws-turn-actions-writer .pm-ws-bookmark-toggle')).not.toBeNull();
  });

  it('is disabled while the room is locked, and sends nothing', () => {
    const onToggleBookmark = jest.fn();
    renderBubble(base, { bookmarkDisabled: true, onToggleBookmark });

    const toggle = screen.getByRole('button', { name: 'Bookmark' }) as HTMLButtonElement;
    expect(toggle.disabled).toBe(true);
    fireEvent.click(toggle);
    expect(onToggleBookmark).not.toHaveBeenCalled();
  });
});
