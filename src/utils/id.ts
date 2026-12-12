/**
 * Stable ids for scenes and cast. crypto.randomUUID only exists on HTTPS or
 * localhost, so fall back for plain-HTTP testing on a phone over the LAN.
 */
export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
