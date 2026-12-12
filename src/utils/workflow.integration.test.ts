import { describe, expect, it } from 'vitest';
import type { CallSheet } from '../types/callsheet';
import { evaluateContinuity } from './continuity';
import { buildShareRevisionMeta } from './revisions';
import {
  REVISION_STORAGE_KEY,
  createEmptyRevisionHistory,
  loadRevisionHistory,
  recordRevision,
  saveRevisionHistory,
} from './revisionStorage';
import { buildShareUrl, decodeShareSnapshot, readShareToken } from './sharing';
import { STORAGE_KEY, loadCallSheet, saveCallSheet } from './storage';

function memoryStore() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe('SLATE end-to-end workflow: CREATE -> CHECK -> SHARE -> TRACK', () => {
  it('validates, fixes issues, shares snapshot, records later revision, and preserves older links', () => {
    const store = memoryStore();

    // 1. Create initial incomplete call sheet
    const draft: CallSheet = {
      shoot: {
        production: 'The Night Ferry',
        date: '2027-03-14',
        location: '',
        generalCallTime: '06:00',
      },
      scenes: [
        { id: 'sc-1', sceneNumber: '01', description: 'Pier arrival', time: '' },
        { id: 'sc-2', sceneNumber: '01', description: 'Cabin talk', time: '09:00' },
      ],
      cast: [{ id: 'ca-1', name: 'Alex', character: 'John', callTime: '06:30' }],
    };

    // 2. Run Continuity Guard and observe issues
    const initialReport = evaluateContinuity(draft);
    expect(initialReport.status).toBe('attention_required');
    expect(initialReport.criticalCount).toBe(1); // missing location
    expect(initialReport.warningCount).toBe(2); // missing scene time + duplicate scene number

    // 3. Fix detected problems and confirm readiness updates
    const fixed: CallSheet = {
      ...draft,
      shoot: { ...draft.shoot, location: 'Kozhikode Harbor' },
      scenes: [
        { id: 'sc-1', sceneNumber: '01', description: 'Pier arrival', time: '07:30' },
        { id: 'sc-2', sceneNumber: '02', description: 'Cabin talk', time: '09:00' },
      ],
    };
    const readyReport = evaluateContinuity(fixed);
    expect(readyReport.status).toBe('ready');
    expect(readyReport.criticalCount).toBe(0);
    expect(readyReport.warningCount).toBe(0);

    // Save sheet & initial revision (Revision 01)
    expect(saveCallSheet(fixed, store)).toBe(true);
    let history = createEmptyRevisionHistory();
    const rev1Result = recordRevision(history, fixed, new Date('2027-03-12T08:00:00Z'), 'rev-1');
    history = rev1Result.history;
    expect(rev1Result.recorded?.revisionNumber).toBe(1);
    expect(saveRevisionHistory(history, store)).toBe(true);

    // 4. Share Revision 01 snapshot and decode in fresh context
    const rev1Url = buildShareUrl(
      fixed,
      'https://slate.example/',
      buildShareRevisionMeta(rev1Result.recorded!),
    );
    const rev1Token = readShareToken(rev1Url.slice(rev1Url.indexOf('#'))) ?? '';
    const rev1Snapshot = decodeShareSnapshot(rev1Token);
    expect(rev1Snapshot?.sheet).toEqual(fixed);
    expect(rev1Snapshot?.revision?.revisionNumber).toBe(1);
    expect(rev1Snapshot?.revision?.totalChanges).toBe(0);

    // 5. Edit original sheet later (move Scene 02, update Alex call, change location)
    const edited: CallSheet = {
      ...fixed,
      shoot: { ...fixed.shoot, location: 'Kochi Pier 4' },
      scenes: [
        fixed.scenes[0],
        { id: 'sc-2', sceneNumber: '02', description: 'Cabin talk', time: '10:30' },
      ],
      cast: [{ id: 'ca-1', name: 'Alex', character: 'John', callTime: '08:00' }],
    };
    saveCallSheet(edited, store);
    const rev2Result = recordRevision(history, edited, new Date('2027-03-12T10:30:00Z'), 'rev-2');
    history = rev2Result.history;
    saveRevisionHistory(history, store);

    expect(rev2Result.recorded?.revisionNumber).toBe(2);
    expect(rev2Result.recorded?.summary.totalChanges).toBe(3);
    expect(rev2Result.recorded?.summary.scenesAffected).toBe(1);
    expect(rev2Result.recorded?.summary.castAffected).toBe(1);
    expect(
      rev2Result.recorded?.summary.affectedPeople.some(
        (p) => p.name === 'Alex' && p.certainty === 'confirmed',
      ),
    ).toBe(true);
    expect(
      rev2Result.recorded?.summary.affectedPeople.some((p) => p.certainty === 'potential'),
    ).toBe(true);

    // 6. Share Revision 02 and verify both old Rev 01 link and new Rev 02 link work
    const rev2Url = buildShareUrl(
      edited,
      'https://slate.example/',
      buildShareRevisionMeta(rev2Result.recorded!),
    );
    const rev2Token = readShareToken(rev2Url.slice(rev2Url.indexOf('#'))) ?? '';
    const rev2Snapshot = decodeShareSnapshot(rev2Token);
    expect(rev2Snapshot?.revision?.revisionNumber).toBe(2);
    expect(rev2Snapshot?.revision?.totalChanges).toBe(3);
    expect(rev2Snapshot?.revision?.highlights.length).toBe(3);

    // Older Rev 01 snapshot remains intact & read-only
    expect(decodeShareSnapshot(rev1Token)?.sheet.shoot.location).toBe('Kozhikode Harbor');

    // Persisted LocalStorage reloads both sheet and revisions cleanly
    expect(store.data.has(STORAGE_KEY)).toBe(true);
    expect(store.data.has(REVISION_STORAGE_KEY)).toBe(true);
    expect(loadCallSheet(store).sheet).toEqual(edited);
    expect(loadRevisionHistory(store).history.revisions).toHaveLength(2);
  });
});
