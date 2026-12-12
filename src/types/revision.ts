import type { CallSheet } from './callsheet';

export type ChangeCategory = 'shoot' | 'scene' | 'cast';
export type ChangeOperation = 'added' | 'removed' | 'modified';

export interface FieldChange {
  id: string;
  category: ChangeCategory;
  operation: ChangeOperation;
  entityId?: string;
  entityLabel: string;
  field?: string;
  oldValue?: string;
  newValue?: string;
  summary: string;
}

export interface AffectedPerson {
  id: string;
  name: string;
  roleOrDetail?: string;
  certainty: 'confirmed' | 'potential';
  reasons: string[];
}

export interface ChangeSummary {
  totalChanges: number;
  scenesAffected: number;
  castAffected: number;
  addedCount: number;
  removedCount: number;
  modifiedCount: number;
  changes: FieldChange[];
  affectedPeople: AffectedPerson[];
}

export interface CallSheetRevision {
  id: string;
  revisionNumber: number;
  createdAt: string;
  snapshot: CallSheet;
  changes: FieldChange[];
  summary: ChangeSummary;
}

export interface RevisionHistoryState {
  version: 1;
  revisions: CallSheetRevision[];
}

/** Compact revision metadata embedded inside public share snapshots. */
export interface ShareRevisionMeta {
  revisionNumber: number;
  updatedAt: string;
  totalChanges: number;
  scenesAffected: number;
  castAffected: number;
  highlights: string[];
}
