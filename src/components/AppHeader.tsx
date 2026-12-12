import type { ReactNode } from 'react';
import type { SaveStatus } from '../hooks/useCallSheet';

const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: 'Autosave on',
  saving: 'Saving…',
  saved: 'Saved in this browser',
  error: 'Couldn’t save in this browser',
};

export function Wordmark() {
  return (
    <a className="wordmark" href={window.location.pathname} aria-label="Slate home">
      <img className="wordmark__mark" src={`${import.meta.env.BASE_URL}slate-mark.png`} alt="" width="20" height="22" />
      SLATE
    </a>
  );
}

export function SaveIndicator({ status }: { status: SaveStatus }) {
  return (
    // Only a failure is announced to screen readers; "Saving…/Saved" on every keystroke would be noise.
    <span className={`save-status save-status--${status}`} role={status === 'error' ? 'alert' : undefined}>
      <span className="save-status__dot" aria-hidden="true" />
      {STATUS_TEXT[status]}
    </span>
  );
}

interface AppHeaderProps {
  status?: SaveStatus;
  children: ReactNode;
}

/** Thin top bar. Children are the action buttons for the current screen. */
export function AppHeader({ status, children }: AppHeaderProps) {
  return (
    <header className="app-header">
      <div className="app-header__inner">
        <div className="app-header__brand">
          <Wordmark />
          {status && <SaveIndicator status={status} />}
        </div>
        <nav className="app-header__actions" aria-label="Call sheet actions">
          {children}
        </nav>
      </div>
    </header>
  );
}
