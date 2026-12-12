import type { CallSheet, CastMember, Scene, ScheduleEvent } from '../types/callsheet';
import { isValidTime, toIsoDate, toMinutes } from './time';

/** Natural text compare so "2" < "10" and "12A" < "12B". */
function compareText(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

/** Returns a new array; the saved data is never mutated. */
export function sortScenes(scenes: readonly Scene[]): Scene[] {
  return [...scenes].sort(
    (a, b) => toMinutes(a.time) - toMinutes(b.time) || compareText(a.sceneNumber, b.sceneNumber),
  );
}

export function sortCast(cast: readonly CastMember[]): CastMember[] {
  return [...cast].sort(
    (a, b) => toMinutes(a.callTime) - toMinutes(b.callTime) || compareText(a.name, b.name),
  );
}

/** At the same minute: general call first, then cast arrivals, then scenes. */
const KIND_ORDER: Record<ScheduleEvent['kind'], number> = { general: 0, cast: 1, scene: 2 };

/**
 * Merges general call, cast calls and scenes into one chronological list.
 * Sorting is by real minutes, not by string. Array.prototype.sort is stable,
 * so pre-sorted cast and scenes keep their order when times tie.
 */
export function buildSchedule(sheet: CallSheet): ScheduleEvent[] {
  const events: ScheduleEvent[] = [];

  if (isValidTime(sheet.shoot.generalCallTime)) {
    events.push({ kind: 'general', key: 'general', time: sheet.shoot.generalCallTime });
  }
  for (const member of sortCast(sheet.cast)) {
    events.push({ kind: 'cast', key: `cast-${member.id}`, time: member.callTime, member });
  }
  for (const scene of sortScenes(sheet.scenes)) {
    events.push({ kind: 'scene', key: `scene-${scene.id}`, time: scene.time, scene });
  }

  return events.sort(
    (a, b) => toMinutes(a.time) - toMinutes(b.time) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind],
  );
}

/**
 * On the shoot day itself, returns the key of the next event at or after `now`.
 * On any other day there is no "next", so it returns null.
 */
export function findNextEventKey(
  events: readonly ScheduleEvent[],
  shootDate: string,
  now: Date,
): string | null {
  if (shootDate !== toIsoDate(now)) return null;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  // Events without a valid time (only possible in damaged data) are never "next".
  return events.find((event) => isValidTime(event.time) && toMinutes(event.time) >= nowMinutes)?.key ?? null;
}
