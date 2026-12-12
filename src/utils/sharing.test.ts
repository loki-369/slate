import { describe, expect, it } from 'vitest';
import type { CallSheet } from '../types/callsheet';
import type { ShareRevisionMeta } from '../types/revision';
import {
  buildShareUrl,
  decodeCallSheet,
  decodeShareSnapshot,
  encodeCallSheet,
  readShareToken,
} from './sharing';

const sheet: CallSheet = {
  shoot: {
    production: 'Le Café Noir',
    date: '2027-03-14',
    location: 'Rue de l’Église 12 — Café “Zoë”, دبي مارينا, 東京 🎬',
    generalCallTime: '06:00',
  },
  scenes: [{ id: 'a', sceneNumber: '01A', description: 'Morning <b>at</b> the station', time: '07:00' }],
  cast: [{ id: 'b', name: 'നിഹാൽ', character: 'हीरो', callTime: '06:30' }],
};

/** Independent base64url encoder, so tests don't just mirror the code under test. */
function toToken(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('share links', () => {
  it('round-trips a call sheet, including non-Latin scripts, emoji and HTML-like text', () => {
    expect(decodeCallSheet(encodeCallSheet(sheet))).toEqual(sheet);
  });

  it('produces a URL-safe token (no +, / or = characters)', () => {
    expect(encodeCallSheet(sheet)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('builds a URL that can be read back from its hash, replacing any existing hash', () => {
    const url = buildShareUrl(sheet, 'https://slate.example/app/#old');
    const hash = url.slice(url.indexOf('#'));
    expect(url.startsWith('https://slate.example/app/#sheet=')).toBe(true);
    expect(decodeCallSheet(readShareToken(hash) ?? '')).toEqual(sheet);
  });

  it('returns null for missing, damaged or wrong-shaped data', () => {
    expect(decodeCallSheet('')).toBeNull();
    expect(decodeCallSheet('not*base64')).toBeNull();
    expect(decodeCallSheet(encodeCallSheet(sheet).slice(0, 20))).toBeNull();
    expect(decodeCallSheet(toToken('just a string'))).toBeNull();
    expect(decodeCallSheet(toToken({ v: 1, sheet: { shoot: {}, scenes: 'x' } }))).toBeNull();
    expect(decodeCallSheet(toToken({ v: 2, sheet }))).toBeNull();
  });

  it('rejects a link with any damaged or duplicated row rather than showing a partial sheet', () => {
    const broken = { ...sheet, scenes: [...sheet.scenes, { id: 'x', sceneNumber: 7 }] };
    expect(decodeCallSheet(toToken({ v: 1, sheet: broken }))).toBeNull();
    const duplicated = { ...sheet, scenes: [sheet.scenes[0], sheet.scenes[0]] };
    expect(decodeCallSheet(toToken({ v: 1, sheet: duplicated }))).toBeNull();
  });

  it('ignores hashes that are not share links', () => {
    expect(readShareToken('')).toBeNull();
    expect(readShareToken('#preview')).toBeNull();
    expect(readShareToken('#sheet=')).toBe('');
  });

  it('round-trips optional revision metadata while preserving legacy links without rev', () => {
    const legacyToken = encodeCallSheet(sheet);
    expect(decodeShareSnapshot(legacyToken)).toEqual({ sheet, revision: null });

    const rev: ShareRevisionMeta = {
      revisionNumber: 3,
      updatedAt: '2027-03-14T05:30:00.000Z',
      totalChanges: 2,
      scenesAffected: 1,
      castAffected: 1,
      highlights: ['Scene 01A was moved from 06:30 AM to 07:00 AM.'],
    };
    const url = buildShareUrl(sheet, 'https://slate.example/app/', rev);
    const token = readShareToken(url.slice(url.indexOf('#'))) ?? '';
    expect(decodeShareSnapshot(token)).toEqual({ sheet, revision: rev });
    expect(decodeCallSheet(token)).toEqual(sheet);
  });

  it('rejects malformed revision metadata safely', () => {
    expect(decodeShareSnapshot(toToken({ v: 1, sheet, rev: { revisionNumber: 'bad' } }))).toBeNull();
  });
});
