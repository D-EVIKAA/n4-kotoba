import React from 'react';

export default function ActivityChart({ data = [], metric = 'questions', emptyMessage = 'No practice activity yet.' }) {
  const maxVal = Math.max(1, ...data.map((d) => Number(d[metric]) || 0));
  const hasAny = data.some((d) => (Number(d[metric]) || 0) > 0);

  if (!hasAny) {
    return (
      <div
        className="flex items-center justify-center muted text-sm"
        style={{
          height: 168,
          background: 'var(--cream-bg)',
          borderRadius: 'var(--radius-md)',
          border: '1px dashed var(--border-strong)',
        }}
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="bar-chart" role="img" aria-label="Daily practice activity chart">
      {data.map((d, idx) => {
        const val = Number(d[metric]) || 0;
        const heightPct = val > 0 ? Math.max(10, Math.round((val / maxVal) * 100)) : 4;
        const showLabel = idx % 2 === 0 || idx === data.length - 1;
        return (
          <div className="bar-col" key={d.date || idx} title={`${d.label}: ${val} ${metric === 'averageScore' ? '% avg' : 'questions'}`}>
            <div className="bar-track">
              <div
                className="bar-fill"
                style={{
                  height: `${heightPct}%`,
                  opacity: val > 0 ? 1 : 0.25,
                }}
              />
            </div>
            <span className="bar-label">{showLabel ? d.label?.split(' ')[1] || d.label : ''}</span>
          </div>
        );
      })}
    </div>
  );
}
