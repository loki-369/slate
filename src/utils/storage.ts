import { createEmptyCallSheet, type CallSheet } from '../types/callsheet';
import { parseCallSheet } from './validation';

/** Bump the version if the saved shape ever changes. */
export const STORAGE_KEY = 'slate.callsheet.v1';
/** If saved data is damaged, the original text is copied here before anything can overwrite it. */
export const BACKUP_KEY = 'slate.callsheet.v1.backup';

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * empty      — nothing saved yet
 * loaded     — saved sheet restored as-is
 * recovered  — some records were damaged; the readable rest was restored
 * unreadable — nothing could be read; starting from a blank sheet
 */
export type LoadStatus = 'empty' | 'loaded' | 'recovered' | 'unreadable';

export interface LoadResult {
  sheet: CallSheet;
  status: LoadStatus;
}

function defaultStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null; // Storage can be blocked (privacy modes, embedded frames).
  }
}

function keepBackup(store: KeyValueStore, raw: string): void {
  try {
    store.setItem(BACKUP_KEY, raw);
  } catch {
    // Nothing more we can do; the original is still in STORAGE_KEY until the next save.
  }
}

/** Never throws. Damaged data is backed up and as much as possible is restored. */
export function loadCallSheet(store: KeyValueStore | null = defaultStore()): LoadResult {
  let raw: string | null = null;
  try {
    raw = store?.getItem(STORAGE_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (!store || !raw) return { sheet: createEmptyCallSheet(), status: 'empty' };

  let parsed = null;
  try {
    parsed = parseCallSheet(JSON.parse(raw));
  } catch {
    parsed = null;
  }

  if (parsed && parsed.dropped === 0) return { sheet: parsed.sheet, status: 'loaded' };

  keepBackup(store, raw);
  return parsed
    ? { sheet: parsed.sheet, status: 'recovered' }
    : { sheet: createEmptyCallSheet(), status: 'unreadable' };
}

/** Returns false if the browser refused to save (quota, blocked storage). */
export function saveCallSheet(
  sheet: CallSheet,
  store: KeyValueStore | null = defaultStore(),
): boolean {
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(sheet));
    return true;
  } catch {
    return false;
  }
}
