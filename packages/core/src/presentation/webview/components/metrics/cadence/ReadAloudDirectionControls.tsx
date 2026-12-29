import * as React from 'react';
import type { ReadAloudChoice } from '@messages';
import type { UseReadAloudVoicesReturn } from '@hooks/domain/useReadAloudVoices';
import { READ_ALOUD_RHYTHMS, type ReadAloudRhythmChoice } from '@shared/constants/readAloud';

/** The three choices, in the words the panel and Settings share. */
export const RHYTHM_CHOICES: Record<ReadAloudRhythmChoice, { readonly label: string; readonly note?: string }> = {
  off: { label: 'Off' },
  measured: { label: 'Measured rhythm', note: 'Pauses at the measured breaths, and weight on the stressed words.' },
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the setting's own value.
  'measured-and-report': { label: 'Measured rhythm and Scansion Report', note: 'Also uses your report’s comments. A bigger request.' }
};

/** How the passage is to be read, right above Generate (ADR 2026-12-29 D5a, D5b). Each choice is a setting. */
export const ReadAloudDirectionControls: React.FC<{
  direction: ReadAloudChoice['direction']; voices: UseReadAloudVoicesReturn; locked: boolean;
}> = ({ direction, voices, locked }) => {
  const id = React.useId();
  if (!direction) {
    return <label className="pm-audio-direct is-off"><input type="checkbox" checked={false} readOnly aria-disabled="true" aria-describedby={id} />
      <span><b>Thoughts and rhythm</b><small id={id}>Not available: this voice model can’t be directed. It reads your words as they are. Eleven v4 Turbo and Gemini can.</small></span></label>;
  }
  // A choice answers at once. The price and the saved setting follow.
  const thoughts = voices.thoughts ?? direction.thoughts;
  const chosen = voices.rhythm ?? direction.rhythm;
  const rhythm = chosen === 'measured-and-report' && !direction.report ? 'measured' : chosen;
  return <>
    <label className="pm-audio-direct"><input type="checkbox" checked={thoughts} aria-disabled={locked} aria-describedby={`${id}-thoughts`}
      onChange={event => { if (!locked) { voices.setThoughts(event.target.checked); } }} />
      <span><b>Read italics as thoughts</b><small id={`${id}-thoughts`}>Whole sentences in italics are read quietly, as thoughts. Titles and single words aren’t.</small></span></label>
    <fieldset className="pm-audio-rhythm"><legend>Rhythm</legend>
      {READ_ALOUD_RHYTHMS.map(value => {
        const missing = value === 'measured-and-report' && !direction.report;
        const { label } = RHYTHM_CHOICES[value];
        const note = missing ? 'There’s no Scansion Report for this passage yet.' : RHYTHM_CHOICES[value].note;
        return <label key={value} className={`pm-audio-direct ${missing ? 'is-missing' : ''}`}><input type="radio" name={id} checked={rhythm === value}
          aria-disabled={locked || missing} aria-describedby={note && `${id}-${value}`}
          onChange={() => { if (!locked && !missing) { voices.setRhythm(value); } }} />
          <span><b>{label}</b>{note && <small id={`${id}-${value}`}>{note}</small>}</span></label>;
      })}</fieldset>
  </>;
};
