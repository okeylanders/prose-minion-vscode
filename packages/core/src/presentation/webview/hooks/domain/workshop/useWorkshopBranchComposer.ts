import * as React from 'react';
import { workshopComposerDraftAfterSeed } from '@utils/workshop/workshopComposerDraft';

export function useWorkshopBranchComposer(
  branch: { editId: string; text: string; applied: (id: string) => void } | undefined,
  setDraft: React.Dispatch<React.SetStateAction<string>>,
  textareaRef: React.RefObject<HTMLTextAreaElement>
): void {
  // Keep identity with the draft. A later render confirms the actual update, including any newer typing.
  const [branchId, setBranchId] = React.useState<string>();
  const installing = React.useRef<string>();
  React.useEffect(() => {
    if (!branch) { return; }
    if (branchId === branch.editId) { branch.applied(branchId); return; }
    if (installing.current === branch.editId) { return; }
    installing.current = branch.editId;
    setDraft(current => workshopComposerDraftAfterSeed(current, { text: branch.text, keepDraft: true }));
    setBranchId(branch.editId);
    textareaRef.current?.focus();
  }, [branch, branchId, setDraft, textareaRef]);
}
