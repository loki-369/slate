import { describe, expect, it } from 'vitest';
import { createEmptyCallSheet } from '../types/callsheet';
import type { ContinuityCallSheet } from '../types/continuity';
import { evaluateContinuity } from './continuity';

const validSheet: ContinuityCallSheet = {
  shoot: {
    production: 'The Night Ferry',
    date: '2027-03-14',
    location: 'Pier 4, Kochi',
    generalCallTime: '06:00',
  },
  scenes: [
    { id: 's1', sceneNumber: '01', description: 'Harbor arrival', time: '07:00' },
    { id: 's2', sceneNumber: '02', description: 'Ferry boarding', time: '08:30' },
  ],
  cast: [
    { id: 'c1', name: 'Alex Rivera', character: 'John', callTime: '06:30' },
    { id: 'c2', name: 'Sarah Khan', character: 'Maya', callTime: '07:30' },
  ],
};

describe('Continuity Guard', () => {
  it('1. marks a complete valid call sheet as READY', () => {
    const report = evaluateContinuity(validSheet);
    expect(report.status).toBe('ready');
    expect(report.criticalCount).toBe(0);
    expect(report.warningCount).toBe(0);
    expect(report.issues).toEqual([]);
  });

  it('2–4. detects missing shoot date, location, and general call time as critical', () => {
    const report = evaluateContinuity({
      ...validSheet,
      shoot: { production: '', date: '', location: '', generalCallTime: '' },
    });
    expect(report.status).toBe('attention_required');
    expect(report.criticalCount).toBe(3);
    const rules = report.issues.map((i) => i.rule);
    expect(rules).toContain('missing_shoot_date');
    expect(rules).toContain('missing_location');
    expect(rules).toContain('missing_general_call');
  });

  it('5. flags missing scene time as a warning (not critical)', () => {
    const report = evaluateContinuity({
      ...validSheet,
      scenes: [{ id: 's1', sceneNumber: '01', description: 'Arrival', time: '' }],
    });
    expect(report.status).toBe('needs_review');
    expect(report.criticalCount).toBe(0);
    expect(report.issues.some((i) => i.rule === 'missing_scene_time' && i.severity === 'warning')).toBe(
      true,
    );
  });

  it('6. detects duplicate scene numbers and links both entries', () => {
    const report = evaluateContinuity({
      ...validSheet,
      scenes: [
        { id: 's1', sceneNumber: '01', description: 'Opening shot', time: '07:00' },
        { id: 's2', sceneNumber: '01', description: 'Cafe conversation', time: '09:00' },
      ],
    });
    const dup = report.issues.find((i) => i.rule === 'duplicate_scene_number');
    expect(dup).toBeDefined();
    expect(dup?.description).toContain('Scene 01');
    expect(dup?.secondaryTargets).toHaveLength(2);
  });

  it('7. detects duplicate cast records without flagging different actors playing similar roles', () => {
    const dupReport = evaluateContinuity({
      ...validSheet,
      cast: [
        { id: 'c1', name: 'Alex Rivera', character: 'John', callTime: '06:30' },
        { id: 'c2', name: 'Alex Rivera', character: 'John', callTime: '08:00' },
      ],
    });
    expect(dupReport.issues.some((i) => i.rule === 'duplicate_cast_record')).toBe(true);

    const differentActorsSameRole = evaluateContinuity({
      ...validSheet,
      cast: [
        { id: 'c1', name: 'Alex Rivera', character: 'John', callTime: '06:30' },
        { id: 'c2', name: 'Sam Lee', character: 'Young John', callTime: '08:00' },
      ],
    });
    expect(
      differentActorsSameRole.issues.some((i) => i.rule === 'duplicate_cast_record'),
    ).toBe(false);
  });

  it('8. detects invalid time values as critical', () => {
    const report = evaluateContinuity({
      ...validSheet,
      scenes: [{ id: 's1', sceneNumber: '01', description: 'Shot', time: '25:99' }],
    });
    expect(report.status).toBe('attention_required');
    expect(report.issues.some((i) => i.rule === 'invalid_scene_time' && i.severity === 'critical')).toBe(
      true,
    );
  });

  it('9–10. detects missing scene descriptions and missing cast names', () => {
    const report = evaluateContinuity({
      ...validSheet,
      scenes: [{ id: 's1', sceneNumber: '01', description: '  ', time: '07:00' }],
      cast: [{ id: 'c1', name: '', character: 'John', callTime: '06:30' }],
    });
    const rules = report.issues.map((i) => i.rule);
    expect(rules).toContain('missing_scene_description');
    expect(rules).toContain('missing_cast_name');
  });

  it('11. detects overlapping scene schedules when durations exist, and flags close starts when unavailable', () => {
    const withDurations = evaluateContinuity({
      ...validSheet,
      scenes: [
        { id: 's1', sceneNumber: '01', description: 'A', time: '07:00', durationMinutes: 90 },
        { id: 's2', sceneNumber: '02', description: 'B', time: '08:00', durationMinutes: 45 },
      ],
    });
    expect(withDurations.issues.some((i) => i.rule === 'scene_overlap' && i.severity === 'critical')).toBe(
      true,
    );

    const withoutDurations = evaluateContinuity({
      ...validSheet,
      scenes: [
        { id: 's1', sceneNumber: '01', description: 'A', time: '07:00' },
        { id: 's2', sceneNumber: '02', description: 'B', time: '07:10' },
      ],
    });
    expect(
      withoutDurations.issues.some(
        (i) => i.rule === 'scene_close_start_times' && i.severity === 'info',
      ),
    ).toBe(true);
    expect(withoutDurations.issues.some((i) => i.rule === 'scene_overlap')).toBe(false);
  });

  it('12. detects cast schedule conflicts only when cast-to-scene links exist', () => {
    const report = evaluateContinuity({
      ...validSheet,
      scenes: [
        {
          id: 's1',
          sceneNumber: '01',
          description: 'Dock',
          time: '07:00',
          durationMinutes: 60,
          castIds: ['c2'],
        },
        {
          id: 's2',
          sceneNumber: '02',
          description: 'Bridge',
          time: '07:30',
          durationMinutes: 45,
          castIds: ['c2'],
        },
      ],
      cast: [{ id: 'c2', name: 'Sarah Khan', character: 'Maya', callTime: '08:00' }],
    });
    const rules = report.issues.map((i) => i.rule);
    expect(rules).toContain('cast_call_after_scene');
    expect(rules).toContain('cast_overlapping_scenes');
  });

  it('13. detects consecutive scenes at different locations when scene locations exist', () => {
    const report = evaluateContinuity({
      ...validSheet,
      scenes: [
        { id: 's1', sceneNumber: '01', description: 'A', time: '07:00', location: 'Studio A' },
        { id: 's2', sceneNumber: '02', description: 'B', time: '09:00', location: 'Pier 4' },
      ],
    });
    const locIssue = report.issues.find((i) => i.rule === 'scene_location_change');
    expect(locIssue).toBeDefined();
    expect(locIssue?.description).toContain('verify travel arrangements');
  });

  it('14. handles overnight schedules carefully without false pre-call or overlap errors', () => {
    const overnight = evaluateContinuity({
      shoot: {
        production: 'Midnight Run',
        date: '2027-03-14',
        location: 'Old Town',
        generalCallTime: '19:00',
      },
      scenes: [
        { id: 's1', sceneNumber: '01', description: 'Alley', time: '22:00', durationMinutes: 90 },
        { id: 's2', sceneNumber: '02', description: 'Diner', time: '00:30', durationMinutes: 60, castIds: ['c1'] },
      ],
      cast: [{ id: 'c1', name: 'Alex', character: 'Lead', callTime: '23:00' }],
    });
    expect(overnight.criticalCount).toBe(0);
    expect(overnight.issues.some((i) => i.rule === 'overnight_schedule' && i.severity === 'info')).toBe(
      true,
    );
    expect(overnight.issues.some((i) => i.rule === 'scene_before_general_call')).toBe(false);
    expect(overnight.issues.some((i) => i.rule === 'cast_call_after_scene')).toBe(false);
  });

  it('15. updates status from needs_review/attention_required to ready after fixing issues', () => {
    const broken: ContinuityCallSheet = {
      ...validSheet,
      shoot: { ...validSheet.shoot, location: '' },
      scenes: [{ id: 's1', sceneNumber: '01', description: 'A', time: '' }],
    };
    expect(evaluateContinuity(broken).status).toBe('attention_required');

    const fixed: ContinuityCallSheet = {
      ...validSheet,
      scenes: [{ id: 's1', sceneNumber: '01', description: 'A', time: '07:00' }],
    };
    expect(evaluateContinuity(fixed).status).toBe('ready');
  });

  it('16–17. handles an empty call sheet and multiple simultaneous warnings cleanly', () => {
    const empty = evaluateContinuity(createEmptyCallSheet());
    expect(empty.status).toBe('attention_required');
    expect(empty.criticalCount).toBe(3);
    expect(empty.infoCount).toBe(2);

    const multi = evaluateContinuity({
      ...validSheet,
      scenes: [
        { id: 's1', sceneNumber: '01', description: '', time: '05:30' },
        { id: 's2', sceneNumber: '01', description: 'B', time: '' },
      ],
    });
    expect(multi.warningCount).toBeGreaterThanOrEqual(4);
    expect(multi.status).toBe('needs_review');
  });
});
