import { useEffect, useRef, useState } from 'react';
import { useCallSheet } from '../hooks/useCallSheet';
import type { ContinuityStatus, ContinuityTarget, FocusRequest } from '../types/continuity';
import { formatRevisionCode } from '../utils/revisions';
import { formatDate } from '../utils/time';
import { AppHeader } from './AppHeader';
import { CallSheetDocument } from './CallSheetDocument';
import { CastManager } from './CastManager';
import { ChangeIntelligenceSection } from './ChangeIntelligenceSection';
import { ContinuityGuardSection } from './ContinuityGuardSection';
import { SceneManager } from './SceneManager';
import { ShareDialog } from './ShareDialog';
import { ShootDetailsForm } from './ShootDetailsForm';

type Mode = 'edit' | 'preview';

const STATUS_LABEL: Record<ContinuityStatus, string> = {
  ready: 'Ready',
  needs_review: 'Needs review',
  attention_required: 'Attention required',
};

export function EditorScreen() {
  const {
    sheet,
    status,
    loadStatus,
    revisionLoadStatus,
    revisions,
    latestRevision,
    pendingSummary,
    continuityReport,
    updateShoot,
    commitShootEdits,
    commitRevision,
    saveScene,
    deleteScene,
    saveCast,
    deleteCast,
  } = useCallSheet();
  const [recoveryDismissed, setRecoveryDismissed] = useState(false);
  const showRecovery = (loadStatus === 'recovered' || loadStatus === 'unreadable') && !recoveryDismissed;
  const [mode, setMode] = useState<Mode>('edit');
  const [shareOpen, setShareOpen] = useState(false);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const focusCounter = useRef(0);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [mode]);

  const title = sheet.shoot.production.trim() || 'Untitled shoot';
  const dateLabel = formatDate(sheet.shoot.date, 'short');

  useEffect(() => {
    document.title = `${title} — Slate`;
  }, [title]);

  const handleOpenShare = () => {
    commitRevision();
    setShareOpen(true);
  };

  const handleNavigateIssue = (target: ContinuityTarget) => {
    setMode('edit');
    focusCounter.current += 1;
    setFocusRequest({ id: focusCounter.current, target });
  };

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
        <button type="button" className="btn btn--primary" onClick={handleOpenShare}>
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
                {latestRevision ? ` · ${formatRevisionCode(latestRevision.revisionNumber)}` : ''} ·{' '}
                {STATUS_LABEL[continuityReport.status]}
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
            <ShootDetailsForm
              shoot={sheet.shoot}
              onChange={updateShoot}
              onCommit={commitShootEdits}
              focusRequest={focusRequest}
            />
            <SceneManager
              scenes={sheet.scenes}
              onSave={saveScene}
              onDelete={deleteScene}
              focusRequest={focusRequest}
            />
            <CastManager
              cast={sheet.cast}
              onSave={saveCast}
              onDelete={deleteCast}
              focusRequest={focusRequest}
            />
            <ContinuityGuardSection
              report={continuityReport}
              onNavigate={handleNavigateIssue}
            />
            <ChangeIntelligenceSection
              revisions={revisions}
              latestRevision={latestRevision}
              pendingSummary={pendingSummary}
              revisionLoadStatus={revisionLoadStatus}
              onCommitPending={() => commitRevision()}
            />
            <div className="editor-footer">
              <button type="button" className="btn btn--secondary" onClick={() => setMode('preview')}>
                Preview call sheet
              </button>
              <button type="button" className="btn btn--primary" onClick={handleOpenShare}>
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

      <ShareDialog
        open={shareOpen}
        sheet={sheet}
        continuityReport={continuityReport}
        latestRevision={latestRevision}
        onClose={() => setShareOpen(false)}
        onReviewIssue={handleNavigateIssue}
      />
    </>
  );
}
