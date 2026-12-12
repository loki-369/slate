import type { CallSheet } from '../types/callsheet';
import type {
  AffectedPerson,
  CallSheetRevision,
  ChangeCategory,
  ChangeOperation,
  ChangeSummary,
  FieldChange,
  RevisionHistoryState,
} from '../types/revision';
import {
  createInitialRevision,
  createNextRevision,
  hasMeaningfulContent,
  summarizeChanges,
} from './revisions';
import { parseCallSheet } from './validation';

export const REVISION_STORAGE_KEY = 'slate.revisions.v1';
export const REVISION_BACKUP_KEY = 'slate.revisions.v1.backup';
export const MAX_REVISIONS = 30;

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

export type RevisionLoadStatus = 'empty' | 'loaded' | 'recovered' | 'unreadable';

export interface RevisionLoadResult {
  history: RevisionHistoryState;
  status: RevisionLoadStatus;
}

export function createEmptyRevisionHistory(): RevisionHistoryState {
  return { version: 1, revisions: [] };
}

function defaultStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function keepBackup(store: KeyValueStore, raw: string): void {
  try {
    store.setItem(REVISION_BACKUP_KEY, raw);
  } catch {
    // Ignore backup write failures (e.g. quota exceeded).
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidCategory(value: unknown): value is ChangeCategory {
  return value === 'shoot' || value === 'scene' || value === 'cast';
}

function isValidOperation(value: unknown): value is ChangeOperation {
  return value === 'added' || value === 'removed' || value === 'modified';
}

function parseFieldChange(value: unknown): FieldChange | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== 'string' ||
    !isValidCategory(value.category) ||
    !isValidOperation(value.operation) ||
    typeof value.entityLabel !== 'string' ||
    typeof value.summary !== 'string'
  ) {
    return null;
  }
  return {
    id: value.id,
    category: value.category,
    operation: value.operation,
    entityId: typeof value.entityId === 'string' ? value.entityId : undefined,
    entityLabel: value.entityLabel,
    field: typeof value.field === 'string' ? value.field : undefined,
    oldValue: typeof value.oldValue === 'string' ? value.oldValue : undefined,
    newValue: typeof value.newValue === 'string' ? value.newValue : undefined,
    summary: value.summary,
  };
}

function parseAffectedPerson(value: unknown): AffectedPerson | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    (value.certainty !== 'confirmed' && value.certainty !== 'potential') ||
    !Array.isArray(value.reasons)
  ) {
    return null;
  }
  const reasons = value.reasons.filter((r): r is string => typeof r === 'string');
  return {
    id: value.id,
    name: value.name,
    roleOrDetail: typeof value.roleOrDetail === 'string' ? value.roleOrDetail : undefined,
    certainty: value.certainty,
    reasons,
  };
}

function parseSummary(
  value: unknown,
  changes: FieldChange[],
  snapshot: CallSheet,
): ChangeSummary {
  if (
    isRecord(value) &&
    typeof value.totalChanges === 'number' &&
    typeof value.scenesAffected === 'number' &&
    typeof value.castAffected === 'number' &&
    typeof value.addedCount === 'number' &&
    typeof value.removedCount === 'number' &&
    typeof value.modifiedCount === 'number' &&
    Array.isArray(value.affectedPeople)
  ) {
    const affectedPeople = value.affectedPeople
      .map(parseAffectedPerson)
      .filter((p): p is AffectedPerson => p !== null);
    return {
      totalChanges: value.totalChanges,
      scenesAffected: value.scenesAffected,
      castAffected: value.castAffected,
      addedCount: value.addedCount,
      removedCount: value.removedCount,
      modifiedCount: value.modifiedCount,
      changes,
      affectedPeople,
    };
  }
  return summarizeChanges(changes, snapshot, snapshot);
}

