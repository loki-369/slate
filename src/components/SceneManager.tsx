import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { Scene, SceneInput } from '../types/callsheet';
import type { FocusRequest } from '../types/continuity';
import { useReturnFocus } from '../hooks/useReturnFocus';
import { createId } from '../utils/id';
import { sortScenes } from '../utils/schedule';
import { formatTime } from '../utils/time';
import { hasErrors, LIMITS, validateScene } from '../utils/validation';
import { Field } from './Field';
import { RowActions } from './RowActions';
import { SectionHeading } from './SectionHeading';

interface SceneManagerProps {
  scenes: Scene[];
  onSave: (scene: Scene) => void;
  onDelete: (id: string) => void;
  focusRequest?: FocusRequest | null;
}

/** null = no form open, 'new' = adding, otherwise the id being edited. */
type Editing = null | 'new' | string;

export function SceneManager({ scenes, onSave, onDelete, focusRequest }: SceneManagerProps) {
  const [editing, setEditing] = useState<Editing>(null);
  const [lastSavedId, setLastSavedId] = useState<string | null>(null);
  const [pendingFocusField, setPendingFocusField] = useState<string | null>(null);
  const sorted = useMemo(() => sortScenes(scenes), [scenes]);

  const { sectionRef, returnFocusTo } = useReturnFocus<HTMLElement>();
  const handledFocusId = useRef<number | null>(null);

  useEffect(() => {
    if (!focusRequest || focusRequest.target.section !== 'scene') return;
    if (handledFocusId.current === focusRequest.id) return;
    handledFocusId.current = focusRequest.id;

    const { sceneId, field } = focusRequest.target;
    if (sceneId && scenes.some((s) => s.id === sceneId)) {
      setEditing(sceneId);
      setPendingFocusField(field ?? 'time');
    } else {
      setEditing('new');
      setPendingFocusField(field ?? 'time');
    }
  }, [focusRequest, scenes]);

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

  const handleSubmit = (scene: Scene) => {
    onSave(scene);
    setLastSavedId(scene.id);
    // New item: ready to add the next one. Edited item: back to that row.
    returnFocusTo(editing === 'new' ? 'add' : scene.id);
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
      Add scene
    </button>
  );

  return (
    <section ref={sectionRef} className="editor-section" aria-labelledby="scenes-heading">
      <SectionHeading
        index="02"
        id="scenes-heading"
        title="Scenes"
        description="Sorted automatically by scheduled time."
        action={sorted.length > 0 && addButton}
      />

      {sorted.length > 0 && (
        <div className="records records--scenes">
          <div className="records__head" aria-hidden="true">
            <span>Time</span>
            <span>Sc.</span>
            <span>Description</span>
          </div>
          <ul className="records__list">
            {sorted.map((scene) =>
              editing === scene.id ? (
                <li key={scene.id} className="record record--editing">
                  <SceneForm initial={scene} onSubmit={handleSubmit} onCancel={handleCancel} />
                </li>
              ) : (
                <li
                  key={scene.id}
                  data-row-id={scene.id}
                  className={`record${lastSavedId === scene.id ? ' record--saved' : ''}`}
                >
                  <span className="record__time">{formatTime(scene.time)}</span>
                  <span className="record__code">{scene.sceneNumber}</span>
                  <span className="record__main">{scene.description}</span>
                  <RowActions
                    label={`scene ${scene.sceneNumber} at ${formatTime(scene.time)}`}
                    onEdit={() => setEditing(scene.id)}
                    onDelete={() => handleDelete(scene.id)}
                  />
                </li>
              ),
            )}
          </ul>
        </div>
      )}

      {editing === 'new' && (
        <div className="record record--editing record--new">
          <SceneForm onSubmit={handleSubmit} onCancel={handleCancel} />
        </div>
      )}

      {sorted.length === 0 && editing !== 'new' && (
        <div className="empty-state">
          <p>No scenes yet. Add each scene you plan to shoot with its scheduled time.</p>
          {addButton}
        </div>
      )}
    </section>
  );
}

interface SceneFormProps {
  initial?: Scene;
  onSubmit: (scene: Scene) => void;
  onCancel: () => void;
}

function SceneForm({ initial, onSubmit, onCancel }: SceneFormProps) {
  const [values, setValues] = useState<SceneInput>({
    sceneNumber: initial?.sceneNumber ?? '',
    description: initial?.description ?? '',
    time: initial?.time ?? '',
  });
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted ? validateScene(values) : {};
  const set = (key: keyof SceneInput) => (value: string) => setValues((v) => ({ ...v, [key]: value }));

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    const found = validateScene(values);
    if (hasErrors(found)) {
      const firstInvalid = (['time', 'sceneNumber', 'description'] as const).find((k) => found[k]);
      if (firstInvalid) event.currentTarget.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    onSubmit({
      id: initial?.id ?? createId(),
      sceneNumber: values.sceneNumber.trim(),
      description: values.description.trim(),
      time: values.time,
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape') onCancel();
  };

  return (
    <form className="inline-form" onSubmit={handleSubmit} onKeyDown={handleKeyDown} noValidate>
      <div className="inline-form__fields inline-form__fields--scene">
        <Field id="scene-time" label="Time" error={errors.time}>
          <input
            id="scene-time"
            name="time"
            className="input input--time"
            type="time"
            value={values.time}
            autoFocus
            aria-invalid={Boolean(errors.time)}
            aria-describedby="scene-time-msg"
            onChange={(e) => set('time')(e.target.value)}
          />
        </Field>
        <Field id="scene-number" label="Scene no." error={errors.sceneNumber}>
          <input
            id="scene-number"
            name="sceneNumber"
            className="input"
            type="text"
            value={values.sceneNumber}
            maxLength={LIMITS.sceneNumber}
            placeholder="12B"
            autoComplete="off"
            autoCapitalize="characters"
            aria-invalid={Boolean(errors.sceneNumber)}
            aria-describedby="scene-number-msg"
            onChange={(e) => set('sceneNumber')(e.target.value)}
          />
        </Field>
        <Field
          id="scene-description"
          label="Description"
          error={errors.description}
          className="inline-form__wide"
        >
          <input
            id="scene-description"
            name="description"
            className="input"
            type="text"
            value={values.description}
            maxLength={LIMITS.description}
            placeholder="Morning at the station"
            autoComplete="off"
            aria-invalid={Boolean(errors.description)}
            aria-describedby="scene-description-msg"
            onChange={(e) => set('description')(e.target.value)}
          />
        </Field>
      </div>
      <div className="inline-form__actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn--primary">
          {initial ? 'Save scene' : 'Add scene'}
        </button>
      </div>
    </form>
  );
}
