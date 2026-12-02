import * as React from 'react';
import type { CadencePronunciationSheetView } from '@messages';
import { CADENCE_PRONUNCIATION_LIMITS as limits } from '@shared/constants/cadencePronunciationLimits';
import { stressName } from './CadenceSentenceFacts';
import { CadenceBeat } from './CadenceSentences';

interface SheetProps {
  sheet: CadencePronunciationSheetView;
  storedCount: number;
  busy: boolean;
  reading?: boolean;
  onSave: (pattern: string) => void;
  onCancel: () => void;
}

const nextLevel = ['1', '2', '0'] as const;
type Stress = typeof nextLevel[number];

export const CadencePronunciationSheet = ({ sheet, storedCount, busy, reading, onSave, onCancel }: SheetProps) => {
  const [beats, setBeats] = React.useState<Stress[]>(() => [...(sheet.stress || '?')].map((beat, index) =>
    beat === '0' || beat === '1' || beat === '2' ? beat : (index === 0 ? '1' : '0')));
  const firstBeat = React.useRef<HTMLButtonElement>(null);
  const reasonId = React.useId();
  const replacesSounds = sheet.hasPhonemes && beats.length !== sheet.stress.length;
  const fewerReason = beats.length === 1 ? 'Use at least one syllable.' : undefined;
  const moreReason = beats.length >= limits.phonemes ? `Use up to ${limits.phonemes} syllables.` : undefined;
  React.useEffect(() => { firstBeat.current?.focus(); }, []);
  let reason = '';
  if (reading) {
    reason = 'Wait for the reading, or Stop.';
  } else if (!sheet.available) {
    reason = 'Open a folder to keep a pronunciation list.';
  } else if (!sheet.canRemove && storedCount >= limits.entries) {
    reason = `This project's list is full (${limits.entries} words). Remove one to add another.`;
  } else if (beats.length > limits.phonemes) {
    reason = `Use up to ${limits.phonemes} syllables.`;
  } else if (busy) {
    reason = 'Saving the project pronunciation list…';
  }
  return <div className="pm-cad-sheet" role="group" aria-label={`How ${sheet.word} is stressed`} onKeyDown={event => {
    if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); if (!busy) { onCancel(); } }
  }}>
    <h4>How is {sheet.word} said?</h4>
    <p>Press a syllable to change its stress.{sheet.spelling && sheet.spelling !== sheet.word && ` This also covers ${sheet.spelling}.`}</p>
    <div className="pm-cad-sheet-row"><span>Syllables</span>
      <button type="button" className="pm-cad-step" aria-label="One syllable fewer" title={fewerReason} aria-describedby={busy ? reasonId : fewerReason ? reasonId + '-fewer' : undefined} aria-disabled={beats.length === 1 || busy}
        onClick={() => { if (beats.length > 1 && !busy) { setBeats(beats.slice(0, -1)); } }}>−</button>
      <b>{beats.length}</b>
      <button type="button" className="pm-cad-step" aria-label="One syllable more" title={moreReason} aria-describedby={busy ? reasonId : moreReason ? reasonId + '-more' : undefined} aria-disabled={beats.length >= limits.phonemes || busy}
        onClick={() => { if (beats.length < limits.phonemes && !busy) { setBeats([...beats, '0']); } }}>+</button>
    </div>
    {fewerReason && <span id={reasonId + '-fewer'} hidden>{fewerReason}</span>}
    {moreReason && <span id={reasonId + '-more'} hidden>{moreReason}</span>}
    <div className="pm-cad-sheet-row">{beats.map((beat, index) =>
      <button type="button" key={index} ref={index === 0 ? firstBeat : undefined} className="pm-cad-syl" aria-disabled={busy} aria-describedby={busy ? reasonId : undefined}
        aria-label={`Syllable ${index + 1} of ${beats.length}: ${stressName(beat)}. Press to change.`}
        onClick={() => { if (!busy) { setBeats(beats.map((value, i) => i === index ? nextLevel[Number(value)] : value)); } }}>
        <span className="pm-cad-b" aria-hidden="true"><CadenceBeat value={beat} /></span>{stressName(beat)}</button>)}</div>
    {replacesSounds && <p id={reasonId + '-sounds'} role="status">Saving this syllable count replaces the stored sounds with stress alone. Cadence will skip consonant pileups at this word’s edges and any extra syllable in its possessive. To keep the sounds, edit the ARPABET entry in Workspace Settings.</p>}
    <div className="pm-ps-actions">
      <button type="button" className="btn btn-primary" aria-disabled={!!reason} aria-describedby={[reason && reasonId, replacesSounds && reasonId + '-sounds'].filter(Boolean).join(' ') || undefined}
        onClick={() => { if (!reason) { onSave(beats.join(' ')); } }}>Save for this project</button>
      <button type="button" className="btn btn-secondary" aria-disabled={busy} aria-describedby={busy ? reasonId : undefined} onClick={() => { if (!busy) { onCancel(); } }}>Cancel</button>
    </div>
    {reason && <p id={reasonId}>{reason}</p>}
    <p>Kept in this workspace’s settings, and used every time Cadence measures.</p>
  </div>;
};
