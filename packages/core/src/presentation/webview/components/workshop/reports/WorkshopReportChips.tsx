/**
 * One of the Reports tab's filters (#86 D3, D26): chips as one radio group
 * with one tab stop, each with its count once the first page is read. Arrow
 * keys move and choose, as a radio group's do. The other tabs' chip styling
 * (`pm-ws-marks-filter`).
 */

import * as React from 'react';

export interface WorkshopReportChipsProps<K extends string> {
  /** The visible label beside the chips. */
  label: string;
  /** The radio group's accessible name. */
  groupLabel: string;
  options: ReadonlyArray<{ key: K; label: string }>;
  value: K;
  counts: Record<K, number>;
  counted: boolean;
  onChange: (value: K) => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export function WorkshopReportChips<K extends string>({
  label, groupLabel, options, value, counts, counted, onChange
}: WorkshopReportChipsProps<K>): React.ReactElement {
  const chips = React.useRef(new Map<K, HTMLButtonElement>());
  const move = (event: React.KeyboardEvent, from: K) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) {
      return;
    }
    event.preventDefault();
    const index = options.findIndex((option) => option.key === from);
    const next = options[(index + step + options.length) % options.length].key;
    onChange(next);
    chips.current.get(next)?.focus();
  };
  return (
    <div className="pm-ws-marks-filter">
      <span aria-hidden="true">{label}</span>
      <div className="pm-ws-marks-filter" role="radiogroup" aria-label={groupLabel}>
        {options.map((option) => (
          <button
            key={option.key}
            ref={(element) => {
              if (element) {
                chips.current.set(option.key, element);
              } else {
                chips.current.delete(option.key);
              }
            }}
            type="button"
            role="radio"
            aria-checked={value === option.key}
            aria-label={counted ? `${option.label}, ${counts[option.key]}` : option.label}
            tabIndex={value === option.key ? 0 : -1}
            onClick={() => onChange(option.key)}
            onKeyDown={(event) => move(event, option.key)}
          >
            {option.label}{counted && <> <small aria-hidden="true">{counts[option.key]}</small></>}
          </button>
        ))}
      </div>
    </div>
  );
}
