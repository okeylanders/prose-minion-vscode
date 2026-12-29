import * as React from 'react';
import type { ReadAloudAudioView, ReadAloudChoice } from '@messages';
import { speechVoiceName } from '@shared/utils/speechVoiceName';
import { aboutLength } from './readAloudWords';

/** The voice, named on the button that opens the list of them. */
export const ReadAloudVoiceField: React.FC<{ choice: ReadAloudChoice; disabled: boolean; onOpen: () => void }> = ({ choice, disabled, onOpen }) => {
  const id = React.useId();
  if (choice.voices === undefined) { return null; }
  const voice = choice.voice && speechVoiceName(choice.voice).name;
  const count = choice.voices.toLocaleString('en-US');
  return <div className="pm-voice-field"><span id={id}>Voice</span>
    {choice.voices === 1 && voice ? <p className="pm-voice-only">{voice}</p>
      : <button type="button" className="pm-voice-pick" aria-haspopup="dialog" aria-label={`Voice. ${voice ?? 'None chosen'}. ${count} voices`} disabled={disabled}
        onClick={onOpen}>
        <span>{voice ?? 'Choose a voice'} <small>{count} voices</small></span><span aria-hidden="true">⌄</span></button>}</div>;
};

export const ReadAloudEndedEarly: React.FC<{ audio: Pick<ReadAloudAudioView, 'seconds' | 'expectedSeconds'> }> = ({ audio }) =>
  audio.expectedSeconds === undefined ? null
    : <p className="pm-audio-note"><b>This may stop before the end.</b> The passage should take {aboutLength(audio.expectedSeconds)}, and this audio is {aboutLength(audio.seconds)}. The voice model may have stopped early.</p>;
