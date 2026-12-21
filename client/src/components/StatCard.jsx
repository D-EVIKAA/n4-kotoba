import React from 'react';

export default function StatCard({ icon: Icon, value, label, tone = 'rose', hint }) {
  return (
    <div className="stat-card">
      <div className="flex items-center justify-between">
        <div className={`stat-icon ${tone}`}>
          <Icon size={18} strokeWidth={2} />
        </div>
        {hint && <span className="text-xs subtle">{hint}</span>}
      </div>
      <div>
        <div className="stat-value">{value}</div>
        <div className="stat-label">{label}</div>
      </div>
    </div>
  );
}
