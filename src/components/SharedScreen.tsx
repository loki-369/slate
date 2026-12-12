import { useEffect, useMemo } from 'react';
import { decodeCallSheet } from '../utils/sharing';
import { formatDate } from '../utils/time';
import { Wordmark } from './AppHeader';
import { CallSheetDocument } from './CallSheetDocument';

/**
 * Read-only view for anyone opening a share link. Renders only what is in
 * the URL — it never reads or writes this browser's LocalStorage.
 */
export function SharedScreen({ token }: { token: string }) {
  const sheet = useMemo(() => decodeCallSheet(token), [token]);

  useEffect(() => {
    if (!sheet) return;
    const name = sheet.shoot.production.trim() || 'Call sheet';
    const date = formatDate(sheet.shoot.date, 'short');
    document.title = date ? `${name} · ${date}` : name;
  }, [sheet]);

  if (!sheet) {
    return (
      <main className="shared-error">
        <Wordmark />
        <h1>This call sheet link can’t be opened</h1>
        <p>
          The link may have been cut off when it was copied or forwarded. Ask the person who sent
          it for a fresh link.
        </p>
        <a className="btn btn--secondary" href={window.location.pathname}>
          Create a call sheet
        </a>
      </main>
    );
  }

  return (
    <>
      <header className="app-header">
        <div className="app-header__inner">
          <div className="app-header__brand">
            <Wordmark />
            <span className="readonly-tag">Read-only</span>
          </div>
          <nav className="app-header__actions" aria-label="Call sheet actions">
            <button type="button" className="btn btn--ghost" onClick={() => window.print()}>
              Print
            </button>
          </nav>
        </div>
      </header>
      <main className="document-layout">
        <CallSheetDocument sheet={sheet} />
      </main>
    </>
  );
}