function parseRevision(value: unknown): { revision: CallSheetRevision; partial: boolean } | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== 'string' ||
    !value.id ||
    typeof value.revisionNumber !== 'number' ||
    !Number.isInteger(value.revisionNumber) ||
    value.revisionNumber < 1 ||
    typeof value.createdAt !== 'string'
  ) {
    return null;
  }
  const parsedSnapshot = parseCallSheet(value.snapshot);
  if (!parsedSnapshot) return null;

  const rawChanges = Array.isArray(value.changes) ? value.changes : [];
  const changes = rawChanges
    .map(parseFieldChange)
    .filter((c): c is FieldChange => c !== null);

  const partial =
    parsedSnapshot.dropped > 0 ||
    !Array.isArray(value.changes) ||
    changes.length !== rawChanges.length;

  return {
    revision: {
      id: value.id,
      revisionNumber: value.revisionNumber,
      createdAt: value.createdAt,
      snapshot: parsedSnapshot.sheet,
      changes,
      summary: parseSummary(value.summary, changes, parsedSnapshot.sheet),
    },
    partial,
  };
}

/**
 * Loads revision history safely. Corrupted or partial revision entries are
 * backed up and filtered out rather than crashing the editor.
 */
export function loadRevisionHistory(
  store: KeyValueStore | null = defaultStore(),
): RevisionLoadResult {
  let raw: string | null = null;
  try {
    raw = store?.getItem(REVISION_STORAGE_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (!store || !raw) {
    return { history: createEmptyRevisionHistory(), status: 'empty' };
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    keepBackup(store, raw);
    return { history: createEmptyRevisionHistory(), status: 'unreadable' };
  }

  if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.revisions)) {
    keepBackup(store, raw);
    return { history: createEmptyRevisionHistory(), status: 'unreadable' };
  }

  const seenIds = new Set<string>();
  const seenNumbers = new Set<number>();
  const revisions: CallSheetRevision[] = [];
  let hadCorruption = false;

  for (const item of data.revisions) {
    const parsed = parseRevision(item);
    if (!parsed) {
      hadCorruption = true;
      continue;
    }
    const { revision, partial } = parsed;
    if (partial) hadCorruption = true;
    if (seenIds.has(revision.id) || seenNumbers.has(revision.revisionNumber)) {
      hadCorruption = true;
      continue;
    }
    seenIds.add(revision.id);
    seenNumbers.add(revision.revisionNumber);
    revisions.push(revision);
  }

  revisions.sort((a, b) => a.revisionNumber - b.revisionNumber);
  const trimmed = trimRevisions(revisions);

  if (hadCorruption) {
    keepBackup(store, raw);
    return {
      history: { version: 1, revisions: trimmed },
      status: trimmed.length > 0 ? 'recovered' : 'unreadable',
    };
  }

  return {
    history: { version: 1, revisions: trimmed },
    status: 'loaded',
  };
}

export function trimRevisions(
  revisions: readonly CallSheetRevision[],
  maxRevisions: number = MAX_REVISIONS,
): CallSheetRevision[] {
  if (revisions.length <= maxRevisions) return [...revisions];
  return revisions.slice(revisions.length - maxRevisions);
}

export function saveRevisionHistory(
  history: RevisionHistoryState,
  store: KeyValueStore | null = defaultStore(),
): boolean {
  if (!store) return false;
  try {
    const payload: RevisionHistoryState = {
      version: 1,
      revisions: trimRevisions(history.revisions),
    };
    store.setItem(REVISION_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function recordRevision(
  history: RevisionHistoryState,
  sheet: CallSheet,
  now: Date = new Date(),
  id?: string,
  maxRevisions: number = MAX_REVISIONS,
): { history: RevisionHistoryState; recorded: CallSheetRevision | null } {
  if (history.revisions.length === 0) {
    if (!hasMeaningfulContent(sheet)) {
      return { history, recorded: null };
    }
    const initial = createInitialRevision(sheet, now, id);
    return {
      history: { version: 1, revisions: [initial] },
      recorded: initial,
    };
  }

  const latest = history.revisions[history.revisions.length - 1];
  const next = createNextRevision(latest, sheet, now, id);
  if (!next) {
    return { history, recorded: null };
  }

  const nextList = trimRevisions([...history.revisions, next], maxRevisions);
  return {
    history: { version: 1, revisions: nextList },
    recorded: next,
  };
}
