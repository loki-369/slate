import type {
  ContinuityCallSheet,
  ContinuityIssue,
  ContinuityReport,
  ContinuityScene,
  ContinuitySeverity,
  ContinuityStatus,
} from '../types/continuity';
import { formatTime, isValidDate, isValidTime, toMinutes } from './time';

const SEVERITY_RANK: Record<ContinuitySeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

const CLOSE_SCENE_GAP_MINUTES = 15;
const EARLY_PRECALL_THRESHOLD_MINUTES = 180;

function sceneLabel(scene: Pick<ContinuityScene, 'sceneNumber' | 'description'>): string {
  const num = scene.sceneNumber.trim();
  if (num) return `Scene ${num}`;
  const desc = scene.description.trim();
  return desc ? `Scene "${desc}"` : 'Untitled scene';
}

function isOvernightSchedule(sheet: ContinuityCallSheet): {
  isOvernight: boolean;
  anchorMinutes: number;
} {
  const times: number[] = [];
  if (isValidTime(sheet.shoot.generalCallTime)) {
    times.push(toMinutes(sheet.shoot.generalCallTime));
  }
  for (const scene of sheet.scenes) {
    if (isValidTime(scene.time)) times.push(toMinutes(scene.time));
  }
  for (const member of sheet.cast) {
    if (isValidTime(member.callTime)) times.push(toMinutes(member.callTime));
  }

  if (times.length < 2) return { isOvernight: false, anchorMinutes: 0 };

  const hasLateEvening =
    (isValidTime(sheet.shoot.generalCallTime) &&
      toMinutes(sheet.shoot.generalCallTime) >= 15 * 60) ||
    times.some((m) => m >= 20 * 60);
  const hasPostMidnight = times.some((m) => m < 6 * 60);

  if (!hasLateEvening || !hasPostMidnight) {
    return { isOvernight: false, anchorMinutes: 0 };
  }

  const anchorMinutes = isValidTime(sheet.shoot.generalCallTime)
    ? toMinutes(sheet.shoot.generalCallTime)
    : 15 * 60;

  return { isOvernight: true, anchorMinutes };
}

function toShootDayMinutes(time: string, isOvernight: boolean, anchorMinutes: number): number {
  const mins = toMinutes(time);
  if (!Number.isFinite(mins)) return mins;
  if (isOvernight && mins < Math.min(anchorMinutes, 6 * 60)) {
    return mins + 24 * 60;
  }
  return mins;
}

function hasValidDuration(scene: ContinuityScene): scene is ContinuityScene & { durationMinutes: number } {
  return (
    typeof scene.durationMinutes === 'number' &&
    Number.isFinite(scene.durationMinutes) &&
    scene.durationMinutes > 0
  );
}

/**
 * Deterministic Continuity Guard validation engine.
 * Never fabricates durations, scene locations, or cast-to-scene links.
 */
