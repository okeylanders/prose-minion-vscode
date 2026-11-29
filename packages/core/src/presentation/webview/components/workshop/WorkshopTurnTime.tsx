import * as React from 'react';

function turnTimeFormatters(locale?: string) {
  return {
    monthDay: new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }),
    weekday: new Intl.DateTimeFormat(locale, { weekday: 'long' }),
    clock: new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }),
    full: new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeStyle: 'long' })
  };
}

const defaultFormatters = turnTimeFormatters();

export function formatWorkshopTurnTime(timestamp: number, locale?: string) {
  const time = new Date(timestamp);
  if (!Number.isFinite(time.getTime())) {
    return undefined;
  }
  const formatters = locale ? turnTimeFormatters(locale) : defaultFormatters;
  const monthDay = formatters.monthDay.formatToParts(time).map(part => part.value).join('');
  const clock = formatters.clock.formatToParts(time).map(part => part.value).join('');
  return {
    display: `${monthDay}, ${formatters.weekday.format(time)} ${clock}`,
    full: formatters.full.format(time),
    iso: time.toISOString()
  };
}

interface WorkshopTurnTimeProps {
  timestamp: number;
  separated?: boolean;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
export function WorkshopTurnTime({ timestamp, separated = false }: WorkshopTurnTimeProps) {
  const time = formatWorkshopTurnTime(timestamp);
  return time ? (
    <time className="pm-ws-turn-time" dateTime={time.iso} title={time.full}>
      {separated && <span aria-hidden="true">· </span>}{time.display}
    </time>
  ) : null;
}
