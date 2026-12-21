import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="flex items-center gap-3">
            <div
              className="stat-icon"
              style={{
                background: variant === 'danger' ? 'var(--plum-bg)' : 'var(--sakura-100)',
                color: variant === 'danger' ? 'var(--plum-ink)' : 'var(--rose-600)',
              }}
            >
              <AlertTriangle size={18} />
            </div>
            <h3>{title}</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>
        <p className="muted text-sm" style={{ lineHeight: 1.65 }}>
          {message}
        </p>
        <div className="flex justify-between gap-3 mt-6" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-outline" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${variant === 'danger' ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
