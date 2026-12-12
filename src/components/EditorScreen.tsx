import { useEffect, useState } from 'react';
import { useCallSheet } from '../hooks/useCallSheet';
import { formatDate } from '../utils/time';
import { AppHeader } from './AppHeader';
import { CallSheetDocument } from './CallSheetDocument';
import { CastManager } from './CastManager';
import { SceneManager } from './SceneManager';
import { ShareDialog } from './ShareDialog';
import { ShootDetailsForm } from './ShootDetailsForm';

type Mode = 'edit' | 'preview';

export function EditorScreen() {
  const { sheet, status, loadStatus, updateShoot, saveScene, deleteScene, saveCast, deleteCast } =
    useCallSheet();
  const [recoveryDismissed, setRecoveryDismissed] = useState(false);
  const showRecovery = (loadStatus === 'recovered' || loadStatus === 'unreadable') && !recoveryDismissed;
  const [mode, setMode] = useState<Mode>('edit');
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [mode]);

  const title = sheet.shoot.production.trim() || 'Untitled shoot';
  const dateLabel = formatDate(sheet.shoot.date, 'short');

  useEffect(() => {
    document.title = `${title} — Slate`;
  }, [title]);

  return (
    <>
      <AppHeader status={status}>
        {mode === 'edit' ? (
          <button type="button" className="btn btn--ghost" onClick={() => setMode('preview')}>
            Preview
          </button>
        ) : (
          <button type="button" className="btn btn--ghost" onClick={() => setMode('edit')}>
            <span aria-hidden="true">←</span> Edit
          </button>
        )}
        <button
          type="button"
          className={`btn btn--ghost${mode === 'edit' ? ' hide-on-mobile' : ''}`}
          onClick={() => window.print()}
        >
          Print
        </button>
        <button type="button" className="btn btn--primary" onClick={() => setShareOpen(true)}>
          Share
        </button>
      </AppHeader>

      {mode === 'edit' ? (
        <main className="editor-layout">
          <div className="editor-column">
            <div className="editor-intro">
              <p className="editor-intro__eyebrow">Every shoot starts here.</p>
              <h1 className="editor-intro__title">{title}</h1>
              <p className="editor-intro__meta">
                {dateLabel || 'No date yet'} · {sheet.scenes.length}{' '}
                {sheet.scenes.length === 1 ? 'scene' : 'scenes'} · {sheet.cast.length} cast
              </p>
            </div>
            {showRecovery && (
              <div className="recovery-notice" role="alert">
                <p>
                  {loadStatus === 'unreadable'
                    ? 'The call sheet saved in this browser could not be read, so you are starting with a blank sheet.'
                    : 'Part of the call sheet saved in this browser was damaged. Everything readable has been restored — check your scenes and cast.'}{' '}
                  A copy of the original data has been kept in this browser.
                </p>
                <button type="button" className="text-btn" onClick={() => setRecoveryDismissed(true)}>
                  Dismiss
                </button>
              </div>
            )}
            <ShootDetailsForm shoot={sheet.shoot} onChange={updateShoot} />
            <SceneManager scenes={sheet.scenes} onSave={saveScene} onDelete={deleteScene} />
            <CastManager cast={sheet.cast} onSave={saveCast} onDelete={deleteCast} />
            <div className="editor-footer">
              <button type="button" className="btn btn--secondary" onClick={() => setMode('preview')}>
                Preview call sheet
              </button>
              <button type="button" className="btn btn--primary" onClick={() => setShareOpen(true)}>
                Share call sheet
              </button>
            </div>
          </div>

          <aside className="preview-pane" aria-label="Live preview">
            <div className="preview-pane__label">
              <span>Live preview</span>
              <button type="button" className="text-btn" onClick={() => setMode('preview')}>
                Open full view
              </button>
            </div>
            {/* A visual mirror of the form: hidden from screen readers and Tab order to avoid duplicates. */}
            <div inert>
              <CallSheetDocument sheet={sheet} />
            </div>
          </aside>
        </main>
      ) : (
        <main className="document-layout">
          <CallSheetDocument sheet={sheet} />
        </main>
      )}

      <ShareDialog open={shareOpen} sheet={sheet} onClose={() => setShareOpen(false)} />
    </>
  );
}
