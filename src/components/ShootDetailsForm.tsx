import { useState } from 'react';
import type { ShootDetails } from '../types/callsheet';
import { LIMITS, validateShoot } from '../utils/validation';
import { Field } from './Field';
import { SectionHeading } from './SectionHeading';

interface ShootDetailsFormProps {
  shoot: ShootDetails;
  onChange: (patch: Partial<ShootDetails>) => void;
}

type Touched = Partial<Record<keyof ShootDetails, boolean>>;

/** Edits apply immediately (and auto-save); errors appear once a field is left. */
export function ShootDetailsForm({ shoot, onChange }: ShootDetailsFormProps) {
  const [touched, setTouched] = useState<Touched>({});
  const errors = validateShoot(shoot);
  const errorFor = (key: keyof ShootDetails) => (touched[key] ? errors[key] : undefined);
  const touch = (key: keyof ShootDetails) => () => setTouched((t) => ({ ...t, [key]: true }));

  return (
    <section className="editor-section" aria-labelledby="shoot-heading">
      <SectionHeading
        index="01"
        id="shoot-heading"
        title="Shoot details"
        description="The basics every crew member needs first."
      />

      <div className="shoot-grid">
        <Field id="production" label="Production" optional className="shoot-grid__wide">
          <input
            id="production"
            className="input"
            type="text"
            value={shoot.production}
            maxLength={LIMITS.production}
            placeholder="e.g. The Night Ferry"
            autoComplete="off"
            onChange={(e) => onChange({ production: e.target.value })}
          />
        </Field>

        <Field id="shoot-date" label="Shoot date" error={errorFor('date')}>
          <input
            id="shoot-date"
            className="input"
            type="date"
            value={shoot.date}
            required
            aria-invalid={Boolean(errorFor('date'))}
            aria-describedby="shoot-date-msg"
            onChange={(e) => onChange({ date: e.target.value })}
            onBlur={touch('date')}
          />
        </Field>

        <Field
          id="general-call"
          label="General call"
          error={errorFor('generalCallTime')}
          hint="When the whole crew is due on set."
        >
          <input
            id="general-call"
            className="input input--time"
            type="time"
            value={shoot.generalCallTime}
            required
            aria-invalid={Boolean(errorFor('generalCallTime'))}
            aria-describedby="general-call-msg"
            onChange={(e) => onChange({ generalCallTime: e.target.value })}
            onBlur={touch('generalCallTime')}
          />
        </Field>

        <Field
          id="location"
          label="Location"
          error={errorFor('location')}
          className="shoot-grid__wide"
        >
          <input
            id="location"
            className="input"
            type="text"
            value={shoot.location}
            required
            maxLength={LIMITS.location}
            placeholder="Venue name and address"
            autoComplete="off"
            aria-invalid={Boolean(errorFor('location'))}
            aria-describedby="location-msg"
            onChange={(e) => onChange({ location: e.target.value })}
            onBlur={touch('location')}
          />
        </Field>
      </div>
    </section>
  );
}
