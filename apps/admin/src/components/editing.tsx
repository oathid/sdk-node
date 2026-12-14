import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toApiError, type AdminApiError } from '../api/client';
import { t } from '../i18n';
import { ErrorAlert } from './common';
import { FormError } from './FormError';
import { CONFLICT_ALERT_ID, type EditForm } from './useEditForm';

/**
 * The alert of a 412 response: a different person changed the resource after the read. The alert
 * also shows when the update cannot send If-Match: the read gave no ETag, or the response is 428.
 * The values of the form stay until the person selects the reload action. The text tells that
 * the reload replaces them.
 */
export function ConflictAlert<V, T>({ form }: { form: EditForm<V, T> }) {
  if (!form.conflict) return null;
  return (
    <div id={CONFLICT_ALERT_ID} role="alert" tabIndex={-1} className="alert alert-error">
      <p className="alert-title">{form.conflict === 'unknown' ? t('edit.noVersion.title') : t('edit.conflict.title')}</p>
      <p>{t('edit.conflict.notSaved')}</p>
      {form.conflict === 'unknown' && <p>{t('edit.noVersion.text')}</p>}
      <p>{t('edit.conflict.reloadText')}</p>
      {form.reloadError && (
        <p>
          {t('edit.conflict.reloadFailed', { title: form.reloadError.title })}
        </p>
      )}
      <button
        type="button"
        className="button button-secondary"
        onClick={form.reloadCurrent}
        aria-disabled={form.reloading || undefined}
      >
        {form.reloading ? t('edit.reloading') : t('edit.reload')}
      </button>
    </div>
  );
}

/**
 * The end of an edit form: the problem of a failed save, the alert of a 412 response, the
 * save button and the status. The save button stays enabled during the save, thus it keeps
 * the focus. The form ignores a second submit.
 */
export function SaveActions<V, T>({ form, label, children }: { form: EditForm<V, T>; label: string; children?: ReactNode }) {
  return (
    <>
      <FormError error={form.apiError} unmatched={form.unmatched} title={t('edit.notSaved')} />
      <ConflictAlert form={form} />
      <div className="form-actions">
        <button type="submit" className="button button-primary" aria-disabled={form.busy || undefined}>
          {form.busy ? t('edit.saving') : label}
        </button>
        {children}
        <p role="status" className="status">
          {form.status}
        </p>
      </div>
    </>
  );
}

interface DeleteSectionProps {
  /** The id prefix of the section, for example "theme-delete". */
  id: string;
  heading: string;
  /** The text before the confirmation. */
  text: string;
  /** The text of the confirmation, for example "Delete the theme X?". */
  question: string;
  button: string;
  busy: string;
  onDelete: () => Promise<void>;
}

/**
 * Delete a resource after a confirmation on the page. The first button shows the confirmation.
 * The focus moves to the text of the confirmation. "Cancel" moves the focus back to the first button.
 */
export function DeleteSection({ id, heading, text, question, button, busy, onDelete }: DeleteSectionProps) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<AdminApiError | null>(null);
  const questionRef = useRef<HTMLParagraphElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const [focus, setFocus] = useState<'question' | 'start' | 'error' | null>(null);

  useEffect(() => {
    if (focus === 'question') questionRef.current?.focus();
    if (focus === 'start') startRef.current?.focus();
    if (focus === 'error') document.getElementById(`${id}-error`)?.focus();
    if (focus) setFocus(null);
  }, [focus, id]);

  function confirm(): void {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    onDelete().then(
      () => setDeleting(false),
      (err: unknown) => {
        setDeleting(false);
        setError(toApiError(err));
        setFocus('error');
      },
    );
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="danger-zone">
      <h2 id={`${id}-heading`}>{heading}</h2>
      <p>{text}</p>
      {confirming ? (
        <div role="group" aria-labelledby={`${id}-question`} className="confirm">
          <p id={`${id}-question`} ref={questionRef} tabIndex={-1} className="confirm-question">
            {question}
          </p>
          <div className="form-actions">
            <button type="button" className="button button-danger" onClick={confirm} aria-disabled={deleting || undefined}>
              {deleting ? busy : button}
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setConfirming(false);
                setError(null);
                setFocus('start');
              }}
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <button
          ref={startRef}
          type="button"
          className="button button-secondary"
          onClick={() => {
            setConfirming(true);
            setFocus('question');
          }}
        >
          {button}
        </button>
      )}
      {error && (
        <div id={`${id}-error`} tabIndex={-1}>
          <ErrorAlert error={error} heading={t('edit.deleteFailed')} />
        </div>
      )}
    </section>
  );
}

/** The panel after a delete. Its heading gets the focus. */
export function DeletedPanel({ text, link, href }: { text: string; link: string; href: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <section aria-labelledby="deleted-heading" className="panel panel-success">
      <h2 id="deleted-heading" ref={ref} tabIndex={-1}>
        {text}
      </h2>
      <p>
        <a href={href}>{link}</a>
      </p>
    </section>
  );
}
