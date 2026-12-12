import type { CallSheet, CastMember, Scene } from '../types/callsheet';
import type {
  AffectedPerson,
  CallSheetRevision,
  ChangeSummary,
  FieldChange,
  ShareRevisionMeta,
} from '../types/revision';
import { createId } from './id';
import { formatDate, formatTime, isValidDate, isValidTime } from './time';

const MAX_SHARE_HIGHLIGHTS = 5;
const MAX_HIGHLIGHT_LENGTH = 120;

export function cloneCallSheet(sheet: CallSheet): CallSheet {
  return {
    shoot: {
      production: sheet.shoot.production,
      date: sheet.shoot.date,
      location: sheet.shoot.location,
      generalCallTime: sheet.shoot.generalCallTime,
    },
    scenes: sheet.scenes.map((s) => ({
      id: s.id,
      sceneNumber: s.sceneNumber,
      description: s.description,
      time: s.time,
    })),
    cast: sheet.cast.map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character,
      callTime: c.callTime,
    })),
  };
}

export function hasMeaningfulContent(sheet: CallSheet): boolean {
  const { shoot, scenes, cast } = sheet;
  return Boolean(
    shoot.production.trim() ||
      shoot.date.trim() ||
      shoot.location.trim() ||
      shoot.generalCallTime.trim() ||
      scenes.length > 0 ||
      cast.length > 0,
  );
}

function displayDate(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return 'Not set';
  return isValidDate(trimmed) ? formatDate(trimmed, 'short') : trimmed;
}

function displayTime(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return 'Not set';
  return isValidTime(trimmed) ? formatTime(trimmed) : trimmed;
}

function displayText(value: string): string {
  const trimmed = value.trim();
  return trimmed || 'Not set';
}

function sceneLabel(scene: Pick<Scene, 'sceneNumber' | 'description'>): string {
  const num = scene.sceneNumber.trim();
  if (num) return `Scene ${num}`;
  const desc = scene.description.trim();
  return desc ? `Scene (${desc})` : 'Untitled scene';
}

function castLabel(member: Pick<CastMember, 'name' | 'character'>): string {
  return member.name.trim() || member.character.trim() || 'Unnamed cast';
}

/**
 * Compares two CallSheet snapshots using stable IDs for scenes and cast.
 * Reordering arrays in memory never produces spurious diffs.
 */
