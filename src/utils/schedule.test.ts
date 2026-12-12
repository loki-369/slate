import { describe, expect, it } from 'vitest';
import type { CallSheet } from '../types/callsheet';
import { buildSchedule, findNextEventKey, sortCast, sortScenes } from './schedule';
import { formatTime } from './time';

const sheet: CallSheet = {
  shoot: { production: 'Test', date: '2027-03-14', location: 'Studio 4', generalCallTime: '07:00' },
  scenes: [
    { id: 's1', sceneNumber: '12', description: 'Late scene', time: '14:30' },
    { id: 's2', sceneNumber: '2', description: 'Early scene', time: '09:00' },
    { id: 's3', sceneNumber: '10A', description: 'Same time as 2', time: '09:00' },
  ],
  cast: [
    { id: 'c1', name: 'Sarah', character: 'Emma', callTime: '10:00' },
    { id: 'c2', name: 'Alex', character: 'John', callTime: '06:30' },
    { id: 'c3', name: 'Ben', character: 'Guard', callTime: '09:00' },
  ],
};

describe('sorting', () => {
  it('sorts scenes by real time, then naturally by scene number', () => {
    expect(sortScenes(sheet.scenes).map((s) => s.sceneNumber)).toEqual(['2', '10A', '12']);
  });

  it('sorts by minutes, not by string (9:00 before 10:00)', () => {
    expect(sortCast(sheet.cast).map((c) => c.name)).toEqual(['Alex', 'Ben', 'Sarah']);
  });

  it('does not mutate the saved arrays', () => {
    const before = sheet.scenes.map((s) => s.id);
    sortScenes(sheet.scenes);
    buildSchedule(sheet);
    expect(sheet.scenes.map((s) => s.id)).toEqual(before);
  });
});

describe('buildSchedule', () => {
  it('merges every event into one chronological list without losing any', () => {
    const events = buildSchedule(sheet);
    expect(events).toHaveLength(1 + sheet.cast.length + sheet.scenes.length);
    expect(events.map((e) => e.key)).toEqual([
      'cast-c2', // 06:30 — cast can be called before general call
      'general', // 07:00
      'cast-c3', // 09:00 — cast arrives before the scene at the same minute
      'scene-s2', // 09:00
      'scene-s3', // 09:00
      'cast-c1', // 10:00
      'scene-s1', // 14:30
    ]);
  });

  it('omits general call when it is not set', () => {
    const events = buildSchedule({ ...sheet, shoot: { ...sheet.shoot, generalCallTime: '' } });
    expect(events.some((e) => e.kind === 'general')).toBe(false);
  });
});

describe('findNextEventKey', () => {
  const events = buildSchedule(sheet);

  it('returns the next event on the shoot day', () => {
    expect(findNextEventKey(events, '2027-03-14', new Date(2027, 2, 14, 9, 30))).toBe('cast-c1');
  });

  it('returns null on any other day', () => {
    expect(findNextEventKey(events, '2027-03-14', new Date(2027, 2, 15, 9, 30))).toBeNull();
    expect(findNextEventKey(events, '2027-03-14', new Date(2027, 2, 13, 9, 30))).toBeNull();
  });

  it('treats an event at the current minute as next, and nothing once all have passed', () => {
    expect(findNextEventKey(events, '2027-03-14', new Date(2027, 2, 14, 10, 0))).toBe('cast-c1');
    expect(findNextEventKey(events, '2027-03-14', new Date(2027, 2, 14, 23, 59))).toBeNull();
  });

  it('marks only the first of several events at the same time', () => {
    const at9 = findNextEventKey(events, '2027-03-14', new Date(2027, 2, 14, 8, 0));
    expect(at9).toBe('cast-c3');
  });

  it('never marks an event with an invalid time as next', () => {
    const damaged = buildSchedule({
      ...sheet,
      scenes: [{ id: 'bad', sceneNumber: '9', description: 'x', time: '' }],
      cast: [],
    });
    expect(findNextEventKey(damaged, '2027-03-14', new Date(2027, 2, 14, 22, 0))).toBeNull();
  });
});

describe('buildSchedule with random input', () => {
  const randomTime = () =>
    `${String(Math.floor(Math.random() * 24)).padStart(2, '0')}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}`;

  it('always returns every event exactly once, in non-decreasing time order', () => {
    for (let run = 0; run < 200; run++) {
      const random: CallSheet = {
        shoot: { ...sheet.shoot, generalCallTime: randomTime() },
        scenes: Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, sceneNumber: `${i}`, description: '', time: randomTime() })),
        cast: Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, name: 'Same Name', character: '', callTime: randomTime() })),
      };
      const before = JSON.stringify(random);
      const events = buildSchedule(random);
      const minutes = events.map((e) => Number(e.time.slice(0, 2)) * 60 + Number(e.time.slice(3)));
      expect(events).toHaveLength(25);
      expect(new Set(events.map((e) => e.key)).size).toBe(25);
      expect(minutes.every((m, i) => i === 0 || m >= minutes[i - 1])).toBe(true);
      expect(JSON.stringify(random)).toBe(before);
    }
  });

  it('covers the full day, early morning to late night', () => {
    const times = ['23:30', '05:00', '17:45', '12:00', '09:15', '06:30'];
    const events = buildSchedule({
      shoot: { ...sheet.shoot, generalCallTime: '' },
      cast: [],
      scenes: times.map((time, i) => ({ id: `${i}`, sceneNumber: `${i}`, description: '', time })),
    });
    expect(events.map((e) => e.time)).toEqual(['05:00', '06:30', '09:15', '12:00', '17:45', '23:30']);
  });
});

describe('formatTime', () => {
  it('formats 24-hour input as padded 12-hour time', () => {
    expect(formatTime('06:05')).toBe('06:05 AM');
    expect(formatTime('00:15')).toBe('12:15 AM');
    expect(formatTime('12:00')).toBe('12:00 PM');
    expect(formatTime('18:45')).toBe('06:45 PM');
    expect(formatTime('bad')).toBe('--:--');
  });
});
