import type { CallSheet } from '../types/callsheet';
import type { ShareRevisionMeta } from '../types/revision';
import { parseCallSheet } from './validation';

/** Share links look like: https://app.example/#sheet=<base64url data> */
const HASH_PREFIX = '#sheet=';
const PAYLOAD_VERSION = 1;

interface SharePayload {
  v: number;
  sheet: CallSheet;
  rev?: ShareRevisionMeta;
}

export interface ShareSnapshot {
  sheet: CallSheet;
  revision: ShareRevisionMeta | null;
}

/** UTF-8 safe base64url (handles names like "Zoë" or "café"). */
function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(token: string): string {
  const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function parseShareRevisionMeta(value: unknown): ShareRevisionMeta | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (
    typeof raw.revisionNumber !== 'number' ||
    !Number.isInteger(raw.revisionNumber) ||
    raw.revisionNumber < 1 ||
    typeof raw.updatedAt !== 'string' ||
    typeof raw.totalChanges !== 'number' ||
    typeof raw.scenesAffected !== 'number' ||
    typeof raw.castAffected !== 'number' ||
    !Array.isArray(raw.highlights)
  ) {
    return null;
  }
  const highlights = raw.highlights
    .filter((item): item is string => typeof item === 'string')
    .slice(0, 8);
  return {
    revisionNumber: raw.revisionNumber,
    updatedAt: raw.updatedAt,
    totalChanges: raw.totalChanges,
    scenesAffected: raw.scenesAffected,
    castAffected: raw.castAffected,
    highlights,
  };
}

export function encodeCallSheet(sheet: CallSheet, revision?: ShareRevisionMeta): string {
  const payload: SharePayload = revision
    ? { v: PAYLOAD_VERSION, sheet, rev: revision }
    : { v: PAYLOAD_VERSION, sheet };
  return toBase64Url(JSON.stringify(payload));
}

/**
 * Decodes both the CallSheet and optional revision metadata from a share token.
 * Backward-compatible with legacy links that omit `rev`.
 */
export function decodeShareSnapshot(token: string): ShareSnapshot | null {
  try {
    const payload: unknown = JSON.parse(fromBase64Url(token));
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return null;
    const { v, sheet, rev } = payload as Partial<SharePayload>;
    if (v !== PAYLOAD_VERSION) return null;
    // A shared sheet must be complete: never show a crew a sheet with rows silently missing.
    const parsed = parseCallSheet(sheet);
    if (!parsed || parsed.dropped !== 0) return null;

    if (rev !== undefined) {
      const parsedRev = parseShareRevisionMeta(rev);
      if (!parsedRev) return null;
      return { sheet: parsed.sheet, revision: parsedRev };
    }
    return { sheet: parsed.sheet, revision: null };
  } catch {
    return null;
  }
}

/** Returns null for anything malformed instead of throwing. */
export function decodeCallSheet(token: string): CallSheet | null {
  return decodeShareSnapshot(token)?.sheet ?? null;
}

export function buildShareUrl(
  sheet: CallSheet,
  baseUrl: string,
  revision?: ShareRevisionMeta,
): string {
  const base = baseUrl.split('#')[0];
  return `${base}${HASH_PREFIX}${encodeCallSheet(sheet, revision)}`;
}

/**
 * Reads the share token from a location hash.
 * Returns null when the hash is not a share link (normal editor mode),
 * or the token string (possibly empty or invalid) when it is.
 */
export function readShareToken(hash: string): string | null {
  return hash.startsWith(HASH_PREFIX) ? hash.slice(HASH_PREFIX.length) : null;
}