export function diffCallSheets(previous: CallSheet, current: CallSheet): FieldChange[] {
  const changes: FieldChange[] = [];

  // 1. Shoot details
  if (previous.shoot.production.trim() !== current.shoot.production.trim()) {
    const oldVal = displayText(previous.shoot.production);
    const newVal = displayText(current.shoot.production);
    changes.push({
      id: 'shoot:production',
      category: 'shoot',
      operation: 'modified',
      entityLabel: 'Production',
      field: 'production',
      oldValue: oldVal,
      newValue: newVal,
      summary:
        !previous.shoot.production.trim()
          ? `Production title set to "${newVal}".`
          : !current.shoot.production.trim()
            ? `Production title "${oldVal}" was cleared.`
            : `Production title changed from "${oldVal}" to "${newVal}".`,
    });
  }

  if (previous.shoot.date.trim() !== current.shoot.date.trim()) {
    const oldVal = displayDate(previous.shoot.date);
    const newVal = displayDate(current.shoot.date);
    changes.push({
      id: 'shoot:date',
      category: 'shoot',
      operation: 'modified',
      entityLabel: 'Shoot date',
      field: 'date',
      oldValue: oldVal,
      newValue: newVal,
      summary: `Shoot date changed from ${oldVal} to ${newVal}.`,
    });
  }

  if (previous.shoot.location.trim() !== current.shoot.location.trim()) {
    const oldVal = displayText(previous.shoot.location);
    const newVal = displayText(current.shoot.location);
    changes.push({
      id: 'shoot:location',
      category: 'shoot',
      operation: 'modified',
      entityLabel: 'Location',
      field: 'location',
      oldValue: oldVal,
      newValue: newVal,
      summary: `Shooting location changed from ${oldVal} to ${newVal}.`,
    });
  }

  if (previous.shoot.generalCallTime.trim() !== current.shoot.generalCallTime.trim()) {
    const oldVal = displayTime(previous.shoot.generalCallTime);
    const newVal = displayTime(current.shoot.generalCallTime);
    changes.push({
      id: 'shoot:generalCallTime',
      category: 'shoot',
      operation: 'modified',
      entityLabel: 'General call',
      field: 'generalCallTime',
      oldValue: oldVal,
      newValue: newVal,
      summary: `General call time changed from ${oldVal} to ${newVal}.`,
    });
  }

  // 2. Scenes by stable ID
  const prevScenes = new Map(previous.scenes.map((s) => [s.id, s]));
  const currScenes = new Map(current.scenes.map((s) => [s.id, s]));

  for (const prev of previous.scenes) {
    if (!currScenes.has(prev.id)) {
      const label = sceneLabel(prev);
      const timeStr = displayTime(prev.time);
      changes.push({
        id: `scene:${prev.id}:removed`,
        category: 'scene',
        operation: 'removed',
        entityId: prev.id,
        entityLabel: label,
        oldValue: `${timeStr}${prev.description.trim() ? ` — ${prev.description.trim()}` : ''}`,
        summary: `${label} (${timeStr}) was removed.`,
      });
    }
  }

  for (const curr of current.scenes) {
    const prev = prevScenes.get(curr.id);
    if (!prev) {
      const label = sceneLabel(curr);
      const timeStr = displayTime(curr.time);
      changes.push({
        id: `scene:${curr.id}:added`,
        category: 'scene',
        operation: 'added',
        entityId: curr.id,
        entityLabel: label,
        newValue: `${timeStr}${curr.description.trim() ? ` — ${curr.description.trim()}` : ''}`,
        summary: `${label} (${timeStr}${curr.description.trim() ? ` — ${curr.description.trim()}` : ''}) was added.`,
      });
      continue;
    }

    const label = sceneLabel(curr);
    if (prev.sceneNumber.trim() !== curr.sceneNumber.trim()) {
      const oldVal = displayText(prev.sceneNumber);
      const newVal = displayText(curr.sceneNumber);
      changes.push({
        id: `scene:${curr.id}:sceneNumber`,
        category: 'scene',
        operation: 'modified',
        entityId: curr.id,
        entityLabel: label,
        field: 'sceneNumber',
        oldValue: oldVal,
        newValue: newVal,
        summary: `Scene number changed from ${oldVal} to ${newVal}.`,
      });
    }

    if (prev.time.trim() !== curr.time.trim()) {
      const oldVal = displayTime(prev.time);
      const newVal = displayTime(curr.time);
      changes.push({
        id: `scene:${curr.id}:time`,
        category: 'scene',
        operation: 'modified',
        entityId: curr.id,
        entityLabel: label,
        field: 'time',
        oldValue: oldVal,
        newValue: newVal,
        summary: `${label} was moved from ${oldVal} to ${newVal}.`,
      });
    }

    if (prev.description.trim() !== curr.description.trim()) {
      const oldVal = displayText(prev.description);
      const newVal = displayText(curr.description);
      changes.push({
        id: `scene:${curr.id}:description`,
        category: 'scene',
        operation: 'modified',
        entityId: curr.id,
        entityLabel: label,
        field: 'description',
        oldValue: oldVal,
        newValue: newVal,
        summary: `${label} description changed from "${oldVal}" to "${newVal}".`,
      });
    }
  }

  // 3. Cast by stable ID
  const prevCast = new Map(previous.cast.map((m) => [m.id, m]));
  const currCast = new Map(current.cast.map((m) => [m.id, m]));

  for (const prev of previous.cast) {
    if (!currCast.has(prev.id)) {
      const label = castLabel(prev);
      const charPart = prev.character.trim() ? ` (${prev.character.trim()})` : '';
      changes.push({
        id: `cast:${prev.id}:removed`,
        category: 'cast',
        operation: 'removed',
        entityId: prev.id,
        entityLabel: label,
        oldValue: `${displayTime(prev.callTime)}${charPart}`,
        summary: `${label}${charPart} was removed from cast.`,
      });
    }
  }

  for (const curr of current.cast) {
    const prev = prevCast.get(curr.id);
    if (!prev) {
      const label = castLabel(curr);
      const charPart = curr.character.trim() ? `${curr.character.trim()}, ` : '';
      const timeStr = displayTime(curr.callTime);
      changes.push({
        id: `cast:${curr.id}:added`,
        category: 'cast',
        operation: 'added',
        entityId: curr.id,
        entityLabel: label,
        newValue: `${charPart}call ${timeStr}`,
        summary: `${label} (${charPart}call ${timeStr}) was added to cast.`,
      });
      continue;
    }

    const label = castLabel(curr);
    if (prev.name.trim() !== curr.name.trim()) {
      const oldVal = displayText(prev.name);
      const newVal = displayText(curr.name);
      changes.push({
        id: `cast:${curr.id}:name`,
        category: 'cast',
        operation: 'modified',
        entityId: curr.id,
        entityLabel: label,
        field: 'name',
        oldValue: oldVal,
        newValue: newVal,
        summary: `Cast member name changed from ${oldVal} to ${newVal}.`,
      });
    }

    if (prev.character.trim() !== curr.character.trim()) {
      const oldVal = displayText(prev.character);
      const newVal = displayText(curr.character);
      changes.push({
        id: `cast:${curr.id}:character`,
        category: 'cast',
        operation: 'modified',
        entityId: curr.id,
        entityLabel: label,
        field: 'character',
        oldValue: oldVal,
        newValue: newVal,
        summary: `${label}'s character changed from ${oldVal} to ${newVal}.`,
      });
    }

    if (prev.callTime.trim() !== curr.callTime.trim()) {
      const oldVal = displayTime(prev.callTime);
      const newVal = displayTime(curr.callTime);
      changes.push({
        id: `cast:${curr.id}:callTime`,
        category: 'cast',
        operation: 'modified',
        entityId: curr.id,
        entityLabel: label,
        field: 'callTime',
        oldValue: oldVal,
        newValue: newVal,
        summary: `${label}'s call time has changed from ${oldVal} to ${newVal}.`,
      });
    }
  }

  return changes;
}

