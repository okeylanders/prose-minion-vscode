/** New-file review and confirmed, guarded removal on the existing file-edit routes. */
import * as React from 'react';
import type { WorkshopCreateFileProposal } from '@messages';
import { CONTEXT_PATH_GROUP_LABELS } from '@shared/constants/contextPathSuggestionWords';
import {
  WORKSHOP_CREATION_LABELS as labels, WORKSHOP_CREATION_WORDS as words, WORKSHOP_CREATION_FAULT_WORDS as faults
} from '@shared/constants/workshopFileEditWords';
import { Icon } from '@components/shared/Icon';
import { workshopFileEditCardKey } from '@hooks/domain/workshop/fileEdits/workshopFileEditCardView';
import type { WorkshopFileEditControls } from './WorkshopFileEditCard';

interface Props {
  turnId: string;
  index: number;
  proposal: WorkshopCreateFileProposal;
  controls: WorkshopFileEditControls;
}

function basename(name: string): string { return name.slice(name.lastIndexOf('/') + 1); }

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
const Recovery: React.FC<{ path: string; recovered?: boolean }> = ({ path, recovered }) => (
  <div className="pm-ws-create-recovery">
    <strong>{recovered ? words.recovered : words.restore}</strong>
    <div>To recover it, drag <code>{basename(path)}</code> from {recovered ? 'the hidden folder' : 'Trash'} to
      the project folder <code>{path.slice(0, path.lastIndexOf('/') + 1) || './'}</code>.</div>
    <div>{words.recover}</div>
  </div>
);

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
export const WorkshopCreateFileCard: React.FC<Props> = ({ turnId, index, proposal, controls }) => {
  const { state, creation, requested: { group, path }, operations, why } = proposal;
  const { removal, missing, retained, proofUnavailable, privateCleanupFailed } = creation;
  const key = workshopFileEditCardKey(turnId, index);
  const preview = controls.previews.get(key);
  const checked = preview?.status === 'creation' ? preview : undefined;
  const busy = controls.busyCards.has(key) || state === 'creating' || removal === 'removing';
  const feedback = controls.cardFeedback.get(key);
  const dialog = React.useRef<HTMLDialogElement>(null);
  const card = React.useRef<HTMLDivElement>(null);
  const status = React.useRef<HTMLDivElement>(null);
  const acted = React.useRef(false);
  const title = React.useId();
  const hint = React.useId();
  const { onRequestPreview } = controls;
  const created = state === 'created';
  const recovering = removal === 'removed' || removal === 'unknown';
  const recovered = recovering && checked?.recovered;
  const limited = proposal.reason === 'provider-limit';
  const open = created && !removal && !proofUnavailable && !limited;
  // A successful check clears any earlier refusal, including one saved in a reopened room.
  const reason = checked ? checked.reason : proposal.reason;
  const remove = open && checked && !reason;
  const label = removal === 'unknown' ? 'interrupted' : recovered ? 'recovered' : removal ?? state;
  const pending = state === 'pending' || state === 'creating';
  const folderLabel = pending ? 'New folders' : retained ? 'Folders kept' : 'Folders';
  const folderNote = retained ? words.keepNew : words.existing;

  // A focus return can follow a buffer change, an external disk edit or Restore in the file manager.
  React.useEffect(() => {
    if (!created || busy || limited || proofUnavailable) { return; }
    const check = () => onRequestPreview(turnId, index);
    check();
    window.addEventListener('focus', check);
    return () => window.removeEventListener('focus', check);
  }, [created, removal, busy, limited, proofUnavailable, turnId, index, onRequestPreview]);
  React.useEffect(() => {
    if (!acted.current || busy) { return; }
    acted.current = false;
    const active = document.activeElement;
    if (!active || active === document.body || card.current?.contains(active)) { status.current?.focus(); }
  }, [busy, state, removal]);
  const press = (action: 'create' | 'decline' | 'remove' | 'open' | 'reveal') => {
    if (controls.disabled || busy || (action === 'remove' && !remove)) { return; }
    acted.current = true;
    if (action === 'decline') { controls.onDecline(turnId, index); }
    else { controls.onProjectFile?.(turnId, index, action); }
  };
  const result = limited ? faults['provider-limit'] : proofUnavailable ? words.proof :
    state === 'refused' && proposal.reason ? faults[proposal.reason] :
      open && reason ? faults[reason] :
        state === 'pending' && missing.length ? words.pendingFolders :
          removal === 'unknown' ? words.interrupted :
            words[removal ?? state];
  const button = (text: string, style: string, run: () => void, icon = false) =>
    <button type="button" className={'pm-ws-file-edit-' + style} aria-label={text + ', ' + path}
      disabled={controls.disabled} aria-disabled={busy || undefined}
      onClick={() => { if (!busy && !controls.disabled) { run(); } }}>
      {icon && <Icon name="plus" size={13} />}{text}
    </button>;
  return (
    <div ref={card} role="group" aria-label={'New file ' + path} aria-busy={busy}
      className={'pm-ws-file-edit-card pm-ws-create-card pm-ws-file-edit-' + label}>
      <div className="pm-ws-file-edit-head">
        <span className="pm-ws-file-edit-title"><Icon name="plus" size={13} /> New file</span>
        <span className="pm-ws-file-edit-class">{labels[label]}</span>
      </div>
      <div className="pm-ws-create-target">
        <div className="pm-ws-file-edit-head">{CONTEXT_PATH_GROUP_LABELS[group]}
          <span className="pm-ws-file-edit-class">{group === 'chapters' || group === 'manuscript' ? 'Prose' : 'Notes'}</span>
        </div>
        <code className="pm-ws-file-edit-path">{path}</code>
        {!!missing.length && state !== 'declined' && <div>{folderLabel} · {missing.map(dir => basename(dir) + '/').join(' · ')}</div>}
      </div>
      <div className="pm-ws-file-edit-why">{why}</div>
      <details>
        <summary>Proposed contents · {operations[0].text.length.toLocaleString('en-US')} characters</summary>
        <pre>{operations[0].text}</pre>
      </details>
      <div ref={status} className="pm-ws-file-edit-status" role="status" tabIndex={-1} aria-describedby={created ? hint : undefined}>
        {result} {retained && (state !== 'created' || recovering) && words.retained} {(privateCleanupFailed || state === 'unknown' || removal === 'unknown') && words.cleanup}
        {feedback && <div>{feedback.message}</div>}
      </div>
      {created && <div id={hint}><Recovery path={path} recovered={recovered} /></div>}
      {(pending || open || recovered) && <div className="pm-ws-file-edit-foot">
        {pending && !limited && button(state === 'creating' ? 'Creating…' : 'Create', 'apply', () => press('create'), true)}
        {pending && button('Decline', 'ghost', () => press('decline'))}
        {open && button('Open', 'apply', () => press('open'))}
        {remove && button('Remove', 'ghost pm-ws-create-danger', () => dialog.current?.showModal())}
        {recovered && button('Show in file manager', 'apply', () => press('reveal'))}
        {controls.disabledReason && <span className="pm-ws-file-edit-hint">{controls.disabledReason}</span>}
      </div>}
      {open && <dialog ref={dialog} aria-labelledby={title}>
        <h3 id={title}>Move to Trash?</h3>
        <code className="pm-ws-file-edit-path">{path}</code>
        <p>{words.confirm}</p>
        <p>{folderNote}</p>
        <Recovery path={path} />
        <div className="pm-ws-file-edit-foot">
          <button type="button" className="pm-ws-file-edit-ghost" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="button" className="pm-ws-file-edit-ghost pm-ws-create-danger" disabled={controls.disabled || busy || !remove}
            onClick={() => { dialog.current?.close(); press('remove'); }}>Move to Trash</button>
        </div>
      </dialog>}
    </div>
  );
};
