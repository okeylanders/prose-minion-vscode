import * as React from 'react';
import type { UseReadAloudVoicesReturn } from '@hooks/domain/useReadAloudVoices';
import { formatApproximateUsd } from '@shared/utils/approximateUsd';
import { foldSearchText } from '@shared/utils/foldedTextSearch';
import { speechVoiceName } from '@shared/utils/speechVoiceName';
import { announcePlaying, yieldToOthers } from '@utils/audioPlayback';
import { VoiceBrowserShell } from './VoiceBrowserShell';

const PAGE = 50;
/** Languages with a filter of their own. The rest share one. */
const NAMED_LANGUAGES = 2;

const troubles = {
  unavailable: 'That sample couldn’t be made now. Nothing was sent.',
  gone: 'That sample couldn’t be played. If it’s still kept, the button plays it for free. If not, it’s a new call at the price shown.',
  priceChanged: 'The price or your API key changed. Check the price, then press again.',
  noKey: 'Add an OpenRouter key in Settings to hear a sample.',
  credit: 'Your OpenRouter account is out of credit, so nothing was read.',
  budget: 'OpenRouter refused the call: the key’s spending limit or a budget is used up.',
  rateLimited: 'The voice model is busy. Try again in a moment.',
  provider: 'The sample didn’t come back. The call may still be charged.',
  notAudio: 'The reply held no audio that could be played. The provider may charge for this call.',
  keyChanged: 'The API key changed. The call may still be charged.',
  notSaved: 'The sample came back but couldn’t be saved. The provider may charge for this call.'
} as const;

function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language', languageDisplay: 'standard' }).of(code) ?? code;
  } catch {
    return code;
  }
}
const baseLanguage = (code: string): string => code.slice(0, 2);

interface Row { readonly id: string; readonly name: string; readonly language?: string; readonly search: string }

