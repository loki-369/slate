import { useEffect, useMemo, useRef, useState } from 'react';
import type { CallSheet } from '../types/callsheet';
import type { ContinuityReport, ContinuityTarget } from '../types/continuity';
import type { CallSheetRevision } from '../types/revision';
import { buildShareRevisionMeta, formatRevisionCode } from '../utils/revisions';
import { buildShareUrl } from '../utils/sharing';
import { hasErrors, validateShoot } from '../utils/validation';

/** Above this length some messaging apps may shorten or cut a link. */
const LONG_LINK_CHARS = 4000;

interface ShareDialogProps {
  open: boolean;
  sheet: CallSheet;
  continuityReport: ContinuityReport;
  latestRevision: CallSheetRevision | null;
  onClose: () => void;
  onReviewIssue?: (target: ContinuityTarget) => void;
}

/** Copies text, falling back to a selected input + execCommand on old/insecure origins. */
async function copyText(text: string, fallbackInput: HTMLInputElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (!fallbackInput) return false;
    fallbackInput.select();
    return document.execCommand('copy');
  }
}

export function ShareDialog({
  open,
  sheet,
  continuityReport,
  latestRevision,
  onClose,
  onReviewIssue,
}: ShareDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [acknowledgedCritical, setAcknowledgedCritical] = useState(false);

  const shareMeta = useMemo(
    () => (latestRevision ? buildShareRevisionMeta(latestRevision) : undefined),
    [latestRevision],
  );

  // Built from the sheet as it is right now; later edits need a new link.
  const url = useMemo(
    () => (open ? buildShareUrl(sheet, window.location.href, shareMeta) : ''),
    [open, sheet, shareMeta],
  );
  const incomplete = hasErrors(validateShoot(sheet.shoot));
  const canNativeShare = typeof navigator.share === 'function';
  const criticalIssues = continuityReport.issues.filter((i) => i.severity === 'critical');
  const needsAcknowledgement = continuityReport.criticalCount > 0 && !acknowledgedCritical;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (open) {
      setCopyState('idle');
      setAcknowledgedCritical(false);
    }
  }, [open]);

  useEffect(() => {
    if (copyState !== 'copied') return;
    const timer = window.setTimeout(() => setCopyState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  const handleCopy = async () => {
    setCopyState((await copyText(url, inputRef.current)) ? 'copied' : 'failed');
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({ title: 'Call sheet', text: 'Call sheet for the shoot', url });
    } catch {
      // The user closed the share sheet; nothing to do.
    }
  };

  const handleReviewFirstCritical = () => {
    const first = criticalIssues[0];
    onClose();
    if (first && onReviewIssue) onReviewIssue(first.target);
  };

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="share-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose(); // click on the backdrop
      }}
    >
      <div className="dialog__body">
        <div className="dialog__header-row">
          <h2 id="share-title" className="dialog__title">
            Share call sheet
          </h2>
          {latestRevision && (
            <span className="revision-pill">
              {formatRevisionCode(latestRevision.revisionNumber)}
            </span>
          )}
        </div>
        <p className="dialog__text">
          Anyone with this link can open a read-only snapshot — no sign-in. The sheet and its
          latest change summary are stored inside the link, so share a new link after later edits.
        </p>

        <div className={`share-guard-summary share-guard-summary--${continuityReport.status}`} role="status">
          <strong>
            Continuity Guard:{' '}
            {continuityReport.status === 'ready'
              ? 'Ready'
              : continuityReport.status === 'needs_review'
                ? 'Needs review'
                : 'Attention required'}
          </strong>
          <span>
            {continuityReport.criticalCount} critical · {continuityReport.warningCount}{' '}
            {continuityReport.warningCount === 1 ? 'warning' : 'warnings'} ·{' '}
            {continuityReport.infoCount} info
          </span>
        </div>

        {needsAcknowledgement ? (
          <div className="share-critical-gate" role="alert">
            <p className="share-critical-gate__title">
              Critical issues detected before sharing:
            </p>
            <ul className="share-critical-gate__list">
              {criticalIssues.slice(0, 3).map((issue) => (
                <li key={issue.id}>{issue.title}</li>
              ))}
              {criticalIssues.length > 3 && (
                <li>+{criticalIssues.length - 3} more critical issues</li>
              )}
            </ul>
            <div className="share-critical-gate__actions">
              {onReviewIssue && criticalIssues[0] && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={handleReviewFirstCritical}
                >
                  Review issues
                </button>
              )}
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => setAcknowledgedCritical(true)}
              >
                Acknowledge and prepare link
              </button>
            </div>
          </div>
        ) : (
          <>
            {incomplete && (
              <p className="notice" role="status">
                Shoot date, location or general call is still empty.
              </p>
            )}

            {url.length > LONG_LINK_CHARS && (
              <p className="notice" role="status">
                This link is long ({url.length.toLocaleString('en-GB')} characters) because the whole call
                sheet is stored inside it. Browsers open it fine, but some messaging apps cut long links.
                If it doesn’t open for someone, send it by email instead.
              </p>
            )}

            <label className="field__label" htmlFor="share-url">
              Link
            </label>
            <div className="copy-row">
              <input
                ref={inputRef}
                id="share-url"
                className="input input--mono"
                type="text"
                value={url}
                readOnly
                onFocus={(e) => e.currentTarget.select()}
              />
              <button type="button" className="btn btn--primary" onClick={handleCopy}>
                {copyState === 'copied' ? 'Copied' : 'Copy link'}
              </button>
            </div>
            <p className="field__hint" role="status" aria-live="polite">
              {copyState === 'copied' && 'Link copied to clipboard.'}
              {copyState === 'failed' && 'Could not copy automatically. Select the link and copy it.'}
            </p>
          </>
        )}

        <div className="dialog__actions">
          {!needsAcknowledgement && (
            <a className="text-btn" href={url} target="_blank" rel="noreferrer">
              Open link in new tab
            </a>
          )}
          <div className="dialog__buttons">
            {!needsAcknowledgement && canNativeShare && (
              <button type="button" className="btn btn--secondary" onClick={handleNativeShare}>
                Share via…
              </button>
            )}
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