export function evaluateContinuity(sheet: ContinuityCallSheet): ContinuityReport {
  const issues: ContinuityIssue[] = [];
  const { shoot, scenes, cast } = sheet;

  // ---- A. Missing / invalid shoot details ----
  if (!shoot.date.trim()) {
    issues.push({
      id: 'missing-shoot-date',
      rule: 'missing_shoot_date',
      severity: 'critical',
      category: 'Missing info',
      title: 'Missing shoot date',
      description: 'Add the shoot date so the crew knows which day this call sheet covers.',
      actionLabel: 'Set shoot date',
      target: { section: 'shoot', field: 'date' },
    });
  } else if (!isValidDate(shoot.date)) {
    issues.push({
      id: 'invalid-shoot-date',
      rule: 'invalid_shoot_date',
      severity: 'critical',
      category: 'Missing info',
      title: 'Invalid shoot date',
      description: `"${shoot.date}" is not a valid calendar date.`,
      actionLabel: 'Fix shoot date',
      target: { section: 'shoot', field: 'date' },
    });
  }

  if (!shoot.generalCallTime.trim()) {
    issues.push({
      id: 'missing-general-call',
      rule: 'missing_general_call',
      severity: 'critical',
      category: 'Missing info',
      title: 'Missing general call time',
      description: 'Crew general call time is required before distributing the call sheet.',
      actionLabel: 'Set general call',
      target: { section: 'shoot', field: 'generalCallTime' },
    });
  } else if (!isValidTime(shoot.generalCallTime)) {
    issues.push({
      id: 'invalid-general-call',
      rule: 'invalid_general_call',
      severity: 'critical',
      category: 'Timing',
      title: 'Invalid general call time',
      description: `General call time "${shoot.generalCallTime}" must use a valid HH:MM format.`,
      actionLabel: 'Fix general call',
      target: { section: 'shoot', field: 'generalCallTime' },
    });
  }

  if (!shoot.location.trim()) {
    issues.push({
      id: 'missing-location',
      rule: 'missing_location',
      severity: 'critical',
      category: 'Missing info',
      title: 'Missing shooting location',
      description: 'Add the venue name and address so cast and crew know where to report.',
      actionLabel: 'Set location',
      target: { section: 'shoot', field: 'location' },
    });
  }

  if (scenes.length === 0) {
    issues.push({
      id: 'no-scenes',
      rule: 'no_scenes',
      severity: 'info',
      category: 'Missing info',
      title: 'No scenes scheduled yet',
      description: 'Add at least one scene if this shoot day has scheduled setups.',
      actionLabel: 'Add scene',
      target: { section: 'scene' },
    });
  }

  if (cast.length === 0) {
    issues.push({
      id: 'no-cast',
      rule: 'no_cast',
      severity: 'info',
      category: 'Missing info',
      title: 'No cast listed yet',
      description: 'Add cast call times if actors are scheduled for this shoot day.',
      actionLabel: 'Add cast member',
      target: { section: 'cast' },
    });
  }

  // ---- A + G. Missing or invalid fields on scenes ----
  for (const scene of scenes) {
    const label = sceneLabel(scene);

    if (!scene.sceneNumber.trim()) {
      issues.push({
        id: `scene-missing-num-${scene.id}`,
        rule: 'missing_scene_number',
        severity: 'warning',
        category: 'Missing info',
        title: 'Scene missing scene number',
        description: `${label} has no scene number.`,
        actionLabel: 'Edit scene',
        target: { section: 'scene', sceneId: scene.id, field: 'sceneNumber' },
      });
    }

    if (!scene.description.trim()) {
      issues.push({
        id: `scene-missing-desc-${scene.id}`,
        rule: 'missing_scene_description',
        severity: 'warning',
        category: 'Missing info',
        title: `${label} missing description`,
        description: `${label} needs a brief description so the crew knows what is being filmed.`,
        actionLabel: `Edit ${label}`,
        target: { section: 'scene', sceneId: scene.id, field: 'description' },
      });
    }

    if (!scene.time.trim()) {
      issues.push({
        id: `scene-missing-time-${scene.id}`,
        rule: 'missing_scene_time',
        severity: 'warning',
        category: 'Timing',
        title: `${label} has no scheduled time`,
        description: `Without a scheduled time, ${label} sorts to the end of the timeline.`,
        actionLabel: `Set time for ${label}`,
        target: { section: 'scene', sceneId: scene.id, field: 'time' },
      });
    } else if (!isValidTime(scene.time)) {
      issues.push({
        id: `scene-invalid-time-${scene.id}`,
        rule: 'invalid_scene_time',
        severity: 'critical',
        category: 'Timing',
        title: `${label} has an invalid time`,
        description: `"${scene.time}" is not a valid 24-hour HH:MM time.`,
        actionLabel: `Fix ${label}`,
        target: { section: 'scene', sceneId: scene.id, field: 'time' },
      });
    }
  }

  // ---- A + G. Missing or invalid fields on cast ----
  for (const member of cast) {
    const nameLabel = member.name.trim() || 'Unnamed cast member';

    if (!member.name.trim()) {
      issues.push({
        id: `cast-missing-name-${member.id}`,
        rule: 'missing_cast_name',
        severity: 'warning',
        category: 'Missing info',
        title: 'Cast entry missing actor name',
        description: 'Add the actor’s name so call times can be attributed clearly.',
        actionLabel: 'Edit cast member',
        target: { section: 'cast', castId: member.id, field: 'name' },
      });
    }

    if (!member.character.trim()) {
      issues.push({
        id: `cast-missing-char-${member.id}`,
        rule: 'missing_cast_character',
        severity: 'warning',
        category: 'Missing info',
        title: `${nameLabel} missing character name`,
        description: `Add a character role for ${nameLabel}.`,
        actionLabel: `Edit ${nameLabel}`,
        target: { section: 'cast', castId: member.id, field: 'character' },
      });
    }

    if (!member.callTime.trim()) {
      issues.push({
        id: `cast-missing-time-${member.id}`,
        rule: 'missing_cast_time',
        severity: 'warning',
        category: 'Timing',
        title: `${nameLabel} has no call time`,
        description: `Set a call time for ${nameLabel}.`,
        actionLabel: `Edit ${nameLabel}`,
        target: { section: 'cast', castId: member.id, field: 'callTime' },
      });
    } else if (!isValidTime(member.callTime)) {
      issues.push({
        id: `cast-invalid-time-${member.id}`,
        rule: 'invalid_cast_time',
        severity: 'critical',
        category: 'Timing',
        title: `${nameLabel} has an invalid call time`,
        description: `"${member.callTime}" is not a valid 24-hour HH:MM time.`,
        actionLabel: `Fix ${nameLabel}`,
        target: { section: 'cast', castId: member.id, field: 'callTime' },
      });
    }
  }

  // ---- B. Duplicate scene numbers ----
  const scenesByNumber = new Map<string, ContinuityScene[]>();
  for (const scene of scenes) {
    const key = scene.sceneNumber.trim().toUpperCase();
    if (!key) continue;
    const list = scenesByNumber.get(key) ?? [];
    list.push(scene);
    scenesByNumber.set(key, list);
  }

  for (const [, group] of scenesByNumber) {
    if (group.length < 2) continue;
    const displayNum = group[0].sceneNumber.trim();
    issues.push({
      id: `duplicate-scene-${displayNum.toUpperCase()}`,
      rule: 'duplicate_scene_number',
      severity: 'warning',
      category: 'Duplicates',
      title: `Duplicate scene number: Scene ${displayNum}`,
      description: `Duplicate scene number: Scene ${displayNum} appears ${group.length} times.`,
      actionLabel: `Edit first Scene ${displayNum}`,
      target: { section: 'scene', sceneId: group[0].id, field: 'sceneNumber' },
      secondaryTargets: group.map((entry, idx) => ({
        label: `Scene ${entry.sceneNumber.trim()} (${isValidTime(entry.time) ? formatTime(entry.time) : `#${idx + 1}`})`,
        target: { section: 'scene', sceneId: entry.id, field: 'sceneNumber' },
      })),
    });
  }

  // ---- C. Duplicate cast records ----
  const castByName = new Map<string, typeof cast>();
  for (const member of cast) {
    const key = member.name.trim().toLowerCase();
    if (!key) continue;
    const list = castByName.get(key) ?? [];
    list.push(member);
    castByName.set(key, list);
  }

  for (const [, group] of castByName) {
    if (group.length < 2) continue;
    const chars = new Set(group.map((m) => m.character.trim().toLowerCase()).filter(Boolean));
    const times = new Set(group.map((m) => m.callTime.trim()).filter(Boolean));
    const hasExactOverlap = chars.size < group.length || times.size < group.length;
    const displayName = group[0].name.trim();

    if (hasExactOverlap) {
      issues.push({
        id: `duplicate-cast-${group[0].id}`,
        rule: 'duplicate_cast_record',
        severity: 'warning',
        category: 'Duplicates',
        title: `Possible duplicate cast entry: ${displayName}`,
        description: `${displayName} appears ${group.length} times with a matching character or call time.`,
        actionLabel: `Review ${displayName}`,
        target: { section: 'cast', castId: group[0].id },
        secondaryTargets: group.map((entry) => ({
          label: `${entry.name.trim()} (${entry.character.trim() || 'No character'})`,
          target: { section: 'cast', castId: entry.id },
        })),
      });
    } else {
      issues.push({
        id: `multi-role-cast-${group[0].id}`,
        rule: 'duplicate_cast_name_different_role',
        severity: 'info',
        category: 'Cast',
        title: `${displayName} listed ${group.length} times`,
        description: `${displayName} appears multiple times with different characters and call times — verify if intentional double-casting.`,
        actionLabel: `Review ${displayName}`,
        target: { section: 'cast', castId: group[0].id },
      });
    }
  }

  // ---- G. Overnight schedule detection ----
  const overnight = isOvernightSchedule(sheet);
  if (overnight.isOvernight) {
    issues.push({
      id: 'overnight-schedule-notice',
      rule: 'overnight_schedule',
      severity: 'info',
      category: 'Overnight',
      title: 'Overnight schedule detected',
      description:
        'Late-evening and post-midnight times appear on this call sheet. Slate sorts all times within one calendar day (00:00–23:59), so verify post-midnight entries are intended for this shoot.',
      actionLabel: 'Review general call',
      target: { section: 'shoot', field: 'generalCallTime' },
    });
  }

  // ---- Chronological scene checks (D, F) ----
  const timedScenes = scenes
    .filter((s) => isValidTime(s.time))
    .map((scene) => ({
      scene,
      start: toShootDayMinutes(scene.time, overnight.isOvernight, overnight.anchorMinutes),
    }))
    .sort((a, b) => a.start - b.start);

  for (let i = 0; i < timedScenes.length - 1; i++) {
    const prev = timedScenes[i];
    const curr = timedScenes[i + 1];
    const prevLabel = sceneLabel(prev.scene);
    const currLabel = sceneLabel(curr.scene);

    // D. Scene overlaps / close start times
    if (hasValidDuration(prev.scene)) {
      const prevEnd = prev.start + prev.scene.durationMinutes;
      if (prevEnd > curr.start) {
        issues.push({
          id: `scene-overlap-${prev.scene.id}-${curr.scene.id}`,
          rule: 'scene_overlap',
          severity: 'critical',
          category: 'Timing',
          title: `Schedule overlap: ${prevLabel} and ${currLabel}`,
          description: `${prevLabel} (${formatTime(prev.scene.time)}, ${prev.scene.durationMinutes} min) overlaps ${currLabel} (${formatTime(curr.scene.time)}).`,
          actionLabel: `Edit ${currLabel}`,
          target: { section: 'scene', sceneId: curr.scene.id, field: 'time' },
          secondaryTargets: [
            { label: `Edit ${prevLabel}`, target: { section: 'scene', sceneId: prev.scene.id, field: 'time' } },
            { label: `Edit ${currLabel}`, target: { section: 'scene', sceneId: curr.scene.id, field: 'time' } },
          ],
        });
      }
    } else if (curr.start === prev.start) {
      issues.push({
        id: `scene-same-time-${prev.scene.id}-${curr.scene.id}`,
        rule: 'scene_same_start_time',
        severity: 'warning',
        category: 'Timing',
        title: `Same start time: ${prevLabel} and ${currLabel}`,
        description: `${prevLabel} and ${currLabel} are both scheduled at ${formatTime(curr.scene.time)}. Scene durations are unavailable, so confirm whether this is a split unit or a conflict.`,
        actionLabel: `Edit ${currLabel}`,
        target: { section: 'scene', sceneId: curr.scene.id, field: 'time' },
        secondaryTargets: [
          { label: `Edit ${prevLabel}`, target: { section: 'scene', sceneId: prev.scene.id, field: 'time' } },
          { label: `Edit ${currLabel}`, target: { section: 'scene', sceneId: curr.scene.id, field: 'time' } },
        ],
      });
    } else {
      const gap = curr.start - prev.start;
      if (gap > 0 && gap < CLOSE_SCENE_GAP_MINUTES) {
        issues.push({
          id: `scene-close-gap-${prev.scene.id}-${curr.scene.id}`,
          rule: 'scene_close_start_times',
          severity: 'info',
          category: 'Timing',
          title: `Tight turnaround: ${prevLabel} → ${currLabel}`,
          description: `${prevLabel} (${formatTime(prev.scene.time)}) and ${currLabel} (${formatTime(curr.scene.time)}) are ${gap} minutes apart. Scene duration is not tracked in Slate — confirm there is enough time.`,
          actionLabel: `Review ${currLabel}`,
          target: { section: 'scene', sceneId: curr.scene.id, field: 'time' },
        });
      }
    }

    // F. Location transitions (only when scene-level locations exist on both scenes)
    const prevLoc = prev.scene.location?.trim();
    const currLoc = curr.scene.location?.trim();
    if (prevLoc && currLoc && prevLoc.toLowerCase() !== currLoc.toLowerCase()) {
      issues.push({
        id: `scene-location-change-${prev.scene.id}-${curr.scene.id}`,
        rule: 'scene_location_change',
        severity: 'warning',
        category: 'Locations',
        title: `Location change: ${prevLabel} → ${currLabel}`,
        description: `Location changes between consecutive scenes (${prevLoc} → ${currLoc}). Please verify travel arrangements.`,
        actionLabel: `Review ${currLabel}`,
        target: { section: 'scene', sceneId: curr.scene.id },
      });
    }
  }

  // ---- E. Cast schedule conflicts (only when reliable castIds relationships exist) ----
  const castById = new Map(cast.map((m) => [m.id, m]));
  const scenesByCastId = new Map<string, Array<{ scene: ContinuityScene; start: number }>>();

  for (const item of timedScenes) {
    const linked = item.scene.castIds;
    if (!Array.isArray(linked) || linked.length === 0) continue;
    for (const castId of new Set(linked)) {
      if (!castById.has(castId)) continue;
      const list = scenesByCastId.get(castId) ?? [];
      list.push(item);
      scenesByCastId.set(castId, list);
    }
  }

  for (const [castId, assigned] of scenesByCastId) {
    const member = castById.get(castId)!;
    const memberName = member.name.trim() || 'Unnamed cast';

    if (isValidTime(member.callTime)) {
      const callMin = toShootDayMinutes(
        member.callTime,
        overnight.isOvernight,
        overnight.anchorMinutes,
      );
      for (const item of assigned) {
        if (callMin > item.start) {
          const sLabel = sceneLabel(item.scene);
          issues.push({
            id: `cast-late-call-${member.id}-${item.scene.id}`,
            rule: 'cast_call_after_scene',
            severity: 'critical',
            category: 'Cast',
            title: `${memberName} called after ${sLabel}`,
            description: `${memberName}'s call time (${formatTime(member.callTime)}) is later than ${sLabel} (${formatTime(item.scene.time)}).`,
            actionLabel: `Edit ${memberName}'s call time`,
            target: { section: 'cast', castId: member.id, field: 'callTime' },
            secondaryTargets: [
              { label: `Edit ${memberName}`, target: { section: 'cast', castId: member.id, field: 'callTime' } },
              { label: `Edit ${sLabel}`, target: { section: 'scene', sceneId: item.scene.id, field: 'time' } },
            ],
          });
        }
      }
    }

    for (let i = 0; i < assigned.length - 1; i++) {
      const prev = assigned[i];
      const curr = assigned[i + 1];
      const prevLabel = sceneLabel(prev.scene);
      const currLabel = sceneLabel(curr.scene);

      if (hasValidDuration(prev.scene) && prev.start + prev.scene.durationMinutes > curr.start) {
        issues.push({
          id: `cast-scene-overlap-${member.id}-${prev.scene.id}-${curr.scene.id}`,
          rule: 'cast_overlapping_scenes',
          severity: 'critical',
          category: 'Cast',
          title: `${memberName} double-booked across scenes`,
          description: `${memberName} is assigned to overlapping scenes ${prevLabel} and ${currLabel}.`,
          actionLabel: `Review ${currLabel}`,
          target: { section: 'scene', sceneId: curr.scene.id, field: 'time' },
        });
      } else if (prev.start === curr.start) {
        issues.push({
          id: `cast-same-time-${member.id}-${prev.scene.id}-${curr.scene.id}`,
          rule: 'cast_simultaneous_scenes',
          severity: 'warning',
          category: 'Cast',
          title: `${memberName} assigned to two scenes at ${formatTime(curr.scene.time)}`,
          description: `${memberName} is linked to both ${prevLabel} and ${currLabel} at the same start time.`,
          actionLabel: `Review ${currLabel}`,
          target: { section: 'scene', sceneId: curr.scene.id, field: 'time' },
        });
      }
    }
  }

  // ---- H. General call time checks ----
  if (isValidTime(shoot.generalCallTime)) {
    const genMin = toShootDayMinutes(
      shoot.generalCallTime,
      overnight.isOvernight,
      overnight.anchorMinutes,
    );

    for (const item of timedScenes) {
      if (item.start < genMin) {
        const sLabel = sceneLabel(item.scene);
        issues.push({
          id: `scene-before-general-${item.scene.id}`,
          rule: 'scene_before_general_call',
          severity: 'warning',
          category: 'Timing',
          title: `${sLabel} starts before General Call`,
          description: `${sLabel} is scheduled at ${formatTime(item.scene.time)}, before General Call at ${formatTime(shoot.generalCallTime)}. Confirm whether a pre-call crew is planned.`,
          actionLabel: `Review ${sLabel}`,
          target: { section: 'scene', sceneId: item.scene.id, field: 'time' },
        });
      }
    }

    for (const member of cast) {
      if (!isValidTime(member.callTime)) continue;
      const callMin = toShootDayMinutes(
        member.callTime,
        overnight.isOvernight,
        overnight.anchorMinutes,
      );
      const diff = genMin - callMin;
      if (diff > EARLY_PRECALL_THRESHOLD_MINUTES) {
        const nameLabel = member.name.trim() || 'Cast member';
        issues.push({
          id: `cast-very-early-${member.id}`,
          rule: 'cast_much_earlier_than_general',
          severity: 'info',
          category: 'Cast',
          title: `${nameLabel} called well before General Call`,
          description: `${nameLabel} is called at ${formatTime(member.callTime)} (${Math.floor(diff / 60)}h ${diff % 60}m before General Call at ${formatTime(shoot.generalCallTime)}). Verify early pre-call arrangements.`,
          actionLabel: `Edit ${nameLabel}'s call time`,
          target: { section: 'cast', castId: member.id, field: 'callTime' },
        });
      }
    }
  }

  issues.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);

  let criticalCount = 0;
  let warningCount = 0;
  let infoCount = 0;
  for (const issue of issues) {
    if (issue.severity === 'critical') criticalCount++;
    else if (issue.severity === 'warning') warningCount++;
    else infoCount++;
  }

  const status: ContinuityStatus =
    criticalCount > 0 ? 'attention_required' : warningCount > 0 ? 'needs_review' : 'ready';

  return {
    status,
    criticalCount,
    warningCount,
    infoCount,
    issues,
  };
}
