import { describe, expect, it } from 'vitest';
import type { CallSheet } from '../types/callsheet';
import {
  areCallSheetsEquivalent,
  buildShareRevisionMeta,
  createInitialRevision,
  createNextRevision,
  diffCallSheets,
  formatRevisionCode,
  formatRevisionTimestamp,
  summarizeChanges,
} from './revisions';
import {
  MAX_REVISIONS,
  REVISION_BACKUP_KEY,
  REVISION_STORAGE_KEY,
  createEmptyRevisionHistory,
  loadRevisionHistory,
  recordRevision,
  saveRevisionHistory,
} from './revisionStorage';

const baseSheet: CallSheet = {
  shoot: {
    production: 'Night Ferry',
    date: '2027-03-14',
    location: 'Kozhikode',
    generalCallTime: '06:00',
  },
  scenes: [
    { id: 'sc-1', sceneNumber: '01', description: 'Harbor arrival', time: '07:30' },
    { id: 'sc-2', sceneNumber: '02', description: 'Deck dialogue', time: '09:00' },
  ],
  cast: [
    { id: 'ca-1', name: 'Alex', character: 'John', callTime: '06:30' },
    { id: 'ca-2', name: 'Sarah', character: 'Maya', callTime: '08:00' },
  ],
};

function memoryStore(initial?: string) {
  const data = new Map<string, string>(
    initial === undefined ? [] : [[REVISION_STORAGE_KEY, initial]],
  );
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe('Change Intelligence — diffing & revisions', () => {
  it('1. creates an initial revision from the initial call sheet', () => {
    const rev = createInitialRevision(baseSheet, new Date('2027-03-10T10:30:00Z'), 'rev-1');
    expect(rev.revisionNumber).toBe(1);
    expect(rev.changes).toEqual([]);
    expect(rev.summary.totalChanges).toBe(0);
    expect(rev.snapshot).toEqual(baseSheet);
  });

  it('2–4. detects shoot date, location, and general call time changes', () => {
    const updated: CallSheet = {
      ...baseSheet,
      shoot: {
        ...baseSheet.shoot,
        date: '2027-03-15',
        location: 'Kochi',
        generalCallTime: '07:00',
      },
    };
    const changes = diffCallSheets(baseSheet, updated);
    expect(changes.map((c) => c.field)).toEqual(['date', 'location', 'generalCallTime']);
    expect(changes[1].oldValue).toBe('Kozhikode');
    expect(changes[1].newValue).toBe('Kochi');
    expect(changes[1].summary).toContain('Kozhikode');
    expect(changes[1].summary).toContain('Kochi');

    const summary = summarizeChanges(changes, baseSheet, updated);
    expect(summary.totalChanges).toBe(3);
    expect(summary.affectedPeople.some((p) => p.certainty === 'potential')).toBe(true);
  });

  it('5–7. detects adding, removing, and changing scene times', () => {
    const updated: CallSheet = {
      ...baseSheet,
      scenes: [
        { id: 'sc-1', sceneNumber: '01', description: 'Harbor arrival', time: '08:30' },
        { id: 'sc-3', sceneNumber: '03', description: 'Pier walk', time: '11:00' },
      ],
    };
    const changes = diffCallSheets(baseSheet, updated);
    expect(changes).toHaveLength(3);
    expect(changes.find((c) => c.operation === 'removed')?.entityId).toBe('sc-2');
    expect(changes.find((c) => c.operation === 'added')?.entityId).toBe('sc-3');
    const moved = changes.find((c) => c.operation === 'modified' && c.field === 'time');
    expect(moved?.summary).toContain('Scene 01');
    expect(moved?.summary).toContain('07:30 AM');
    expect(moved?.summary).toContain('08:30 AM');
  });

  it('8–10. detects adding, removing, and changing cast call times', () => {
    const updated: CallSheet = {
      ...baseSheet,
      cast: [
        { id: 'ca-1', name: 'Alex', character: 'John', callTime: '07:15' },
        { id: 'ca-3', name: 'Nihal', character: 'Captain', callTime: '08:45' },
      ],
    };
    const changes = diffCallSheets(baseSheet, updated);
    expect(changes).toHaveLength(3);
    expect(changes.find((c) => c.operation === 'removed')?.entityId).toBe('ca-2');
    expect(changes.find((c) => c.operation === 'added')?.entityId).toBe('ca-3');
    const callChange = changes.find((c) => c.operation === 'modified' && c.field === 'callTime');
    expect(callChange?.summary).toContain("Alex's call time");

    const summary = summarizeChanges(changes, baseSheet, updated);
    expect(summary.castAffected).toBe(3);
    expect(summary.affectedPeople.filter((p) => p.certainty === 'confirmed')).toHaveLength(3);
  });

  it('11. does not create a duplicate revision when data is unchanged or only reordered', () => {
    const rev1 = createInitialRevision(baseSheet, new Date('2027-03-10T10:00:00Z'), 'rev-1');
    const reordered: CallSheet = {
      ...baseSheet,
      scenes: [...baseSheet.scenes].reverse(),
      cast: [...baseSheet.cast].reverse(),
    };
    expect(areCallSheetsEquivalent(baseSheet, reordered)).toBe(true);
    expect(createNextRevision(rev1, reordered)).toBeNull();
  });

  it('12. attributes changes using stable IDs even when array positions swap', () => {
    const swapped: CallSheet = {
      ...baseSheet,
      scenes: [
        { ...baseSheet.scenes[1], time: '10:30' },
        baseSheet.scenes[0],
      ],
    };
    const changes = diffCallSheets(baseSheet, swapped);
    expect(changes).toHaveLength(1);
    expect(changes[0].entityId).toBe('sc-2');
    expect(changes[0].oldValue).toBe('09:00 AM');
    expect(changes[0].newValue).toBe('10:30 AM');
  });

  it('formats revision labels and compact share metadata', () => {
    const rev1 = createInitialRevision(baseSheet, new Date('2027-03-10T10:00:00Z'), 'rev-1');
    const rev2 = createNextRevision(
      rev1,
      { ...baseSheet, shoot: { ...baseSheet.shoot, location: 'Kochi' } },
      new Date('2027-03-10T10:30:00Z'),
      'rev-2',
    )!;
    expect(formatRevisionCode(rev2.revisionNumber)).toBe('REVISION 02');
    expect(formatRevisionTimestamp(rev2.createdAt)).not.toBe('Unknown time');
    const meta = buildShareRevisionMeta(rev2);
    expect(meta.revisionNumber).toBe(2);
    expect(meta.totalChanges).toBe(1);
    expect(meta.highlights[0]).toContain('Kozhikode');
  });
});

describe('Change Intelligence — storage, migration, and limits', () => {
  it('13. persists and reloads revision history across browser refreshes', () => {
    const store = memoryStore();
    let history = createEmptyRevisionHistory();
    history = recordRevision(history, baseSheet, new Date('2027-03-10T09:00:00Z'), 'r1').history;
    history = recordRevision(
      history,
      { ...baseSheet, shoot: { ...baseSheet.shoot, location: 'Kochi' } },
      new Date('2027-03-10T10:00:00Z'),
      'r2',
    ).history;

    expect(saveRevisionHistory(history, store)).toBe(true);
    const loaded = loadRevisionHistory(store);
    expect(loaded.status).toBe('loaded');
    expect(loaded.history.revisions).toHaveLength(2);
    expect(loaded.history.revisions[1].revisionNumber).toBe(2);
  });

  it('14. safely initializes Revision 01 when migrating an existing saved sheet with empty history', () => {
    const emptyHistory = loadRevisionHistory(memoryStore());
    expect(emptyHistory.status).toBe('empty');
    const migrated = recordRevision(emptyHistory.history, baseSheet, new Date('2027-03-10T09:00:00Z'), 'r1');
    expect(migrated.recorded?.revisionNumber).toBe(1);
    expect(migrated.history.revisions).toHaveLength(1);
  });

  it('15. handles corrupted or partially damaged revision data without crashing and backs it up', () => {
    const badRaw = '{not valid json';
    const badStore = memoryStore(badRaw);
    const badResult = loadRevisionHistory(badStore);
    expect(badResult.status).toBe('unreadable');
    expect(badResult.history.revisions).toEqual([]);
    expect(badStore.data.get(REVISION_BACKUP_KEY)).toBe(badRaw);

    const rev1 = createInitialRevision(baseSheet, new Date('2027-03-10T09:00:00Z'), 'r1');
    const partialRaw = JSON.stringify({
      version: 1,
      revisions: [rev1, { id: 'broken', revisionNumber: 'bad' }],
    });
    const partialStore = memoryStore(partialRaw);
    const partialResult = loadRevisionHistory(partialStore);
    expect(partialResult.status).toBe('recovered');
    expect(partialResult.history.revisions).toHaveLength(1);
    expect(partialStore.data.get(REVISION_BACKUP_KEY)).toBe(partialRaw);
  });

  it('16. enforces MAX_REVISIONS history limit while preserving latest revisions', () => {
    let history = createEmptyRevisionHistory();
    for (let i = 0; i < MAX_REVISIONS + 5; i++) {
      const sheet: CallSheet = {
        ...baseSheet,
        shoot: { ...baseSheet.shoot, location: `Location ${i}` },
      };
      history = recordRevision(history, sheet, new Date(2027, 2, 10, 9, i), `r-${i}`).history;
    }
    expect(history.revisions).toHaveLength(MAX_REVISIONS);
    expect(history.revisions[0].revisionNumber).toBe(6);
    expect(history.revisions[MAX_REVISIONS - 1].revisionNumber).toBe(MAX_REVISIONS + 5);
  });
});
