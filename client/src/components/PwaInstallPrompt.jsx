import React, { useState, useEffect } from 'react';
import { Download, X } from 'lucide-react';

export default function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!deferredPrompt || dismissed) return null;

  const handleInstall = async () => {
    deferredPrompt.prompt();
    try {
      await deferredPrompt.userChoice;
    } finally {
      setDeferredPrompt(null);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 14px',
        marginBottom: 16,
        borderRadius: 'var(--radius-md)',
        background: 'linear-gradient(135deg, #fff2f5, #fdf4ec)',
        border: '1px solid var(--sakura-200)',
        boxShadow: 'var(--shadow-xs)',
      }}
    >
      <img
        src="/icons/icon-192.png"
        alt="N4 Kotoba"
        width={34}
        height={34}
        style={{ borderRadius: 9, flexShrink: 0 }}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--ink-900)' }}>
          Install N4 Kotoba on your phone
        </div>
        <div className="text-xs muted">Open full-screen right from your home screen</div>
      </div>
      <button type="button" className="btn btn-primary btn-sm" onClick={handleInstall}>
        <Download size={14} />
        Install
      </button>
      <button
        type="button"
        className="icon-btn"
        style={{ width: 28, height: 28 }}
        onClick={() => setDismissed(true)}
        aria-label="Dismiss install banner"
      >
        <X size={15} />
      </button>
    </div>
  );
}
