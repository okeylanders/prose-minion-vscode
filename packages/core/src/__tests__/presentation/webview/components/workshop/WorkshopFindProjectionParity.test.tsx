/** @jest-environment jsdom */

import * as React from 'react';
import { render } from '@testing-library/react';
import { WorkshopTurnBubble } from '@components/workshop/WorkshopTurnBubble';
import { workshopFindHtmlTextRuns } from '@/presentation/webview/utils/workshopFindHighlights';
import { workshopFindTurnText, findWorkshopChatTurns } from '@/application/services/workshop/transcript/WorkshopFindInChat';
import type { WorkshopTurn } from '@messages';

it('finds the same visible prose in the ledger and the rendered parts of a reply', () => {
  const first = 'The **Caf&eacute;** &amp; [the clock](https://example.org/fixture-target) stood still.';
  const last = '<span title="fixture attribute">Another tick.</span> ' +
    '<span hidden>fixture hidden words</span>Then the clock struck.\n\n<xmp>discarded fixture text</xmp>';
  const content = first + '\n\n' + last;
  const turn: WorkshopTurn = {
    id: 'split-reply', kind: 'message', role: 'assistant', participant: 'host',
    artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill',
    content, replyPartStarts: [content.indexOf(last)], timestamp: 1, excerptVersion: 1
  };
  const { container } = render(<WorkshopTurnBubble
    turn={turn} quickActionToolId={null} onQuickAction={jest.fn()} onTalkDirectly={jest.fn()}
    onCopy={jest.fn()} onSave={jest.fn()}
  />);

  const parts = Array.from(container.querySelectorAll('.pm-ws-turn-body'));
  expect(parts).toHaveLength(2);
  const paintedText = parts.flatMap(part =>
    workshopFindHtmlTextRuns(part).map(run => run.map(fragment => fragment.text).join(''))
  );
  expect(workshopFindTurnText(turn)).toEqual(paintedText);
  expect(findWorkshopChatTurns([turn], 'the cafe & the clock').hits)
    .toEqual([{ turnId: turn.id, matchCount: 1 }]);
  expect(findWorkshopChatTurns([turn], 'the clock').hits)
    .toEqual([{ turnId: turn.id, matchCount: 2 }]);
  for (const absent of ['fixture-target', 'fixture attribute', 'fixture hidden words', 'discarded fixture text', 'still. Another']) {
    expect(findWorkshopChatTurns([turn], absent).hits).toEqual([]);
  }
});
