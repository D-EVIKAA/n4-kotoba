import React, { useState, useEffect, useCallback } from 'react';
import { BarChart3, Award, BookOpen, CheckCircle2, Search } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../components/Toast';
import StatCard from '../components/StatCard';
import ActivityChart from '../components/ActivityChart';
import EmptyState from '../components/EmptyState';
import { formatDateTime, formatShortDate, getPracticeTypeLabel, getStatusMeta } from '../utils/formatters';

export default function Progress() {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadProgress = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getProgress();
      setData(res.data);
    } catch (err) {
      toast.error(err.message || 'Could not load progress analytics.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3" style={{ minHeight: '45vh' }}>
        <div className="spinner" />
        <p className="muted text-sm">Loading MongoDB progress records...</p>
      </div>
    );
  }

  const summary = data?.summary || {};
  const lessonBreakdown = data?.lessonBreakdown || [];
  const wordPerformance = (data?.wordPerformance || []).filter((w) => {
    if (statusFilter !== 'all' && w.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      w.word?.toLowerCase().includes(q) ||
      w.reading?.toLowerCase().includes(q) ||
      w.english?.toLowerCase().includes(q)
    );
  });
  const quizHistory = data?.quizHistory || [];

  return (
    <div className="page-enter flex-col gap-6">
      <div className="page-header">
        <div>
          <p className="page-kicker">Persistent Analytics</p>
          <h1 className="page-title">Progress</h1>
          <p className="page-subtitle">
            Every attempt, quiz score, lesson completion, and word mastery record is stored permanently in MongoDB and survives app restarts.
          </p>
        </div>
      </div>

      <section className="stats-grid">
        <StatCard icon={BookOpen} value={summary.totalWords || 0} label="Total Words" tone="rose" />
        <StatCard icon={CheckCircle2} value={summary.mastered || 0} label="Mastered (5+ strong)" tone="matcha" />
        <StatCard icon={BarChart3} value={`${summary.averageQuizScore || 0}%`} label="Average Quiz Score" tone="sky" />
        <StatCard icon={Award} value={summary.totalQuizSessions || 0} label="Completed Sessions" tone="amber" hint={`${summary.dailySessions || 0} daily`} />
      </section>

      <section className="two-col-grid">
        <div className="card">
          <h3 style={{ fontSize: '1.1rem' }} className="mb-1">14-Day Study Volume</h3>
          <p className="text-xs muted mb-3">Total practice questions answered each day</p>
          <ActivityChart
            data={data?.activitySeries || []}
            metric="questions"
            emptyMessage="Start practising to populate your daily study chart."
          />
        </div>

        <div className="card">
          <h3 style={{ fontSize: '1.1rem' }} className="mb-3">Lesson Breakdown</h3>
          {lessonBreakdown.length === 0 ? (
            <p className="muted text-sm">No lessons created yet.</p>
          ) : (
            <div className="flex-col gap-3">
              {lessonBreakdown.map((l) => (
                <div key={l._id}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span style={{ fontWeight: 600 }}>
                      L{l.lessonNumber} – {l.lessonName}
                    </span>
                    <span className="text-xs muted">
                      {l.stats?.wordsLearned || 0}/{l.vocabularyCount} mastered ({l.stats?.progressPercent || 0}%)
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className={`progress-fill ${l.isCompleted ? 'matcha' : ''}`}
                      style={{ width: `${l.stats?.progressPercent || 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Word-Level Performance Table */}
      <section className="card">
        <div className="flex items-center justify-between wrap gap-3 mb-4">
          <div>
            <h3 style={{ fontSize: '1.1rem' }}>Vocabulary Performance</h3>
            <p className="text-xs muted">Individual accuracy, attempts, and mastery status per word</p>
          </div>

          <div className="flex wrap gap-2">
            <div style={{ position: 'relative', minWidth: 220 }}>
              <Search
                size={15}
                color="#a39097"
                style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="text"
                className="input"
                style={{ paddingLeft: 36, paddingTop: 7, paddingBottom: 7, fontSize: '0.86rem' }}
                placeholder="Search word..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="select"
              style={{ width: 'auto', paddingTop: 7, paddingBottom: 7, fontSize: '0.86rem' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="mastered">Mastered</option>
              <option value="learning">Learning</option>
              <option value="needs_revision">Needs Revision</option>
              <option value="new">New</option>
            </select>
          </div>
        </div>

        {wordPerformance.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No matching vocabulary records"
            description="Import your syllabus vocabulary or adjust your filter to view word-level accuracy."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Word</th>
                  <th>English</th>
                  <th>Lesson</th>
                  <th>Status</th>
                  <th>Correct / Incorrect</th>
                  <th>Accuracy</th>
                  <th>Last Practised</th>
                </tr>
              </thead>
              <tbody>
                {wordPerformance.slice(0, 100).map((w) => {
                  const meta = getStatusMeta(w.status);
                  return (
                    <tr key={w._id}>
                      <td>
                        <div className="jp" style={{ fontWeight: 700 }}>{w.word}</div>
                        {w.reading && w.reading !== w.word && (
                          <div className="jp text-xs" style={{ color: 'var(--rose-600)' }}>{w.reading}</div>
                        )}
                      </td>
                      <td>{w.english}</td>
                      <td className="muted text-xs">{w.lesson ? `L${w.lesson.lessonNumber}` : '—'}</td>
                      <td><span className={`badge ${meta.className}`}>{meta.label}</span></td>
                      <td className="text-xs">
                        <span style={{ color: 'var(--matcha-ink)', fontWeight: 600 }}>{w.correctCount}</span>
                        {' / '}
                        <span style={{ color: 'var(--plum-ink)', fontWeight: 600 }}>{w.incorrectCount}</span>
                        <span className="subtle"> ({w.attempts} total)</span>
                      </td>
                      <td>{w.accuracy !== null ? `${w.accuracy}%` : '—'}</td>
                      <td className="text-xs muted">{formatShortDate(w.lastPractised)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Quiz History */}
      <section className="card">
        <h3 style={{ fontSize: '1.1rem' }} className="mb-3">Quiz History</h3>
        {quizHistory.length === 0 ? (
          <p className="muted text-sm">No quiz sessions recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Lesson</th>
                  <th>Score</th>
                  <th>Correct</th>
                  <th>Incorrect</th>
                  <th>Completed At</th>
                </tr>
              </thead>
              <tbody>
                {quizHistory.map((q) => (
                  <tr key={q._id}>
                    <td><span className="badge badge-rose">{getPracticeTypeLabel(q.practiceType)}</span></td>
                    <td>
                      {q.lessonId ? `Lesson ${q.lessonId.lessonNumber} – ${q.lessonId.lessonName}` : 'Mixed / Selected'}
                    </td>
                    <td><strong>{q.score}%</strong></td>
                    <td style={{ color: 'var(--matcha-ink)' }}>{q.correctAnswers}</td>
                    <td style={{ color: 'var(--plum-ink)' }}>{q.incorrectAnswers}</td>
                    <td className="text-xs muted">{formatDateTime(q.completedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
