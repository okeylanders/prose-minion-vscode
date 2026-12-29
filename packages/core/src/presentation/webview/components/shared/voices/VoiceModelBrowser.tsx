import * as React from 'react';
import type { ReadAloudModelView } from '@messages';
import type { UseReadAloudVoicesReturn } from '@hooks/domain/useReadAloudVoices';
import { formatApproximateUsd } from '@shared/utils/approximateUsd';
import { foldSearchText } from '@shared/utils/foldedTextSearch';
import { VoiceBrowserShell } from './VoiceBrowserShell';

export const VOICE_MODEL_LABEL = 'Voice model (Read aloud)';
const number = (value: number): string => value.toLocaleString('en-US');
const retentionWords: Record<ReadAloudModelView['retention'], string> = { none: 'zero retention', flagged: 'zero retention*', may: 'may keep the text' };

/** Voice models and nothing else, each priced for the measured passage when there is one (ADR 2026-12-29 D8). */
export const VoiceModelBrowser: React.FC<{ voices: UseReadAloudVoicesReturn; onClose: () => void }> = ({ voices, onClose }) => {
  const { models } = voices;
  const passage = models?.status === 'ready' ? models.passage : undefined;
  const [query, setQuery] = React.useState('');
  const [picked, setFilter] = React.useState<string>();
  const filter = picked ?? (passage ? 'fits' : 'all');
  if (models?.status !== 'ready') {
    return <VoiceBrowserShell label={`${VOICE_MODEL_LABEL} browser`} eyebrow={VOICE_MODEL_LABEL} title="Choose a voice model" subtitle="" onClose={onClose}
      search={{ value: query, onChange: setQuery, placeholder: 'Search voice models' }} filters={[]} filter={filter} onFilter={setFilter}>
      <div className="mb-empty" role="status">{models?.status === 'unavailable'
        ? <>The list of voice models couldn’t be loaded from OpenRouter. <button type="button" className="pm-cad-link" onClick={voices.loadModels}>Check again</button></>
        : 'Loading the voice models…'}</div>
    </VoiceBrowserShell>;
  }
  const all = models.models;
  const filters = [
    ...(passage ? [{ id: 'fits', label: 'Reads this passage', keep: (model: ReadAloudModelView) => model.fits }] : []),
    { id: 'all', label: 'All', keep: () => true },
    { id: 'zero', label: 'Zero retention', keep: (model: ReadAloudModelView) => model.retention !== 'may' }
  ];
  const wanted = foldSearchText(query.trim());
  const shown = all.filter(filters.find(({ id }) => id === filter)?.keep ?? (() => true))
    .filter(({ id, name }) => !wanted || foldSearchText(`${name} ${id}`).includes(wanted))
    // The chosen one first, then as OpenRouter lists them.
    .sort((a, b) => Number(b.id === models.selected) - Number(a.id === models.selected));
  return <VoiceBrowserShell label={`${VOICE_MODEL_LABEL} browser`} eyebrow={VOICE_MODEL_LABEL} title="Choose a voice model" onClose={onClose}
    subtitle={passage ? `Prices are for this passage: ${number(passage.words)} words, ${number(passage.characters)} characters.` : 'Measure a passage to see what it would cost.'}
    search={{ value: query, onChange: setQuery, placeholder: `Search ${all.length} voice models` }}
    filters={filters.map(({ id, label, keep }) => ({ id, label, count: all.filter(keep).length }))} filter={filter} onFilter={setFilter}
    foot={shown.some(({ retention }) => retention === 'flagged') && <span>* The provider may keep text its safety checks flag</span>}>
    {shown.length === 0 && <div className="mb-empty">No voice models match.</div>}
    <div className="mb-grid">{shown.map(model => {
      const selected = model.id === models.selected;
      return <button key={model.id} type="button" className={`tm-card mb-card pm-voice-model ${selected ? 'selected' : ''}`} aria-pressed={selected}
        onClick={() => { if (!selected) { voices.chooseModel(model.id); } onClose(); }}>
        <span className="mb-card-head"><span className="tm-n">{model.name}</span>
          {passage && <span className="mb-price"><span>{model.usd === undefined ? 'No price' : model.usd === 0 ? 'Free' : formatApproximateUsd(model.usd)}</span>
            <em>{model.usd === undefined ? 'for a passage' : 'this passage'}</em></span>}</span>
        <span className="mb-badges"><span className="mb-badge">{number(model.voices)} {model.voices === 1 ? 'voice' : 'voices'}</span>
          <span className="mb-badge">{model.maxCharacters === undefined ? 'no limit listed' : `up to ${number(model.maxCharacters)} characters`}</span>
          <span className={`mb-badge ${model.retention === 'may' ? 'warn' : ''}`}>{retentionWords[model.retention]}</span></span>
        <span className="tm-d mb-desc">{model.rate}</span>
      </button>;
    })}</div>
  </VoiceBrowserShell>;
};

/** The model on show, and the way to its browser. The panel and Settings share it. */
export const VoiceModelPicker: React.FC<{ voices: UseReadAloudVoicesReturn; name: string | undefined; disabled?: boolean; open: boolean; onOpen: (open: boolean) => void }> =
  ({ voices, name, disabled = false, open, onOpen }) => <div className="model-selector pm-voice-model-field">
    <span className="model-selector-label">{VOICE_MODEL_LABEL}</span>
    <button type="button" className="model-selector-trigger" disabled={disabled} aria-haspopup="dialog"
      aria-label={`${VOICE_MODEL_LABEL}. ${name ?? 'Loading'}`} onClick={() => { voices.loadModels(); onOpen(true); }}>
      <span className="model-selector-current">{name ?? 'Loading…'}</span><span aria-hidden="true">⌄</span></button>
    {open && <VoiceModelBrowser voices={voices} onClose={() => onOpen(false)} />}
  </div>;
