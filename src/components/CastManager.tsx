import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { CastInput, CastMember } from '../types/callsheet';
import type { FocusRequest } from '../types/continuity';
import { useReturnFocus } from '../hooks/useReturnFocus';
import { createId } from '../utils/id';
import { sortCast } from '../utils/schedule';
import { formatTime } from '../utils/time';
import { hasErrors, LIMITS, validateCast } from '../utils/validation';
import { Field } from './Field';
import { RowActions } from './RowActions';
import { SectionHeading } from './SectionHeading';

interface CastManagerProps {
  cast: CastMember[];
  onSave: (member: CastMember) => void;
  onDelete: (id: string) => void;
  focusRequest?: FocusRequest | null;
}

type Editing = null | 'new' | string;

export function CastManager({ cast, onSave, onDelete, focusRequest }: CastManagerProps) {
  const [editing, setEditing] = useState<Editing>(null);
  const [lastSavedId, setLastSavedId] = useState<string | null>(null);
  const [pendingFocusField, setPendingFocusField] = useState<string | null>(null);
  const sorted = useMemo(() => sortCast(cast), [cast]);

  const { sectionRef, returnFocusTo } = useReturnFocus<HTMLElement>();
  const handledFocusId = useRef<number | null>(null);

  useEffect(() => {
    if (!focusRequest || focusRequest.target.section !== 'cast') return;
    if (handledFocusId.current === focusRequest.id) return;
    handledFocusId.current = focusRequest.id;

    const { castId, field } = focusRequest.target;
    if (castId && cast.some((m) => m.id === castId)) {
      setEditing(castId);
      setPendingFocusField(field ?? 'callTime');
    } else {
      setEditing('new');
      setPendingFocusField(field ?? 'callTime');
    }
  }, [focusRequest, cast]);

  useEffect(() => {
    if (!pendingFocusField || editing === null) return;
    const root = sectionRef.current;
    const targetInput =
      root?.querySelector<HTMLElement>(`.inline-form [name="${pendingFocusField}"]`) ??
      root?.querySelector<HTMLElement>('.inline-form input');
    if (targetInput) {
      targetInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetInput.focus({ preventScroll: true });
    }
    setPendingFocusField(null);
  }, [pendingFocusField, editing, sectionRef]);

  const handleSubmit = (member: CastMember) => {
    onSave(member);
    setLastSavedId(member.id);
    // New item: ready to add the next one. Edited item: back to that row.
    returnFocusTo(editing === 'new' ? 'add' : member.id);
    setEditing(null);
  };

  const handleCancel = () => {
    returnFocusTo(editing === 'new' || editing === null ? 'add' : editing);
    setEditing(null);
  };

  const handleDelete = (id: string) => {
    onDelete(id);
    returnFocusTo('add');
  };

  // Only one form at a time, so unsaved edits are never silently discarded.
  const addButton = editing === null && (
    <button type="button" className="btn btn--secondary" data-add-button onClick={() => setEditing('new')}>
      Add cast member
    </button>
  );

  return (
    <section ref={sectionRef} className="editor-section" aria-labelledby="cast-heading">
      <SectionHeading
        index="03"
        id="cast-heading"
        title="Cast"
        description="Each person's own call time, separate from general call."
        action={sorted.length > 0 && addButton}
      />

      {sorted.length > 0 && (
        <div className="records records--cast">
          <div className="records__head" aria-hidden="true">
            <span>Call</span>
            <span>Name</span>
            <span>Character</span>
          </div>
          <ul className="records__list">
            {sorted.map((member) =>
              editing === member.id ? (
                <li key={member.id} className="record record--editing">
                  <CastForm initial={member} onSubmit={handleSubmit} onCancel={handleCancel} />
                </li>
              ) : (
                <li
                  key={member.id}
                  data-row-id={member.id}
                  className={`record${lastSavedId === member.id ? ' record--saved' : ''}`}
                >
                  <span className="record__time">{formatTime(member.callTime)}</span>
                  <span className="record__main record__name">{member.name}</span>
                  <span className="record__secondary">{member.character}</span>
                  <RowActions
                    label={`${member.name} (${member.character})`}
                    onEdit={() => setEditing(member.id)}
                    onDelete={() => handleDelete(member.id)}
                  />
                </li>
              ),
            )}
          </ul>
        </div>
      )}

      {editing === 'new' && (
        <div className="record record--editing record--new">
          <CastForm onSubmit={handleSubmit} onCancel={handleCancel} />
        </div>
      )}

      {sorted.length === 0 && editing !== 'new' && (
        <div className="empty-state">
          <p>No cast yet. Add each actor with the time they need to arrive.</p>
          {addButton}
        </div>
      )}
    </section>
  );
}

interface CastFormProps {
  initial?: CastMember;
  onSubmit: (member: CastMember) => void;
  onCancel: () => void;
}

function CastForm({ initial, onSubmit, onCancel }: CastFormProps) {
  const [values, setValues] = useState<CastInput>({
    name: initial?.name ?? '',
    character: initial?.character ?? '',
    callTime: initial?.callTime ?? '',
  });
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted ? validateCast(values) : {};
  const set = (key: keyof CastInput) => (value: string) => setValues((v) => ({ ...v, [key]: value }));

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    const found = validateCast(values);
    if (hasErrors(found)) {
      const firstInvalid = (['callTime', 'name', 'character'] as const).find((k) => found[k]);
      if (firstInvalid) event.currentTarget.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    onSubmit({
      id: initial?.id ?? createId(),
      name: values.name.trim(),
      character: values.character.trim(),
      callTime: values.callTime,
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape') onCancel();
  };

  return (
    <form className="inline-form" onSubmit={handleSubmit} onKeyDown={handleKeyDown} noValidate>
      <div className="inline-form__fields inline-form__fields--cast">
        <Field id="cast-call" label="Call time" error={errors.callTime}>
          <input
            id="cast-call"
            name="callTime"
            className="input input--time"
            type="time"
            value={values.callTime}
            autoFocus
            aria-invalid={Boolean(errors.callTime)}
            aria-describedby="cast-call-msg"
            onChange={(e) => set('callTime')(e.target.value)}
          />
        </Field>
        <Field id="cast-name" label="Name" error={errors.name}>
          <input
            id="cast-name"
            name="name"
            className="input"
            type="text"
            value={values.name}
            maxLength={LIMITS.name}
            placeholder="Alex Rivera"
            autoComplete="off"
            aria-invalid={Boolean(errors.name)}
            aria-describedby="cast-name-msg"
            onChange={(e) => set('name')(e.target.value)}
          />
        </Field>
        <Field id="cast-character" label="Character" error={errors.character}>
          <input
            id="cast-character"
            name="character"
            className="input"
            type="text"
            value={values.character}
            maxLength={LIMITS.character}
            placeholder="John"
            autoComplete="off"
            aria-invalid={Boolean(errors.character)}
            aria-describedby="cast-character-msg"
            onChange={(e) => set('character')(e.target.value)}
          />
        </Field>
      </div>
      <div className="inline-form__actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn--primary">
          {initial ? 'Save' : 'Add cast member'}
        </button>
      </div>
    </form>
  );
}