export function areCallSheetsEquivalent(a: CallSheet, b: CallSheet): boolean {
  return diffCallSheets(a, b).length === 0;
}

/**
 * Identifies affected people honestly from available data:
 * - Cast changes are confirmed directly by member ID.
 * - Shoot-wide date/location/general call changes potentially affect the whole team.
 * - Scene changes mark potential impact unless explicit cast links exist.
 */
export function detectAffectedPeople(
  changes: FieldChange[],
  previous: CallSheet,
  current: CallSheet,
): AffectedPerson[] {
  const byId = new Map<string, AffectedPerson>();
  const prevCastMap = new Map(previous.cast.map((c) => [c.id, c]));
  const currCastMap = new Map(current.cast.map((c) => [c.id, c]));

  const addEntry = (
    id: string,
    name: string,
    certainty: 'confirmed' | 'potential',
    reason: string,
    roleOrDetail?: string,
  ) => {
    const existing = byId.get(id);
    if (existing) {
      if (!existing.reasons.includes(reason)) existing.reasons.push(reason);
      if (certainty === 'confirmed') existing.certainty = 'confirmed';
      return;
    }
    byId.set(id, {
      id,
      name,
      roleOrDetail,
      certainty,
      reasons: [reason],
    });
  };

  for (const change of changes) {
    if (change.category === 'cast' && change.entityId) {
      const member = currCastMap.get(change.entityId) ?? prevCastMap.get(change.entityId);
      const detail = member?.character.trim() ? `as ${member.character.trim()}` : undefined;
      addEntry(
        `cast-${change.entityId}`,
        member?.name.trim() || change.entityLabel,
        'confirmed',
        change.summary,
        detail,
      );
      continue;
    }

    if (
      change.category === 'shoot' &&
      (change.field === 'date' || change.field === 'location' || change.field === 'generalCallTime')
    ) {
      addEntry(
        'team-shoot',
        'Entire shoot team',
        'potential',
        change.summary,
        'Potentially affected — shoot-wide schedule or location update',
      );
      continue;
    }

    if (change.category === 'scene' && change.entityId) {
      addEntry(
        `scene-team-${change.entityId}`,
        `Anyone working ${change.entityLabel}`,
        'potential',
        change.summary,
        'Potentially affected — Slate does not link individual cast or crew to scenes',
      );
    }
  }

  return Array.from(byId.values());
}

