import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { useOverlayDismiss } from '@hooks/useOverlayDismiss';

export interface VoiceBrowserFilter { readonly id: string; readonly label: string; readonly count: number }

/** The model browser's frame, for lists of voices and voice models: a head, a search, filters, a list and a foot. */
export const VoiceBrowserShell: React.FC<{
  label: string; eyebrow: string; title: string; subtitle: React.ReactNode; onClose: () => void;
  search: { value: string; onChange: (value: string) => void; placeholder: string };
  filters: readonly VoiceBrowserFilter[]; filter: string; onFilter: (id: string) => void;
  foot?: React.ReactNode; children: React.ReactNode;
}> = ({ label, eyebrow, title, subtitle, onClose, search, filters, filter, onFilter, foot, children }) => {
  const closeButtonRef = useOverlayDismiss({ open: true, onClose });
  return <div className="tm-backdrop mb-backdrop" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}>
    <div className="tm mb pm-voice-browser" onClick={event => event.stopPropagation()}>
      <div className="tm-head mb-head"><div>
        <div className="pm-eyebrow">{eyebrow}</div><div className="tm-title">{title}</div><div className="tm-subtitle">{subtitle}</div></div>
        <button ref={closeButtonRef} type="button" className="btn ghost tm-close" onClick={onClose} aria-label="Close"><Icon name="x" size={16} /></button>
      </div>
      <label className="mb-search"><Icon name="search" size={15} />
        <input type="search" value={search.value} onChange={event => search.onChange(event.target.value)} placeholder={search.placeholder} aria-label={search.placeholder} /></label>
      <div className="mb-chips pm-voice-filters" role="group" aria-label="Show">
        {filters.map(({ id, label: name, count }) => <button key={id} type="button" className={`mb-chip ${filter === id ? 'active' : ''}`}
          aria-pressed={filter === id} onClick={() => onFilter(id)}>{name} <span>{count.toLocaleString('en-US')}</span></button>)}
      </div>
      <div className="mb-list pm-voice-scroll">{children}</div>
      {foot && <div className="mb-foot">{foot}</div>}
    </div>
  </div>;
};
