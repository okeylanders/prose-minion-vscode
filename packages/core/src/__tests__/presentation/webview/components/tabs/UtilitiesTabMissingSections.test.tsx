/** @jest-environment jsdom */
/** A fast entry's missing sections: shown beside that entry, and gone with it (ADR 2026-07-10, addendum 2026-12-22b T10). */
import * as React from 'react';
import { act, render, screen } from '@testing-library/react';
import { UtilitiesTab } from '@components/tabs/UtilitiesTab';
import { useDictionary, type UseDictionaryReturn } from '@hooks/domain/useDictionary';
import { useDictionaryHistory } from '@hooks/domain/useDictionaryHistory';
import { useSelection } from '@hooks/domain/useSelection';
import { useSettings } from '@hooks/domain/useSettings';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { MessageType } from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

const NOTE = '1 of 16 sections is missing. Definition: The model wrote nothing.';

it('shows the note with its entry, and drops it when another entry takes the screen', () => {
  const vscode = createMockVSCode();
  (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  let dictionary!: UseDictionaryReturn;
  function Harness() {
    dictionary = useDictionary();
    const history = useDictionaryHistory(dictionary);
    return <UtilitiesTab vscode={vscode} dictionary={dictionary} dictionaryHistory={history} selection={useSelection()} settings={useSettings()} />;
  }
  render(<Harness />);
  const land = (result: string, missingSections?: string) => act(() => dictionary.handleFastGenerateResult({
    type: MessageType.FAST_GENERATE_DICTIONARY_RESULT, source: 'extension.dictionary', timestamp: 1,
    payload: { word: 'threshold', result, modelIds: [], ...(missingSections && { missingSections }),
      metadata: { totalDuration: 1, blockDurations: {}, partialFailures: [], successCount: 15, totalBlocks: 16 } }
  }));
  land('# Threshold', NOTE);
  expect(screen.getByText(NOTE)).toBeTruthy();
  land('# Doorway');
  expect(screen.queryByText(NOTE)).toBeNull();
});
