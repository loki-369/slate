import { afterEach, describe, expect, it, vi } from 'vitest';
import { createId } from './id';

describe('createId', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('creates unique ids', () => {
    const ids = new Set(Array.from({ length: 5000 }, createId));
    expect(ids.size).toBe(5000);
  });

  it('still creates unique ids where crypto.randomUUID is unavailable (plain HTTP)', () => {
    vi.stubGlobal('crypto', {});
    const ids = new Set(Array.from({ length: 5000 }, createId));
    expect(ids.size).toBe(5000);
  });
});
