import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Languages,
  Sparkles,
  Flame,
  Clock,
  ArrowRight,
  Upload,
  RotateCcw,
} from 'lucide-react';
import { api } from '../services/api';
import StatCard from '../components/StatCard';
import ProgressRing from '../components/ProgressRing';
import ActivityChart from '../components/ActivityChart';
import EmptyState from '../components/EmptyState';
import { formatDateTime, getPracticeTypeLabel } from '../utils/formatters';

export default function Dashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getDashboard();
      setData(res.data);
    } catch (err) {
      setError(err.message || 'Unable to load dashboard stats from MongoDB.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3" style={{ minHeight: '55vh' }}>
        <div className="spinner" />
        <p className="muted text-sm">Loading your study progress...</p>
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Couldn't reach the backend"
        description={error}
        actions={
          <button type="button" className="btn btn-primary" onClick={loadDashboard}>
            Retry Connection
          </button>
        }
      />
    );
  }

  const recentLesson = data?.recentlyStudiedLesson;
  const hasSyllabus = (data?.totalLessons || 0) > 0 || (data?.totalWords || 0) > 0;

  return (
    <div className="page-enter flex-col gap-6">
      {/* Hero Banner */}
      <section className="hero-banner">
        <div className="hero-watermark" aria-hidden="true">ことば</div>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="flex items-center wrap gap-2 mb-2">
            <p className="page-kicker" style={{ margin: 0 }}>Personal Japanese Tutor</p>
            <span className="badge badge-rose">100% Hiragana + English</span>
          </div>
          <h1 style={{ fontSize: 'clamp(1.8rem, 3vw, 2.35rem)', lineHeight: 1.2 }}>
            こんにちは — Welcome back to <span style={{ color: 'var(--rose-600)' }}>N4 Kotoba</span>
          </h1>
          <p className="muted mt-2" style={{ maxWidth: 540 }}>
            {hasSyllabus
              ? `You have ${data.wordsRemaining} word(s) remaining across ${data.totalLessons} lesson(s). Keep practising steadily — every word is tested across multiple formats for lasting recall.`
              : 'Your personal workspace is connected to MongoDB and ready for your JLPT N4 syllabus. Import your CSV or add lessons manually to begin.'}
          </p>

          <div className="flex wrap gap-3 mt-5">
            {recentLesson ? (
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => navigate(`/lessons/${recentLesson._id}`)}
              >
                Continue Learning
                <ArrowRight size={17} />
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => navigate('/lessons')}
              >
                <Upload size={17} />
                Import My Syllabus
              </button>
            )}

            <button
              type="button"
              className="btn btn-secondary btn-lg"
              onClick={() => navigate('/daily-practice')}
            >
              <Sparkles size={17} />
              Daily Practice
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center gap-2" style={{ position: 'relative', zIndex: 1 }}>
          <ProgressRing
            percent={data.overallProgressPercent}
            size={146}
            stroke={12}
            label="Overall"
            sublabel={`${data.wordsLearned}/${data.totalWords} learned`}
          />
          <div className="flex items-center gap-2 text-xs muted">
            <Flame size={14} color="#bc6277" />
            <span>{data.studyStreak} day streak</span>
          </div>
        </div>
      </section>

      {/* Core MongoDB Stats Grid */}
      <section className="stats-grid">
        <StatCard
          icon={Languages}
          value={data.totalWords}
          label="Total Vocabulary Words"
          tone="rose"
        />
        <StatCard
          icon={BookOpen}
          value={data.totalLessons}
          label="Total Lessons"
          tone="sky"
        />
        <StatCard
          icon={CheckCircle2}
          value={data.completedLessons}
          label="Completed Lessons"
          tone="matcha"
          hint={data.totalLessons > 0 ? `${Math.round((data.completedLessons / data.totalLessons) * 100)}%` : undefined}
        />
        <StatCard
          icon={Sparkles}
          value={data.wordsLearned}
          label="Words Learned (Mastered)"
          tone="matcha"
        />
        <StatCard
          icon={Clock}
          value={data.wordsRemaining}
          label="Words Remaining"
          tone="amber"
        />
        <StatCard
          icon={RotateCcw}
          value={data.wordsNeedsRevision}
          label="Needs Revision"
          tone="rose"
          hint={data.overallAccuracy > 0 ? `${data.overallAccuracy}% acc` : undefined}
        />
      </section>

      {/* Empty State Prompt when no syllabus loaded yet */}
      {!hasSyllabus && (
        <EmptyState
          icon={BookOpen}
          title="No N4 syllabus vocabulary imported yet"
          description="To keep your study list completely faithful to your actual JLPT N4 syllabus, no sample words have been invented. Head to My Lessons to import your CSV file or create your first lesson."
          actions={
            <>
              <button type="button" className="btn btn-primary" onClick={() => navigate('/lessons')}>
                Go to My Lessons
              </button>
              <button type="button" className="btn btn-outline" onClick={() => navigate('/settings')}>
                Check Voice Settings
              </button>
            </>
          }
          note="All dashboard numbers above are read live from MongoDB (n4_kotoba)."
        />
      )}

      {/* Activity Chart & Recently Studied Lesson */}
      <section className="two-col-grid">
        <div className="card">
          <div className="flex items-center justify-between wrap gap-2 mb-3">
            <div>
              <h3 style={{ fontSize: '1.12rem' }}>Daily Practice Activity</h3>
              <p className="text-xs muted">Questions answered over the past 14 days</p>
            </div>
            <span className="badge badge-rose">
              Today: {data.todayActivity?.questions || 0} Q
            </span>
          </div>
          <ActivityChart
            data={data.activitySeries || []}
            metric="questions"
            emptyMessage="Complete a lesson or daily practice session to see your 14-day study chart."
          />
        </div>

        <div className="card-soft flex-col justify-between gap-4">
          <div>
            <p className="page-kicker">Recently Studied Lesson</p>
            {recentLesson ? (
              <>
                <h3 style={{ fontSize: '1.25rem', marginTop: 4 }}>
                  Lesson {recentLesson.lessonNumber} – {recentLesson.lessonName}
                </h3>
                {recentLesson.description && (
                  <p className="text-sm muted mt-1">{recentLesson.description}</p>
                )}

                <div className="mt-4">
                  <div className="flex justify-between text-xs muted mb-2">
                    <span>Lesson Progress</span>
                    <strong>{recentLesson.stats?.progressPercent || 0}%</strong>
                  </div>
                  <div className="progress-track">
                    <div
                      className={`progress-fill ${recentLesson.isCompleted ? 'matcha' : ''}`}
                      style={{ width: `${recentLesson.stats?.progressPercent || 0}%` }}
                    />
                  </div>
                </div>

                <div className="flex wrap gap-2 mt-4">
                  <span className="badge badge-neutral">
                    {recentLesson.vocabularyCount} word(s)
                  </span>
                  <span className="badge badge-matcha">
                    {recentLesson.stats?.wordsLearned || 0} mastered
                  </span>
                  {recentLesson.isCompleted && (
                    <span className="badge badge-rose">Completed</span>
                  )}
                </div>
              </>
            ) : (
              <p className="muted text-sm mt-2">
                Once you create or import lessons, your most recently studied lesson will appear right here for quick continuation.
              </p>
            )}
          </div>

          <div className="flex wrap gap-2">
            {recentLesson && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate(`/lessons/${recentLesson._id}`)}
              >
                Open Lesson
                <ArrowRight size={15} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate('/revision')}
            >
              Revision Queue
            </button>
          </div>
        </div>
      </section>

      {/* Recent Quiz History */}
      {data.recentQuizzes?.length > 0 && (
        <section className="card">
          <div className="flex items-center justify-between mb-3">
            <h3 style={{ fontSize: '1.1rem' }}>Recent Practice Sessions</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/progress')}>
              View All Progress
              <ArrowRight size={14} />
            </button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Lesson</th>
                  <th>Score</th>
                  <th>Questions</th>
                  <th>Completed</th>
                </tr>
              </thead>
              <tbody>
                {data.recentQuizzes.map((q) => (
                  <tr key={q._id}>
                    <td>
                      <span className="badge badge-rose">{getPracticeTypeLabel(q.practiceType)}</span>
                    </td>
                    <td>
                      {q.lessonId ? `Lesson ${q.lessonId.lessonNumber} – ${q.lessonId.lessonName}` : 'Mixed Completed Lessons'}
                    </td>
                    <td>
                      <strong style={{ color: q.score >= 80 ? 'var(--matcha-ink)' : 'var(--rose-600)' }}>
                        {q.score}%
                      </strong>
                    </td>
                    <td className="muted">
                      {q.correctAnswers} / {q.totalQuestions}
                    </td>
                    <td className="muted text-xs">{formatDateTime(q.completedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
