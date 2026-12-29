/**
 * One player for kept audio on every surface (ADR 2026-12-29 D7): Play or
 * Pause, a place to seek, the time, then the caller's facts. It never starts
 * by itself, and names nothing about what it plays.
 */
import * as React from 'react';
import { announcePlaying, yieldToOthers } from '@utils/audioPlayback';
import { Icon } from './Icon';

export interface ReadAloudPlayerHandle { focus(): void }

export interface ReadAloudPlayerProps {
  label: string;
  src: string;
  /** Measured by the host: an MP3 may state no length of its own. */
  seconds: number;
  /** Where to start, and where to say playback stood when the player leaves the page. */
  position?: number;
  onPosition?: (seconds: number) => void;
  /** The file would not load. The caller finds out whether it's gone. */
  onUnplayable: () => void;
  children?: React.ReactNode;
}

const STEP_SECONDS = 5;

export function audioClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function spokenPosition(at: number, of: number): string {
  const say = (value: number) => {
    const whole = Math.round(value);
    const minutes = Math.floor(whole / 60);
    const rest = whole % 60;
    return [minutes && `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`, (rest || !minutes) && `${rest} ${rest === 1 ? 'second' : 'seconds'}`]
      .filter(Boolean).join(' ');
  };
  return of < 60 ? `${Math.round(at)} seconds of ${Math.round(of)}` : `${say(at)} of ${say(of)}`;
}

export const ReadAloudPlayer = React.forwardRef<ReadAloudPlayerHandle, ReadAloudPlayerProps>(
  function ReadAloudPlayer({ label, src, seconds, position = 0, onPosition, onUnplayable, children }, ref) {
    const audio = React.useRef<HTMLAudioElement>(null);
    const play = React.useRef<HTMLButtonElement>(null);
    const [playing, setPlaying] = React.useState(false);
    const [at, setAt] = React.useState(position);
    const start = React.useRef(position);
    const latest = React.useRef(position);
    const report = React.useRef(onPosition);
    report.current = onPosition;
    React.useImperativeHandle(ref, () => ({ focus: () => play.current?.focus() }), []);

    React.useLayoutEffect(() => {
      const element = audio.current;
      const release = element && yieldToOthers(element);
      return () => {
        release?.();
        // Leaving the page would end the sound anyway. The place is kept for coming back.
        element?.pause();
        report.current?.(latest.current);
      };
    }, []);

    const moved = (value: number) => {
      const place = Math.min(Math.max(value, 0), seconds);
      latest.current = place;
      setAt(place);
    };
    const seek = (value: number) => {
      moved(value);
      if (audio.current) { audio.current.currentTime = latest.current; }
    };
    const toggle = () => {
      const element = audio.current;
      if (!element) { return; }
      if (playing) { element.pause(); return; }
      if (latest.current >= seconds) { seek(0); }
      // VS Code refuses a play that no press asked for. The button then still says Play.
      Promise.resolve(element.play()).catch(() => setPlaying(false));
    };
    const onKeyDown = (event: React.KeyboardEvent) => {
      const to = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? at - STEP_SECONDS
        : event.key === 'ArrowRight' || event.key === 'ArrowUp' ? at + STEP_SECONDS
          : event.key === 'Home' ? 0 : event.key === 'End' ? seconds : undefined;
      if (to !== undefined) { event.preventDefault(); seek(to); }
    };
    const share = seconds > 0 ? `${Math.min(100, at / seconds * 100)}%` : '0%';
    return <div className="pm-audio" role="group" aria-label={label}>
      <audio ref={audio} src={src} preload="metadata"
        onLoadedMetadata={() => { if (start.current > 0 && audio.current) { audio.current.currentTime = start.current; start.current = 0; } }}
        onTimeUpdate={event => { if (start.current === 0) { moved(event.currentTarget.currentTime); } }}
        onPlay={event => { setPlaying(true); announcePlaying(event.currentTarget); }} onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); moved(seconds); }}
        onError={() => { setPlaying(false); onUnplayable(); }} />
      <div className="pm-audio-row">
        <button ref={play} type="button" className="pm-audio-play" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
          <Icon name={playing ? 'pause' : 'play'} size={14} /></button>
        <input type="range" className="pm-audio-seek" aria-label="Position" min={0} max={seconds} step="any" value={at}
          aria-valuetext={spokenPosition(at, seconds)} style={{ '--pm-audio-at': share } as React.CSSProperties}
          onChange={event => seek(Number(event.currentTarget.value))} onKeyDown={onKeyDown} />
        <span className="pm-audio-time">{audioClock(at)} / {audioClock(seconds)}</span>
      </div>
      {children}
    </div>;
  }
);
