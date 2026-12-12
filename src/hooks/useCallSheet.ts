import { useCallback, useEffect, useRef, useState } from 'react';
import type { CallSheet, CastMember, Scene, ShootDetails } from '../types/callsheet';
import { loadCallSheet, saveCallSheet } from '../utils/storage';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const SAVE_DELAY_MS = 400;

/** Insert or replace an item by id, without mutating the original array. */
function upsert<T extends { id: string }>(items: T[], item: T): T[] {
  const exists = items.some((existing) => existing.id === item.id);
  return exists ? items.map((existing) => (existing.id === item.id ? item : existing)) : [...items, item];
}

/**
 * Owns the call sheet state. Every change is auto-saved to LocalStorage
 * shortly after the user stops typing; there is no save button.
 */
export function useCallSheet() {
  const [initial] = useState(() => loadCallSheet());
  const [sheet, setSheet] = useState<CallSheet>(initial.sheet);
  // "Saved" is only shown when the data really is in storage.
  const [status, setStatus] = useState<SaveStatus>(initial.status === 'loaded' ? 'saved' : 'idle');
  const lastSaved = useRef(JSON.stringify(initial.sheet));
  const latest = useRef(sheet);

  useEffect(() => {
    latest.current = sheet;
    const json = JSON.stringify(sheet);
    if (json === lastSaved.current) return;
    setStatus('saving');
    const timer = window.setTimeout(() => {
      const ok = saveCallSheet(sheet);
      if (ok) lastSaved.current = json;
      setStatus(ok ? 'saved' : 'error');
    }, SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [sheet]);

  // Save immediately if the tab closes or the phone backgrounds the app mid-edit.
  useEffect(() => {
    const flush = () => {
      const json = JSON.stringify(latest.current);
      if (json !== lastSaved.current && saveCallSheet(latest.current)) lastSaved.current = json;
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const updateShoot = useCallback((patch: Partial<ShootDetails>) => {
    setSheet((current) => ({ ...current, shoot: { ...current.shoot, ...patch } }));
  }, []);

  const saveScene = useCallback((scene: Scene) => {
    setSheet((current) => ({ ...current, scenes: upsert(current.scenes, scene) }));
  }, []);

  const deleteScene = useCallback((id: string) => {
    setSheet((current) => ({ ...current, scenes: current.scenes.filter((s) => s.id !== id) }));
  }, []);

  const saveCast = useCallback((member: CastMember) => {
    setSheet((current) => ({ ...current, cast: upsert(current.cast, member) }));
  }, []);

  const deleteCast = useCallback((id: string) => {
    setSheet((current) => ({ ...current, cast: current.cast.filter((c) => c.id !== id) }));
  }, []);

  return {
    sheet,
    status,
    loadStatus: initial.status,
    updateShoot,
    saveScene,
    deleteScene,
    saveCast,
    deleteCast,
  };
}
