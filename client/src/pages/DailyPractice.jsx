import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  CheckCircle2,
  PlayCircle,
  BookOpen,
  TrendingUp,
  Headphones,
} from 'lucide-react';
import { api } from '../services/api';
import { useSettings } from '../hooks/useSettings';
import { useToast } from '../components/Toast';
import EmptyState from '../components/EmptyState';
import PracticeEngine from '../components/PracticeEngine';
import SpeakingPracticeEngine from '../components/SpeakingPracticeEngine';
import ActivityChart from '../components/ActivityChart';
import { formatDateTime } from '../utils/formatters';

const PRESET_COUNTS = [10, 20, 30];

export default function DailyPractice() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const { toast } = useToast();

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedCount, setSelectedCount] = useState(settings.dailyQuestionCount || 20);
  const [isCustom, setIsCustom] = useState(false);
  const [customCount, setCustomCount] = useState(15);
  const [practiceMode, setPracticeMode] = useState('speaking'); // 'speaking' | 'choice'
  const [starting, setStarting] = useState(false);
  const [sessionData, setSessionData] = useState(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getDailyOverview();
      setOverview(res.data);
    } catch (err) {
      toast.error(err.message || 'Could not load Daily Practice.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (settings.dailyQuestionCount && PRESET_COUNTS.includes(settings.dailyQuestionCount)) {
      setSelectedCount(settings.dailyQuestionCount);
    }
  }, [settings.dailyQuestionCount]);

  const effectiveCount = isCustom
    ? Math.max(5, Math.min(100, Number(customCount) || 15))
    : selectedCount;

  const handleStartDaily = async (modeOverride) => {
    const mode = modeOverride || practiceMode;
    setStarting(true);
    try {
      const res = await api.getDailyPractice(effectiveCount, mode);
      if (!res.data.questions || res.data.questions.length === 0) {
        toast.info(res.data.message || 'Complete at least one lesson with vocabulary first.');
        return;
      }
      setPracticeMode(mode);
      setSessionData(res.data);
    } catch (err) {
      toast.error(err.message || 'Unable to start Daily Mixed Practice.');
    } finally {
      setStarting(false);
    }
  };

  if (sessionData) {
    if (practiceMode === 'speaking') {
      return (
        <SpeakingPracticeEngine
          title="Daily Mixed Practice"
          subtitle={`${sessionData.completedLessons?.length || 0} completed lesson(s) mixed • Hiragana only`}
          practiceType="daily"
          lessonIds={(sessionData.completedLessons || []).map((l) => l._id)}
          initialQuestions={sessionData.questions}
          onExit={() => {
            setSessionData(null);
            loadOverview();
          }}
          onRestart={() => handleStartDaily('speaking')}
        />
      );
    }

    return (
      <PracticeEngine
        title="Daily Mixed Practice"
        subtitle={`${sessionData.completedLessons?.length || 0} completed lesson(s) mixed • Hiragana only`}
        practiceType="daily"
        lessonIds={(sessionData.completedLessons || []).map((l) => l._id)}
        initialQuestions={sessionData.questions}
        onExit={() => {
          setSessionData(null);
          loadOverview();
        }}
        onRestart={() => handleStartDaily('choice')}
      />
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3" style={{ minHeight: '45vh' }}>
        <div className="spinner" />
        <p className="muted text-sm">Checking completed lessons...</p>
      </div>
    );
  }

  const completedLessons = overview?.completedLessons || [];
  const eligibleCount = overview?.eligibleWordCount || 0;
  const history = overview?.history || [];

  // Build trend chart series (oldest → newest)
  const chartData = history
    .slice(0, 14)
    .reverse()
    .map((h) => ({
      date: h._id,
      label: new Date(h.completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      averageScore: h.score,
    }));

  return (
    <div className="page-enter flex-col gap-6">
      <div className="page-header">
        <div>
          <p className="page-kicker">Mixed Revision</p>
          <h1 className="page-title">Daily Mixed Practice</h1>
          <p className="page-subtitle">
            Randomly blends vocabulary exclusively from your <strong>completed lessons</strong> across all question formats — weighting previously missed words more frequently.
          </p>
        </div>
      </div>

      {completedLessons.length === 0 || eligibleCount === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Complete a lesson to unlock Daily Practice"
          description="Daily Mixed Practice never pulls words from incomplete lessons. Mark at least one lesson with vocabulary as Completed in My Lessons to start mixing your daily review."
          actions={
            <button type="button" className="btn btn-primary" onClick={() => navigate('/lessons')}>
              Go to My Lessons
            </button>
          }
        />
      ) : (
        <>
          <div className="card-soft">
            <div className="flex items-center justify-between wrap gap-4 mb-5">
              <div>
                <h3 style={{ fontSize: '1.18rem' }}>Included Completed Lessons</h3>
                <p className="text-xs muted mt-1">
                  Mixing <strong>{eligibleCount}</strong> vocabulary word(s) •{' '}
                  <strong>{overview?.needsRevisionCount || 0}</strong> prioritised for revision
                </p>
              </div>
              <span className="badge badge-matcha">
                <Headphones size={12} />
                Includes Listening & Sentences
              </span>
            </div>

            <div className="flex wrap gap-2 mb-6">
              {completedLessons.map((l) => (
                <span key={l._id} className="badge badge-rose" style={{ padding: '5px 12px' }}>
                  <CheckCircle2 size={13} />
                  Lesson {l.lessonNumber} – {l.lessonName}
                </span>
              ))}
            </div>

            <h4 className="mb-3" style={{ fontSize: '0.94rem' }}>Choose Session Length</h4>
            <div className="length-grid mb-5">
              {PRESET_COUNTS.map((count) => (
                <button
                  key={count}
                  type="button"
                  className={`length-pill ${!isCustom && selectedCount === count ? 'active' : ''}`}
                  onClick={() => {
                    setIsCustom(false);
                    setSelectedCount(count);
                  }}
                >
                  <div className="font-display" style={{ fontSize: '1.55rem', fontWeight: 700 }}>
                    {count}
                  </div>
                  <div className="text-xs muted">questions</div>
                </button>
              ))}
              <button
                type="button"
                className={`length-pill ${isCustom ? 'active' : ''}`}
                onClick={() => setIsCustom(true)}
              >
                <div className="font-display" style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                  Custom
                </div>
                <div className="text-xs muted">choose count</div>
              </button>
            </div>

            {isCustom && (
              <div className="field mb-5" style={{ maxWidth: 220 }}>
                <label htmlFor="customCount">Number of questions (5–100)</label>
                <input
                  id="customCount"
                  type="number"
                  min="5"
                  max="100"
                  className="input"
                  value={customCount}
                  onChange={(e) => setCustomCount(e.target.value)}
                />
              </div>
            )}

            <div className="flex wrap gap-3">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={starting}
                onClick={() => handleStartDaily('speaking')}
              >
                <PlayCircle size={19} />
                {starting ? 'Starting Tutor...' : `Start ${effectiveCount}-Question Speaking Practice`}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                disabled={starting}
                onClick={() => handleStartDaily('choice')}
              >
                Multiple Choice (Hiragana)
              </button>
            </div>
          </div>

          {/* Score History & Trend */}
          <div className="two-col-grid">
            <div className="card">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp size={18} color="#bc6277" />
                <h3 style={{ fontSize: '1.08rem' }}>Daily Score Trend</h3>
              </div>
              <ActivityChart
                data={chartData}
                metric="averageScore"
                emptyMessage="Complete your first daily mixed session to chart your scores over time."
              />
            </div>

            <div className="card">
              <div className="flex items-center justify-between mb-3">
                <h3 style={{ fontSize: '1.08rem' }}>Recent Daily Scores</h3>
                <span className="badge badge-neutral">{history.length} saved</span>
              </div>
              {history.length === 0 ? (
                <p className="muted text-sm">No daily mixed sessions recorded yet.</p>
              ) : (
                <div className="flex-col gap-2">
                  {history.slice(0, 6).map((h) => (
                    <div
                      key={h._id}
                      className="flex items-center justify-between"
                      style={{
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--cream-bg)',
                      }}
                    >
                      <div>
                        <div className="text-sm" style={{ fontWeight: 600 }}>
                          {h.correctAnswers} / {h.totalQuestions} correct
                        </div>
                        <div className="text-xs muted">{formatDateTime(h.completedAt)}</div>
                      </div>
                      <span
                        className={`badge ${
                          h.score >= 80 ? 'badge-matcha' : h.score >= 60 ? 'badge-amber' : 'badge-plum'
                        }`}
                      >
                        {h.score}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
