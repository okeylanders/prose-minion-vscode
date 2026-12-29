/**
 * @jest-environment jsdom
 */

import * as React from 'react';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { SettingsOverlay } from '@components/SettingsOverlay';

jest.mock('@hooks/useVSCodeApi');
beforeEach(() => jest.mocked(useVSCodeApi).mockReturnValue(createMockVSCode()));

type OverlayOverrides = Partial<React.ComponentProps<typeof SettingsOverlay>>;

describe('SettingsOverlay', () => {
  afterEach(cleanup);

  const picker = (label: string) => screen.getByRole('button', { name: name => name.toLowerCase().startsWith('browse ' + label.toLowerCase()) });
  const openPicker = (label: string) => {
    fireEvent.click(picker(label));
    return within(screen.getByRole('dialog'));
  };

  const renderOverlay = (overrides: OverlayOverrides = {}) => {
    const onModelChange = jest.fn();
    const onFollowModel = jest.fn();
    const updateSetting = jest.fn();
    const emptySettingsHook = {
      settings: new Proxy({}, { get: () => '' }),
      updateSetting
    };

    render(
      <SettingsOverlay
        unsavedSessions={{ rows: [], busy: false, error: undefined, refresh: jest.fn(), open: jest.fn(), remove: jest.fn(), receive: jest.fn() }}
        focusUnsavedSessions={false}
        supportCopyStatus="idle"
        onCopySupportEmail={jest.fn()}
        visible
        onClose={jest.fn()}
        vscode={{ postMessage: jest.fn(), getState: jest.fn(), setState: jest.fn() }}
        modelsSettings={{
          ...emptySettingsHook,
          requestModelData: jest.fn(),
          settings: {
            assistantModel: 'anthropic/claude-sonnet-5',
            dictionaryModel: 'anthropic/claude-haiku-4.5',
            contextModel: 'openai/gpt-5.4',
            categoryModel: 'anthropic/claude-sonnet-5',
            widgetModel: 'anthropic/claude-sonnet-5',
            includeCraftGuides: true,
            temperature: 0.7,
            maxTokens: 10_000,
            claudeCacheTtl: '5m',
            applyContextWindowTrimming: true
          }
        } as any}
        tokensSettings={emptySettingsHook as any}
        tokenTracking={{ resetTokens: jest.fn() } as any}
        contextPathsSettings={emptySettingsHook as any}
        contextPathsSuggestion={{ phase: 'idle', ticked: [], everyGroupEmpty: false, requestStatus: jest.fn(), suggest: jest.fn(), dismiss: jest.fn() } as any}
        wordFrequencySettings={emptySettingsHook as any}
        wordSearchSettings={emptySettingsHook as any}
        modelOptions={[
          { id: 'anthropic/claude-sonnet-5', label: 'Claude Sonnet 5' },
          { id: 'anthropic/claude-haiku-4.5', label: 'Claude Haiku 4.5' }
        ] as any}
        modelSelections={{
          assistant: 'anthropic/claude-sonnet-5',
          dictionary: 'anthropic/claude-haiku-4.5',
          context: 'openai/gpt-5.4',
          category: 'anthropic/claude-sonnet-5',
          widget: 'anthropic/claude-sonnet-5'
        }}
        onModelChange={onModelChange}
        followingModelScopes={['lightbox']}
        onFollowModel={onFollowModel}
        publishing={{
          preset: 'none',
          trimKey: '',
          genres: [],
          onPresetChange: jest.fn(),
          onTrimChange: jest.fn()
        }}
        apiKey={{
          input: '',
          hasSavedKey: false,
          onInputChange: jest.fn(),
          onSave: jest.fn(),
          onDelete: jest.fn()
        }}
        {...overrides}
      />
    );
    return { onModelChange, onFollowModel, updateSetting };
  };

  it('surfaces the dedicated Widget Model selection', () => {
    const { onModelChange, updateSetting } = renderOverlay();

    expect(picker('Widget Model').textContent).toContain('Claude Sonnet 5');
    const widget = openPicker('Widget Model');
    fireEvent.click(widget.getByRole('button', { name: /^Claude Haiku 4.5/ }));
    fireEvent.click(widget.getByRole('button', { name: 'Done' }));
    expect(onModelChange).toHaveBeenCalledWith('widget', 'anthropic/claude-haiku-4.5');
    const cacheSelect = screen.getByText('Claude Cache Duration').closest('label')?.querySelector('select')!;
    expect(cacheSelect.value).toBe('5m');
    fireEvent.change(cacheSelect, { target: { value: '1h' } });
    expect(updateSetting).toHaveBeenCalledWith('claudeCacheTtl', '1h');
    expect(screen.getByText(/one-hour writes cost 2×/)).toBeTruthy();
  });

  /** Proofread's own model (Draft Edit Slice 1, ADR 2026-10-21 D6): an own scope, so no "Same as" choice. */
  it('surfaces the Proofread Model selection on the proofread scope, following nothing', () => {
    const PROOFREAD = 'placeholder/proofread-model';
    const { onModelChange, onFollowModel } = renderOverlay({
      modelOptions: [
        { id: 'anthropic/claude-sonnet-5', label: 'Claude Sonnet 5' },
        { id: PROOFREAD, label: 'Proofread placeholder' }
      ] as never,
      modelSelections: { assistant: 'anthropic/claude-sonnet-5', proofread: PROOFREAD }
    });

    expect(picker('Proofread Model').textContent).toContain('Proofread placeholder');
    const proofread = openPicker('Proofread Model');
    expect(proofread.queryByRole('button', { name: /Same as/ })).toBeNull();
    expect(screen.getByText(/Runs Proofread from the editor’s right-click menu/)).toBeTruthy();

    fireEvent.click(proofread.getByRole('button', { name: /^Claude Sonnet 5/ }));
    expect(onModelChange).toHaveBeenCalledWith('proofread', 'anthropic/claude-sonnet-5');
    expect(onFollowModel).not.toHaveBeenCalled();
  });

  it('explains on the assistant model row that pinned Workshop sessions keep their model', () => {
    renderOverlay();
    const row = screen.getByText('Assistant Model (Prose / Dialogue)').closest('.settings-label');
    expect(row?.textContent).toContain('Pinned Workshop sessions keep their own model.');
  });

  /** The Lightbox's own model (Slice 4L): placeholder ids for the Workshop's and the Lightbox's. */
  describe('the Lightbox Model row (Slice 4L)', () => {
    const WORKSHOP = 'placeholder/workshop-model';
    const LIGHTBOX = 'placeholder/lightbox-model';
    const modelOptions = [
      { id: WORKSHOP, label: 'Workshop placeholder' },
      { id: LIGHTBOX, label: 'Lightbox placeholder' }
    ];

    it('shows "Same as Workshop" with the Workshop’s model while the Lightbox has none of its own', () => {
      renderOverlay({ modelOptions, modelSelections: { assistant: WORKSHOP, lightbox: WORKSHOP }, followingModelScopes: ['lightbox'] });

      expect(picker('Lightbox Model').textContent).toBe('Same as Workshop (Workshop placeholder)');
      expect(openPicker('Lightbox Model').getByRole('button', { name: /^Same as Workshop/ }).getAttribute('aria-pressed')).toBe('true');
      expect(screen.getByText(/uses the Assistant Model above and follows it when it changes/)).toBeTruthy();
    });

    it('picks a model of its own on the lightbox scope, and goes back with "Same as Workshop"', () => {
      const { onModelChange, onFollowModel } = renderOverlay({
        modelOptions, modelSelections: { assistant: WORKSHOP, lightbox: LIGHTBOX }, followingModelScopes: []
      });

      expect(picker('Lightbox Model').textContent).toBe('Lightbox placeholder');
      const lightbox = openPicker('Lightbox Model');
      fireEvent.click(lightbox.getByRole('button', { name: /^Workshop placeholder/ }));
      expect(onModelChange).toHaveBeenLastCalledWith('lightbox', WORKSHOP);
      expect(onModelChange).not.toHaveBeenCalledWith('assistant', expect.anything());

      fireEvent.click(lightbox.getByRole('button', { name: /^Same as Workshop/ }));
      expect(onFollowModel).toHaveBeenCalledWith('lightbox');
      expect(onModelChange).toHaveBeenCalledTimes(1);
    });

    it('gives Craft Flags a row of its own that follows the Workshop until picked, apart from the Lightbox (Draft Edit Slice 3c)', () => {
      const CRAFT = 'placeholder/craft-model';
      const { onModelChange, onFollowModel } = renderOverlay({
        modelOptions: [...modelOptions, { id: CRAFT, label: 'Craft placeholder' }],
        modelSelections: { assistant: WORKSHOP, lightbox: LIGHTBOX, craft: WORKSHOP },
        followingModelScopes: ['craft']
      });
      expect(picker('Craft Flags Model').textContent).toBe('Same as Workshop (Workshop placeholder)');
      expect(picker('Lightbox Model').textContent).toBe('Lightbox placeholder');
      const craft = openPicker('Craft Flags Model');
      fireEvent.click(craft.getByRole('button', { name: /^Craft placeholder/ }));
      expect(onModelChange).toHaveBeenLastCalledWith('craft', CRAFT);
      fireEvent.click(craft.getByRole('button', { name: /^Same as Workshop/ }));
      expect(onFollowModel).toHaveBeenCalledWith('craft');
      expect(onModelChange).not.toHaveBeenCalledWith('lightbox', expect.anything());
    });

    it('locks the Cadence model picker during an active Listen without locking other model settings', () => {
      renderOverlay({ cadenceRunning: true });
      expect(picker('Cadence model (Rhythm reading)').hasAttribute('disabled')).toBe(true);
      expect(picker('Assistant Model').hasAttribute('disabled')).toBe(false);
    });

    it('shows the Cadence model (Rhythm reading) following Workshop and sends picks and resets on the cadence scope', () => {
      const { onModelChange, onFollowModel } = renderOverlay({
        modelOptions, modelSelections: { assistant: WORKSHOP, cadence: WORKSHOP }, followingModelScopes: ['cadence']
      });
      expect(picker('Cadence model (Rhythm reading)').textContent).toBe('Same as Workshop (Workshop placeholder)');
      const dialog = openPicker('Cadence model (Rhythm reading)');
      expect(dialog.getByRole('button', { name: /^Same as Workshop/ }).getAttribute('aria-pressed')).toBe('true');
      fireEvent.click(dialog.getByRole('button', { name: /^Lightbox placeholder/ }));
      expect(onModelChange).toHaveBeenCalledWith('cadence', LIGHTBOX);
      fireEvent.click(dialog.getByRole('button', { name: /^Same as Workshop/ }));
      expect(onFollowModel).toHaveBeenCalledWith('cadence');
    });

    it('gives the helper a row that follows Proofread, not the Workshop, until picked (ADR 2026-11-05 D3)', () => {
      const PROOFREAD = 'placeholder/proofread-model';
      const HELPER = 'placeholder/helper-model';
      const { onModelChange, onFollowModel } = renderOverlay({
        modelOptions: [...modelOptions, { id: PROOFREAD, label: 'Proofread placeholder' }, { id: HELPER, label: 'Helper placeholder' }],
        modelSelections: { assistant: WORKSHOP, proofread: PROOFREAD, helper: PROOFREAD },
        followingModelScopes: ['helper']
      });
      expect(picker('Helper Model').textContent).toBe('Same as Proofread (Proofread placeholder)');
      const helper = openPicker('Helper Model');
      fireEvent.click(helper.getByRole('button', { name: /^Helper placeholder/ }));
      expect(onModelChange).toHaveBeenLastCalledWith('helper', HELPER);
      fireEvent.click(helper.getByRole('button', { name: /^Same as Proofread/ }));
      expect(onFollowModel).toHaveBeenCalledWith('helper');
      expect(onModelChange).not.toHaveBeenCalledWith('proofread', expect.anything());
    });

    it('offers no "Same as" choice on a scope that follows nothing', () => {
      renderOverlay({ modelOptions, modelSelections: { assistant: WORKSHOP } });

      expect(picker('Assistant Model').textContent).toBe('Workshop placeholder');
      const assistant = openPicker('Assistant Model');
      expect(assistant.queryByRole('button', { name: /^Same as/ })).toBeNull();
    });
  });
});