/** One model's voices: search, favourites, recent ones, and a paid sample that then plays for free (ADR 2026-12-29 D8). */
export const VoicePickerModal: React.FC<{ voices: UseReadAloudVoicesReturn; onClose: () => void }> = ({ voices, onClose }) => {
  const { voiceList: list, sampling, sampleTrouble } = voices;
  const [query, setQuery] = React.useState('');
  const [filter, setFilter] = React.useState('all');
  const [pages, setPages] = React.useState(1);
  const [playing, setPlaying] = React.useState<string>();
  const sound = React.useRef<HTMLAudioElement>(null);
  const ready = list?.status === 'ready' ? list : undefined;
  const ids = ready?.voices;
  const rows = React.useMemo<Row[]>(() => (ids ?? []).map(id => {
    const { name, language } = speechVoiceName(id);
    return { id, name, ...(language && { language }), search: foldSearchText(`${name} ${id} ${language ? languageName(language) : ''}`) };
  }), [ids]);
  const listed = !!ready;
  React.useEffect(() => {
    const element = sound.current;
    if (!element) { return; }
    const release = yieldToOthers(element);
    return () => { release(); element.pause(); };
  }, [listed]);

  if (!ready) {
    return <VoiceBrowserShell label="Choose a voice" eyebrow="Read aloud" title="Choose a voice" subtitle="" onClose={onClose}
      search={{ value: query, onChange: setQuery, placeholder: 'Search voices' }} filters={[]} filter={filter} onFilter={setFilter}>
      <div className="mb-empty" role="status">{list?.status === 'unavailable'
        ? <>The voices couldn’t be loaded from OpenRouter. <button type="button" className="pm-cad-link" onClick={voices.loadVoices}>Check again</button></>
        : 'Loading the voices…'}</div>
    </VoiceBrowserShell>;
  }

  const counts = new Map<string, number>();
  for (const { language } of rows) { if (language) { counts.set(baseLanguage(language), (counts.get(baseLanguage(language)) ?? 0) + 1); } }
  const languages = [...counts].sort((a, b) => b[1] - a[1]);
  const named = languages.length > 1 ? languages.slice(0, NAMED_LANGUAGES) : [];
  const others = languages.length > 1 ? languages.slice(NAMED_LANGUAGES) : [];
  const inOthers = new Set(others.map(([code]) => code));
  const keep = (row: Row): boolean => {
    switch (filter) {
      case 'all': return true;
      case 'favourites': return ready.favourites.includes(row.id);
      case 'recent': return ready.recent.includes(row.id);
      case 'others': return row.language !== undefined && inOthers.has(baseLanguage(row.language));
      default: return row.language !== undefined && baseLanguage(row.language) === filter;
    }
  };
  const wanted = foldSearchText(query.trim());
  const matches = rows.filter(row => keep(row) && (!wanted || row.search.includes(wanted)))
    .sort((a, b) => Number(b.id === ready.selected) - Number(a.id === ready.selected) ||
      Number(ready.favourites.includes(b.id)) - Number(ready.favourites.includes(a.id)));
  const shown = matches.slice(0, pages * PAGE);
  const price = ready.sampleUsd === undefined ? 'no listed price' : ready.sampleUsd === 0 ? 'free' : formatApproximateUsd(ready.sampleUsd);
  const spokenPrice = ready.sampleUsd === undefined ? 'No listed price' : ready.sampleUsd === 0 ? 'Free'
    : ready.sampleUsd < 0.01 ? 'Less than one cent' : `About ${Math.round(ready.sampleUsd * 100)} cents`;

  const hear = (voice: string, url: string) => {
    const element = sound.current;
    if (!element) { return; }
    if (playing === voice) { element.pause(); return; }
    element.src = url;
    setPlaying(voice);
    Promise.resolve(element.play()).catch(() => setPlaying(undefined));
  };
  const resetList = () => setPages(1);
  return <VoiceBrowserShell label={`Choose a voice for ${ready.modelName}`} eyebrow={ready.modelName} title="Choose a voice" onClose={onClose}
    subtitle={`A sample reads your passage’s first sentence. Each new sample is one call: ${price}.`}
    search={{ value: query, onChange: value => { setQuery(value); resetList(); }, placeholder: `Search ${rows.length} voices` }}
    filters={[
      { id: 'all', label: 'All', count: rows.length }, { id: 'favourites', label: 'Favourites', count: ready.favourites.length },
      { id: 'recent', label: 'Recent', count: ready.recent.length },
      ...named.map(([code, count]) => ({ id: code, label: languageName(code), count })),
      ...(others.length === 1 ? [{ id: others[0][0], label: languageName(others[0][0]), count: others[0][1] }]
        : others.length ? [{ id: 'others', label: `${others.length} more languages`, count: others.reduce((sum, [, count]) => sum + count, 0) }] : [])
    ]} filter={filter} onFilter={id => { setFilter(id); resetList(); }}
    foot={<a href={`https://openrouter.ai/${ready.modelId}`} target="_blank" rel="noopener">Free examples of this model on openrouter.ai ↗</a>}>
    <audio ref={sound} onPlay={event => announcePlaying(event.currentTarget)} onPause={() => setPlaying(undefined)} onEnded={() => setPlaying(undefined)}
      onError={() => { if (playing !== undefined) { setPlaying(undefined); voices.loseSample(playing); } }} />
    <div className="pm-voice-said" role="status">{sampling ? `Making a sample of ${speechVoiceName(sampling).name}…`
      : sampleTrouble ? `${speechVoiceName(sampleTrouble.voice).name}: ${troubles[sampleTrouble.reason]}` : voices.notSaved ? 'That choice couldn’t be saved.' : ''}</div>
    {matches.length === 0 && <div className="mb-empty">{filter === 'favourites' && !wanted ? 'Press a star to keep a favourite here.' : 'No voices match.'}</div>}
    <div className="pm-voice-list">{shown.map(row => {
      const favourite = ready.favourites.includes(row.id);
      const selected = row.id === ready.selected;
      const sample = ready.samples.find(({ voice }) => voice === row.id);
      const about = [row.language && languageName(row.language), row.name !== row.id && row.id.toLowerCase() !== row.name.toLowerCase() && row.id].filter(Boolean).join(' · ');
      const busy = sampling === row.id;
      return <div key={row.id} className={`pm-voice-row ${about ? 'has-id' : ''} ${selected ? 'selected' : ''}`}>
        <button type="button" className="pm-voice-star" aria-pressed={favourite} aria-label={`Favourite ${row.name}`}
          onClick={() => voices.setFavourite(row.id, !favourite)}>{favourite ? '★' : '☆'}</button>
        <button type="button" className="pm-voice-name" aria-pressed={selected} onClick={() => { voices.chooseVoice(row.id); onClose(); }}>
          {row.name}{about && <small>{about}</small>}</button>
        {sample
          ? <button type="button" className="pm-voice-hear" aria-label={`${playing === row.id ? 'Stop' : 'Play'} the sample of ${row.name}`}
            onClick={() => hear(row.id, sample.url)}>{playing === row.id ? '■ Stop' : '▶ Play sample'}</button>
          : <button type="button" className="pm-voice-hear" aria-disabled={sampling !== undefined} aria-label={`Hear ${row.name}. ${spokenPrice}.`}
            onClick={() => { if (sampling === undefined) { voices.makeSample(row.id); } }}>{busy ? 'Making…' : `Sample · ${price}`}</button>}
      </div>;
    })}
    {matches.length > shown.length && <button type="button" className="btn btn-secondary pm-voice-more" onClick={() => setPages(pages + 1)}>
      Show {Math.min(PAGE, matches.length - shown.length)} more</button>}</div>
  </VoiceBrowserShell>;
};
