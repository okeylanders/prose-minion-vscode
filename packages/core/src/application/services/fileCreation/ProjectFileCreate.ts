/** Host-only values for File Edits D15–D19. A room never receives a mutating adapter. */
import type { ContextPathGroup } from '@shared/types/context';

export interface ProjectFileRequest {
  readonly group: ContextPathGroup;
  readonly path: string;
  readonly text: string;
}

/** Directory identities are decimal device, inode and birth time. None grants cleanup authority. */
export interface ProjectDirectoryChain {
  readonly parents: readonly string[];
  readonly missing: readonly string[];
}

export interface StagedProjectFile extends ProjectFileRequest, ProjectDirectoryChain {
  readonly root: string;
}

export interface ProjectFileReceipt {
  readonly id: string;
  readonly parents: readonly string[];
  readonly identity: string;
  readonly digest: string;
  readonly byteLength: number;
  /** The bundled host binds the observed directories for traversal only (C4). */
  readonly retained?: 'unproved';
}

export type ProjectFileFault = import('@messages/workshop/fileEdits').WorkshopCreationFault;

export type ProjectFileRefusal = { kind: 'refused'; reason: ProjectFileFault; retained?: 'unproved'; privateCleanupFailed?: true };
export type ProjectFileInspection = ({ kind: 'ready' } & ProjectDirectoryChain) | ProjectFileRefusal;
export type ProjectFileStaging = { kind: 'staged'; file: StagedProjectFile } | ProjectFileRefusal;
type Uncertain = { kind: 'unknown'; attempt: string; retained?: 'unproved'; privateCleanupFailed?: true };
export type ProjectFilePublication =
  | { kind: 'created'; receipt: ProjectFileReceipt; privateCleanupFailed?: true; proofUnavailable?: true }
  | { kind: 'exists'; retained?: 'unproved'; privateCleanupFailed?: true }
  | ProjectFileRefusal | Uncertain;
export type ProjectFileRemoval =
  | { kind: 'removed'; attempt: string; retained?: 'unproved'; privateCleanupFailed?: true }
  | ProjectFileRefusal | Uncertain;

export interface ProjectFileTicket {
  readonly action: 'create' | 'remove';
  readonly attempt: string;
}

/** Bound to one room, generation and card by its claim owner. Return only the exact durable read-back. */
export interface ProjectFilePress {
  current(): boolean;
  checkpoint(ticket: ProjectFileTicket): Promise<ProjectFileTicket | undefined>;
}

export type ProjectFileAuthority = () => boolean;

/** Only the window service receives this port. All methods recheck at dispatch. */
export interface ProjectFileHost {
  providerLimited(): boolean;
  available(): boolean;
  inspect(root: string, path: string): ProjectFileInspection;
  publish(file: StagedProjectFile, id: string, current: ProjectFileAuthority): ProjectFilePublication;
  trash(file: StagedProjectFile, receipt: ProjectFileReceipt, attempt: string, current: ProjectFileAuthority): Promise<ProjectFileRemoval>;
  open(file: StagedProjectFile, receipt: ProjectFileReceipt, current: ProjectFileAuthority): Promise<boolean>;
  checkRemoval?(file: StagedProjectFile, receipt: ProjectFileReceipt, current: ProjectFileAuthority): ProjectFileFault | undefined;
  reveal(file: StagedProjectFile, receipt: ProjectFileReceipt, attempt: string, current: ProjectFileAuthority, interrupted?: boolean, checkOnly?: boolean): Promise<boolean>;
}
