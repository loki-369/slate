import type { CallSheet } from '../types/callsheet';
import { parseCallSheet } from './validation';

/** Share links look like: https://app.example/#sheet=<base64url data> */
const HASH_PREFIX = '#sheet=';
const PAYLOAD_VERSION = 1;

interface SharePayload {
  v: number;
  sheet: CallSheet;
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

export function encodeCallSheet(sheet: CallSheet): string {
  const payload: SharePayload = { v: PAYLOAD_VERSION, sheet };
  return toBase64Url(JSON.stringify(payload));
}

/** Returns null for anything malformed instead of throwing. */
export function decodeCallSheet(token: string): CallSheet | null {
  try {
    const payload: unknown = JSON.parse(fromBase64Url(token));
    if (typeof payload !== 'object' || payload === null) return null;
    const { v, sheet } = payload as Partial<SharePayload>;
    if (v !== PAYLOAD_VERSION) return null;
    // A shared sheet must be complete: never show a crew a sheet with rows silently missing.
    const parsed = parseCallSheet(sheet);
    return parsed && parsed.dropped === 0 ? parsed.sheet : null;
  } catch {
    return null;
  }
}

export function buildShareUrl(sheet: CallSheet, baseUrl: string): string {
  const base = baseUrl.split('#')[0];
  return `${base}${HASH_PREFIX}${encodeCallSheet(sheet)}`;
}

/**
 * Reads the share token from a location hash.
 * Returns null when the hash is not a share link (normal editor mode),
 * or the token string (possibly empty or invalid) when it is.
 */
export function readShareToken(hash: string): string | null {
  return hash.startsWith(HASH_PREFIX) ? hash.slice(HASH_PREFIX.length) : null;
}