export function summarizeChanges(
  changes: FieldChange[],
  previous: CallSheet,
  current: CallSheet,
): ChangeSummary {
  const sceneIds = new Set<string>();
  const castIds = new Set<string>();
  let addedCount = 0;
  let removedCount = 0;
  let modifiedCount = 0;

  for (const change of changes) {
    if (change.category === 'scene' && change.entityId) sceneIds.add(change.entityId);
    if (change.category === 'cast' && change.entityId) castIds.add(change.entityId);
    if (change.operation === 'added') addedCount++;
    else if (change.operation === 'removed') removedCount++;
    else modifiedCount++;
  }

  return {
    totalChanges: changes.length,
    scenesAffected: sceneIds.size,
    castAffected: castIds.size,
    addedCount,
    removedCount,
    modifiedCount,
    changes,
    affectedPeople: detectAffectedPeople(changes, previous, current),
  };
}

export function createInitialRevision(
  sheet: CallSheet,
  now: Date = new Date(),
  id: string = createId(),
): CallSheetRevision {
  const snapshot = cloneCallSheet(sheet);
  return {
    id,
    revisionNumber: 1,
    createdAt: now.toISOString(),
    snapshot,
    changes: [],
    summary: summarizeChanges([], snapshot, snapshot),
  };
}

export function createNextRevision(
  previousRevision: CallSheetRevision,
  current: CallSheet,
  now: Date = new Date(),
  id: string = createId(),
): CallSheetRevision | null {
  const changes = diffCallSheets(previousRevision.snapshot, current);
  if (changes.length === 0) return null;

  const snapshot = cloneCallSheet(current);
  return {
    id,
    revisionNumber: previousRevision.revisionNumber + 1,
    createdAt: now.toISOString(),
    snapshot,
    changes,
    summary: summarizeChanges(changes, previousRevision.snapshot, snapshot),
  };
}

export function formatRevisionTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown time';

  const datePart = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
  })
    .format(date)
    .toUpperCase();

  const timePart = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  return `${datePart}, ${timePart}`;
}

export function formatRevisionCode(revisionNumber: number): string {
  return `REVISION ${String(revisionNumber).padStart(2, '0')}`;
}

export function buildShareRevisionMeta(revision: CallSheetRevision): ShareRevisionMeta {
  const highlights = revision.changes.slice(0, MAX_SHARE_HIGHLIGHTS).map((change) => {
    const text = change.summary.trim();
    return text.length > MAX_HIGHLIGHT_LENGTH
      ? `${text.slice(0, MAX_HIGHLIGHT_LENGTH - 1)}…`
      : text;
  });

  return {
    revisionNumber: revision.revisionNumber,
    updatedAt: revision.createdAt,
    totalChanges: revision.summary.totalChanges,
    scenesAffected: revision.summary.scenesAffected,
    castAffected: revision.summary.castAffected,
    highlights,
  };
}
