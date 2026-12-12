import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CallSheet, CastMember, Scene, ShootDetails } from '../types/callsheet';
import type { CallSheetRevision, ChangeSummary, RevisionHistoryState } from '../types/revision';
import { evaluateContinuity } from '../utils/continuity';
import {
  diffCallSheets,
  hasMeaningfulContent,
  summarizeChanges,
} from '../utils/revisions';
import {
  loadRevisionHistory,
  recordRevision,
  saveRevisionHistory,
  type RevisionLoadStatus,
} from '../utils/revisionStorage';
import { loadCallSheet, saveCallSheet } from '../utils/storage';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const SAVE_DELAY_MS = 400;
const SHOOT_REVISION_IDLE_MS = 1500;

/** Insert or replace an item by id, without mutating the original array. */
function upsert<T extends { id: string }>(items: T[], item: T): T[] {
  const exists = items.some((existing) => existing.id === item.id);
  return exists
    ? items.map((existing) => (existing.id === item.id ? item : existing))
    : [...items, item];
}

function initializeHookState() {
  const initialSheet = loadCallSheet();
  const initialRevisions = loadRevisionHistory();

  let history = initialRevisions.history;
  let migrated = false;

  if (history.revisions.length === 0 && hasMeaningfulContent(initialSheet.sheet)) {
    const result = recordRevision(history, initialSheet.sheet);
    history = result.history;
    migrated = result.recorded !== null;
  }

  return {
    initialSheet,
    initialRevisions,
    history,
    migrated,
  };
}

/**
 * Owns the call sheet state, Continuity Guard validation, and Change Intelligence
 * revision history. Autosaves to LocalStorage and records meaningful revisions
 * without creating per-keystroke noise.
 */
export function useCallSheet() {
  const [boot] = useState(initializeHookState);
  const [sheet, setSheet] = useState<CallSheet>(boot.initialSheet.sheet);
  const [history, setHistory] = useState<RevisionHistoryState>(boot.history);
  // "Saved" is only shown when the data really is in storage.
  const [status, setStatus] = useState<SaveStatus>(
    boot.initialSheet.status === 'loaded' ? 'saved' : 'idle',
  );

  const lastSaved = useRef(JSON.stringify(boot.initialSheet.sheet));
  const latestSheet = useRef(sheet);
  const latestHistory = useRef(history);
  const pendingDiscreteCommit = useRef(false);
  const shootRevisionTimer = useRef<number | null>(null);
  const migratedSaved = useRef(false);

  const clearShootTimer = useCallback(() => {
    if (shootRevisionTimer.current !== null) {
      window.clearTimeout(shootRevisionTimer.current);
      shootRevisionTimer.current = null;
    }
  }, []);

  const commitRevision = useCallback(
    (targetSheet?: CallSheet): CallSheetRevision | null => {
      clearShootTimer();
      const candidate = targetSheet ?? latestSheet.current;
      const { history: nextHistory, recorded } = recordRevision(latestHistory.current, candidate);
      if (recorded) {
        latestHistory.current = nextHistory;
        setHistory(nextHistory);
        saveRevisionHistory(nextHistory);
        return recorded;
      }
      const revisions = latestHistory.current.revisions;
      return revisions.length > 0 ? revisions[revisions.length - 1] : null;
    },
    [clearShootTimer],
  );

  // Persist initial migration cleanly after mount if an existing sheet had no revision history yet.
  useEffect(() => {
    if (boot.migrated && !migratedSaved.current) {
      migratedSaved.current = true;
      saveRevisionHistory(boot.history);
    }
  }, [boot]);

  useEffect(() => {
    latestSheet.current = sheet;
    const json = JSON.stringify(sheet);

    if (pendingDiscreteCommit.current) {
      pendingDiscreteCommit.current = false;
      commitRevision(sheet);
    } else {
      clearShootTimer();
      shootRevisionTimer.current = window.setTimeout(() => {
        commitRevision(latestSheet.current);
      }, SHOOT_REVISION_IDLE_MS);
    }

    if (json === lastSaved.current) return;
    setStatus('saving');
    const timer = window.setTimeout(() => {
      const ok = saveCallSheet(sheet);
      if (ok) lastSaved.current = json;
      setStatus(ok ? 'saved' : 'error');
    }, SAVE_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [sheet, commitRevision, clearShootTimer]);

  // Save immediately if the tab closes or the phone backgrounds the app mid-edit.
  useEffect(() => {
    const flush = () => {
      const json = JSON.stringify(latestSheet.current);
      if (json !== lastSaved.current && saveCallSheet(latestSheet.current)) {
        lastSaved.current = json;
      }
      commitRevision(latestSheet.current);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearShootTimer();
    };
  }, [commitRevision, clearShootTimer]);

  const updateShoot = useCallback((patch: Partial<ShootDetails>) => {
    setSheet((current) => ({ ...current, shoot: { ...current.shoot, ...patch } }));
  }, []);

  const commitShootEdits = useCallback(() => {
    commitRevision(latestSheet.current);
  }, [commitRevision]);

  const saveScene = useCallback((scene: Scene) => {
    pendingDiscreteCommit.current = true;
    setSheet((current) => ({ ...current, scenes: upsert(current.scenes, scene) }));
  }, []);

  const deleteScene = useCallback((id: string) => {
    pendingDiscreteCommit.current = true;
    setSheet((current) => ({
      ...current,
      scenes: current.scenes.filter((s) => s.id !== id),
    }));
  }, []);

  const saveCast = useCallback((member: CastMember) => {
    pendingDiscreteCommit.current = true;
    setSheet((current) => ({ ...current, cast: upsert(current.cast, member) }));
  }, []);

  const deleteCast = useCallback((id: string) => {
    pendingDiscreteCommit.current = true;
    setSheet((current) => ({
      ...current,
      cast: current.cast.filter((c) => c.id !== id),
    }));
  }, []);

  const continuityReport = useMemo(() => evaluateContinuity(sheet), [sheet]);

  const latestRevision =
    history.revisions.length > 0 ? history.revisions[history.revisions.length - 1] : null;

  const pendingSummary: ChangeSummary | null = useMemo(() => {
    if (!latestRevision) return null;
    const diff = diffCallSheets(latestRevision.snapshot, sheet);
    if (diff.length === 0) return null;
    return summarizeChanges(diff, latestRevision.snapshot, sheet);
  }, [latestRevision, sheet]);

  return {
    sheet,
    status,
    loadStatus: boot.initialSheet.status,
    revisionLoadStatus: boot.initialRevisions.status as RevisionLoadStatus,
    revisions: history.revisions,
    latestRevision,
    pendingSummary,
    continuityReport,
    updateShoot,
    commitShootEdits,
    commitRevision,
    saveScene,
    deleteScene,
    saveCast,
    deleteCast,
  };
}
