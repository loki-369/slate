import { useEffect, useMemo, useRef, useState } from 'react';
import type { CallSheet } from '../types/callsheet';
import { buildShareUrl } from '../utils/sharing';
import { hasErrors, validateShoot } from '../utils/validation';

/** Above this length some messaging apps may shorten or cut a link. */
const LONG_LINK_CHARS = 4000;

interface ShareDialogProps {
  open: boolean;
  sheet: CallSheet;
  onClose: () => void;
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

export function ShareDialog({ open, sheet, onClose }: ShareDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  // Built from the sheet as it is right now; later edits need a new link.
  const url = useMemo(
    () => (open ? buildShareUrl(sheet, window.location.href) : ''),
    [open, sheet],
  );
  const incomplete = hasErrors(validateShoot(sheet.shoot));
  const canNativeShare = typeof navigator.share === 'function';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (open) setCopyState('idle');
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
        <h2 id="share-title" className="dialog__title">
          Share call sheet
        </h2>
        <p className="dialog__text">
          Anyone with this link can open a read-only copy — no sign-in. The sheet is stored inside
          the link, so share a new link after you make changes.
        </p>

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

        <div className="dialog__actions">
          <a className="text-btn" href={url} target="_blank" rel="noreferrer">
            Open link in new tab
          </a>
          <div className="dialog__buttons">
            {canNativeShare && (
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
