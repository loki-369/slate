import { describe, expect, it } from 'vitest';
import type { CallSheet } from '../types/callsheet';
import { BACKUP_KEY, STORAGE_KEY, loadCallSheet, saveCallSheet } from './storage';

const sheet: CallSheet = {
  shoot: { production: 'Keep me', date: '2027-03-14', location: 'Studio 4', generalCallTime: '06:00' },
  scenes: [{ id: 'a', sceneNumber: '01A', description: 'Station', time: '07:00' }],
  cast: [{ id: 'b', name: 'Alex', character: 'John', callTime: '06:30' }],
};

function memoryStore(initial?: string) {
  const data = new Map<string, string>(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe('storage', () => {
  it('saves and restores exactly', () => {
    const store = memoryStore();
    expect(saveCallSheet(sheet, store)).toBe(true);
    expect(loadCallSheet(store)).toEqual({ sheet, status: 'loaded' });
  });

  it('starts empty when nothing is saved or storage is unavailable', () => {
    expect(loadCallSheet(memoryStore()).status).toBe('empty');
    expect(loadCallSheet(memoryStore('')).status).toBe('empty');
    expect(loadCallSheet(null).status).toBe('empty');
  });

  it('backs up unreadable data instead of silently losing it', () => {
    for (const raw of ['{not json', '{"shoot":null}', '[]', 'null', '{"shoot":{"date":"2027-01-01"']) {
      const store = memoryStore(raw);
      const result = loadCallSheet(store);
      expect(result.status).toBe('unreadable');
      expect(result.sheet.scenes).toEqual([]);
      expect(store.data.get(BACKUP_KEY)).toBe(raw);
    }
  });

  it('keeps every readable record when one record is damaged', () => {
    const raw = JSON.stringify({ ...sheet, scenes: [...sheet.scenes, { id: 'x', sceneNumber: 2 }] });
    const store = memoryStore(raw);
    const result = loadCallSheet(store);
    expect(result.status).toBe('recovered');
    expect(result.sheet).toEqual(sheet);
    expect(store.data.get(BACKUP_KEY)).toBe(raw);
  });

  it('ignores unknown properties and fills a missing optional field', () => {
    const { production: _omit, ...shootWithoutProduction } = sheet.shoot;
    void _omit;
    const raw = JSON.stringify({ ...sheet, extra: true, shoot: { ...shootWithoutProduction, foo: 1 } });
    const result = loadCallSheet(memoryStore(raw));
    expect(result.status).toBe('loaded');
    expect(result.sheet.shoot).toEqual({ ...sheet.shoot, production: '' });
    expect(result.sheet).not.toHaveProperty('extra');
  });

  it('reports failure when the browser refuses to save (e.g. quota exceeded)', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    };
    expect(saveCallSheet(sheet, full)).toBe(false);
  });
});
