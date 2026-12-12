import { useEffect, useRef, useState } from 'react';

interface RowActionsProps {
  /** Used in accessible labels, e.g. "scene 12B at 08:00 AM". Should be unique per row. */
  label: string;
  onEdit: () => void;
  onDelete: () => void;
}

/** Edit / Delete for a list row, with an inline "are you sure" step for delete. */
export function RowActions({ label, onEdit, onDelete }: RowActionsProps) {
  const [confirming, setConfirming] = useState(false);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);

  // After "Keep", return keyboard focus to the Delete button that opened the prompt.
  useEffect(() => {
    if (!confirming && cancelled.current) {
      cancelled.current = false;
      deleteRef.current?.focus();
    }
  }, [confirming]);

  const keep = () => {
    cancelled.current = true;
    setConfirming(false);
  };

  if (confirming) {
    return (
      <div
        className="row-confirm"
        role="group"
        aria-label={`Confirm deleting ${label}`}
        onKeyDown={(event) => event.key === 'Escape' && keep()}
      >
        <span className="row-confirm__text">Delete {label}?</span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={keep} autoFocus>
          Keep
        </button>
        <button type="button" className="btn btn--danger btn--sm" onClick={onDelete}>
          Delete
        </button>
      </div>
    );
  }

  return (
    <div className="row-actions">
      <button type="button" className="text-btn" onClick={onEdit} aria-label={`Edit ${label}`}>
        Edit
      </button>
      <button
        ref={deleteRef}
        type="button"
        className="text-btn text-btn--danger"
        onClick={() => setConfirming(true)}
        aria-label={`Delete ${label}`}
      >
        Delete
      </button>
    </div>
  );
}
