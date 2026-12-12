import { useEffect, useMemo } from 'react';
import { formatRevisionCode, formatRevisionTimestamp } from '../utils/revisions';
import { decodeShareSnapshot } from '../utils/sharing';
import { formatDate } from '../utils/time';
import { Wordmark } from './AppHeader';
import { CallSheetDocument } from './CallSheetDocument';

/**
 * Read-only view for anyone opening a share link. Renders only what is in
 * the URL — it never reads or writes this browser's LocalStorage.
 */
export function SharedScreen({ token }: { token: string }) {
  const snapshot = useMemo(() => decodeShareSnapshot(token), [token]);

  useEffect(() => {
    if (!snapshot) return;
    const name = snapshot.sheet.shoot.production.trim() || 'Call sheet';
    const date = formatDate(snapshot.sheet.shoot.date, 'short');
    document.title = date ? `${name} · ${date}` : name;
  }, [snapshot]);

  if (!snapshot) {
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

  const { sheet, revision } = snapshot;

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
        <aside className="shared-snapshot-banner" aria-label="Revision status">
          {revision ? (
            <>
              <div className="shared-snapshot-banner__top">
                <span className="revision-pill">
                  {formatRevisionCode(revision.revisionNumber)}
                </span>
                <span className="shared-snapshot-banner__time">
                  Updated {formatRevisionTimestamp(revision.updatedAt)}
                </span>
              </div>
              <p className="shared-snapshot-banner__note">
                Shared snapshot — read-only copy from{' '}
                {formatRevisionCode(revision.revisionNumber)}. This link does not sync live; ask
                the producer for a newer link to verify if further updates were made.
              </p>
              {revision.totalChanges > 0 ? (
                <div className="shared-changes">
                  <div className="shared-changes__header">
                    <strong>What’s changed?</strong>
                    <span className="shared-changes__counts">
                      {revision.totalChanges} {revision.totalChanges === 1 ? 'change' : 'changes'} ·{' '}
                      {revision.scenesAffected}{' '}
                      {revision.scenesAffected === 1 ? 'scene' : 'scenes'} ·{' '}
                      {revision.castAffected} cast
                    </span>
                  </div>
                  {revision.highlights.length > 0 && (
                    <ul className="shared-changes__list">
                      {revision.highlights.map((line, idx) => (
                        <li key={`highlight-${idx}`}>{line}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <p className="shared-changes__baseline">
                  Initial baseline snapshot (no prior revision changes).
                </p>
              )}
            </>
          ) : (
            <p className="shared-snapshot-banner__note">
              Shared snapshot — read-only copy without revision metadata. Ask the producer if you
              need to confirm whether a newer version has been issued.
            </p>
          )}
        </aside>

        <CallSheetDocument sheet={sheet} />
      </main>
    </>
  );
}
