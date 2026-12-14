import { useState } from 'react';

interface CopyButtonProps {
  /** The text to copy. The component does not keep it after it unmounts. */
  text: string;
  label: string;
  copiedText: string;
  notCopiedText: string;
}

/** A button that copies a text to the clipboard, and a status text with the result. */
export function CopyButton({ text, label, copiedText, notCopiedText }: CopyButtonProps) {
  const [status, setStatus] = useState('');
  function copy(): void {
    setStatus('');
    // The Clipboard API is only on secure origins. Without it, the person copies the text.
    if (typeof navigator.clipboard?.writeText !== 'function') {
      setStatus(notCopiedText);
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => setStatus(copiedText),
      () => setStatus(notCopiedText),
    );
  }
  return (
    <div className="form-actions">
      <button type="button" className="button button-secondary" onClick={copy}>
        {label}
      </button>
      <p role="status" className="status">
        {status}
      </p>
    </div>
  );
}
