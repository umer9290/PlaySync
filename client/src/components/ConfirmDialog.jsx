import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';

// a styled replacement for the browser confirm box
function ConfirmDialog({ open, title, children, confirmText = 'Confirm', danger = false, busy = false, onConfirm, onCancel }) {
  useEffect(() => {
    if (!open) return undefined;
    function onKey(e) {
      if (e.key === 'Escape') onCancel();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  // rendered straight into <body> so no animated/transformed parent can push it down the page
  return createPortal(
    <div
      className="fixed inset-0 z-[1500] grid place-items-center p-4 bg-black/70 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="card pop-in w-full max-w-md p-6">
        <span
          className={
            'w-12 h-12 rounded-2xl grid place-items-center border ' +
            (danger ? 'bg-brand/15 border-brand/40 text-brand-hot' : 'bg-white/5 border-line text-soft')
          }
        >
          <Icon name={danger ? 'alert' : 'ticket'} className="w-6 h-6" />
        </span>
        <h3 className="text-2xl font-bold uppercase mt-4">{title}</h3>
        <div className="text-soft mt-2 text-sm leading-relaxed">{children}</div>
        <div className="flex gap-3 mt-6 justify-end">
          <button type="button" onClick={onCancel} className="btn btn-ghost" disabled={busy}>
            Go back
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={'btn ' + (danger ? 'btn-danger' : 'btn-primary')}
          >
            {busy ? 'Please wait...' : confirmText}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default ConfirmDialog;
