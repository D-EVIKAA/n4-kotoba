import React from 'react';

export default function EmptyState({ icon: Icon, title, description, actions, note }) {
  return (
    <div className="empty-state">
      {Icon && (
        <div className="empty-icon">
          <Icon size={28} strokeWidth={1.7} />
        </div>
      )}
      <h3 style={{ fontSize: '1.22rem', fontFamily: 'var(--font-display)' }}>{title}</h3>
      <p className="muted text-sm" style={{ maxWidth: 480, lineHeight: 1.65 }}>
        {description}
      </p>
      {actions && (
        <div className="flex wrap justify-center gap-3 mt-2">
          {actions}
        </div>
      )}
      {note && (
        <p className="text-xs subtle mt-2" style={{ maxWidth: 440 }}>
          {note}
        </p>
      )}
    </div>
  );
}
