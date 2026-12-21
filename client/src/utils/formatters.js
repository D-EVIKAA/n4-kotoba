export function formatShortDate(dateValue) {
  if (!dateValue) return 'Never';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(dateValue) {
  if (!dateValue) return '—';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getStatusMeta(status) {
  switch (status) {
    case 'mastered':
      return { label: 'Mastered', className: 'badge-matcha' };
    case 'learning':
      return { label: 'Learning', className: 'badge-sky' };
    case 'needs_revision':
      return { label: 'Needs Revision', className: 'badge-plum' };
    default:
      return { label: 'New', className: 'badge-neutral' };
  }
}

export function getPracticeTypeLabel(type) {
  switch (type) {
    case 'lesson':
      return 'Lesson Practice';
    case 'daily':
      return 'Daily Mixed';
    case 'revision':
      return 'Revision';
    default:
      return 'Practice';
  }
}

export function calcAccuracy(correct = 0, attempts = 0) {
  if (!attempts) return 0;
  return Math.round((correct / attempts) * 100);
}
