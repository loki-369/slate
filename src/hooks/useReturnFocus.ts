import { useEffect, useRef, useState } from 'react';

/** 'add' = the section's Add button; any other string = the id of a row. */
type FocusTarget = 'add' | string;

/**
 * After an inline form closes or a row is deleted, the focused element
 * disappears. This puts keyboard focus back somewhere sensible instead of
 * dropping it to the top of the page.
 */
export function useReturnFocus<T extends HTMLElement>() {
  const sectionRef = useRef<T>(null);
  const [target, setTarget] = useState<FocusTarget | null>(null);

  useEffect(() => {
    if (target === null) return;
    const root = sectionRef.current;
    const selector =
      target === 'add' ? '[data-add-button]' : `[data-row-id="${CSS.escape(target)}"] .row-actions button`;
    root?.querySelector<HTMLElement>(selector)?.focus();
    setTarget(null);
  }, [target]);

  return { sectionRef, returnFocusTo: setTarget };
}
