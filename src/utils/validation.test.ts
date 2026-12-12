import { describe, expect, it } from 'vitest';
import { hasErrors, validateCast, validateScene, validateShoot } from './validation';

describe('validation', () => {
  it('requires every shoot field except production', () => {
    const errors = validateShoot({ production: '', date: '', location: '  ', generalCallTime: '' });
    expect(Object.keys(errors).sort()).toEqual(['date', 'generalCallTime', 'location']);
  });

  it('rejects impossible dates and malformed times', () => {
    const errors = validateShoot({
      production: '',
      date: '2027-02-30',
      location: 'Studio',
      generalCallTime: '25:00',
    });
    expect(errors.date).toBeDefined();
    expect(errors.generalCallTime).toBeDefined();
  });

  it('accepts free-form scene numbers like 01A and 12B', () => {
    for (const sceneNumber of ['01A', '12B', '24', 'INS 3']) {
      expect(hasErrors(validateScene({ sceneNumber, description: 'x', time: '07:00' }))).toBe(false);
    }
  });

  it('flags missing scene and cast fields', () => {
    expect(validateScene({ sceneNumber: '', description: '', time: '' })).toHaveProperty('time');
    expect(Object.keys(validateCast({ name: ' ', character: '', callTime: '9' }))).toHaveLength(3);
  });

  it('limits description length', () => {
    const description = 'a'.repeat(141);
    expect(validateScene({ sceneNumber: '1', description, time: '07:00' }).description).toBeDefined();
  });
});
