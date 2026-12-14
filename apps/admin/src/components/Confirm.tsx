import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { AdminApiError } from '../api/client';
import { t } from '../i18n';
import { ErrorAlert } from './common';

interface ConfirmProps {
  /** The prefix of the element IDs. */
  id: string;
  /** The question, for example "Rotate the signing keys?". */
  title: ReactNode;
  /** The effect of the action. */
  children: ReactNode;
  confirmLabel: string;
  busyLabel: string;
  busy: boolean;
  error: AdminApiError | null;
  errorHeading: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * An inline confirmation of an action that you cannot undo. When it opens, the focus moves
 * to the question. Tab goes to the confirm button, and then to "Cancel". Escape cancels.
 * The buttons use aria-disabled while the request runs, thus they keep the focus.
 */
export function Confirm(props: ConfirmProps) {
  const { id, title, children, confirmLabel, busyLabel, busy, error, errorHeading, onConfirm, onCancel } = props;
  const titleRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape' && !busy) {
      event.preventDefault();
      onCancel();
    }
  }

  return (
    <div className="confirm" role="group" aria-labelledby={`${id}-title`} onKeyDown={onKeyDown}>
      <p id={`${id}-title`} className="confirm-title" tabIndex={-1} ref={titleRef}>
        {title}
      </p>
      <div id={`${id}-effect`} className="confirm-effect">
        {children}
      </div>
      {error && <ErrorAlert error={error} heading={errorHeading} />}
      <div className="form-actions">
        <button
          type="button"
          className="button button-primary"
          aria-describedby={`${id}-effect`}
          aria-disabled={busy || undefined}
          onClick={() => {
            if (!busy) onConfirm();
          }}
        >
          {busy ? busyLabel : confirmLabel}
        </button>
        <button
          type="button"
          className="button button-secondary"
          aria-disabled={busy || undefined}
          onClick={() => {
            if (!busy) onCancel();
          }}
        >
          {t('common.cancel')}
        </button>
      </div>
    </div>
  );
}
