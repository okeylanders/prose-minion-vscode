import type { WorkshopCategorySearchCounts } from '@shared/types/messages/workshop/categorySearch';

function terms(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;
}

/** Counts and closed reasons shared by both the card and the host's completion. */
export function workshopCategorySearchCountsWords(counts: WorkshopCategorySearchCounts): string {
  const lines = [
    `Found ${terms(counts.words, 'matching term')} and ${terms(counts.occurrences, 'occurrence')} in ${terms(counts.files, 'file')}.`
  ];
  const filesLeftOut = counts.filesLeftOut ?? 0;
  if (filesLeftOut > 0) {
    const omitted = counts.filesPlanned === undefined ? terms(filesLeftOut, 'file')
      : `${filesLeftOut.toLocaleString('en-US')} of ${terms(counts.filesPlanned, 'planned file')}`;
    lines.push(`${omitted} could not be read.`);
  }
  const ended = counts.ended;
  if (ended === 'word-limit') {
    lines.push('The search reached its word limit.');
  } else if (ended === 'stopped') {
    lines.push('The search was stopped.');
  } else if (ended === 'provider-failed') {
    lines.push('The provider could not finish the search.');
  } else if (ended === 'key-changed') {
    lines.push('The API key changed during the search.');
  }
  const { failed, cancelled, unsent, planned, answered, cut = 0 } = counts.calls;
  if (answered < planned) {
    lines.push(`${answered.toLocaleString('en-US')} of ${terms(planned, 'call')} answered${cut > 0 ? ' in full' : ''}.`);
  }
  if (cut > 0) {
    lines.push(`${terms(cut, 'reply was', 'replies were')} cut off, so matches past the cut are missing.`);
  }
  if (failed > 0) {
    lines.push(`${terms(failed, 'call')} failed.`);
  }
  if (cancelled > 0) {
    lines.push(`${terms(cancelled, 'call was', 'calls were')} stopped in flight and may still have been charged.`);
  }
  if (unsent > 0) {
    lines.push(`${terms(unsent, 'call was', 'calls were')} never sent.`);
  }
  return lines.join(' ');
}
