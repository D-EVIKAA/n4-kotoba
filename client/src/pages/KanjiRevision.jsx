import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, RotateCcw, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import KanjiHandwritingCanvas from '../components/kanji/KanjiHandwritingCanvas';
import TutorCompanion from '../components/TutorCompanion';

export default function KanjiRevision() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState('');
  const [status, setStatus] = useState('idle'); // idle | correct | wrong
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const loadSession = async () => {
    setLoading(true);
    setError('');
    setIdx(0);
    setSelected('');
    setStatus('idle');
    setScore(0);
    setFinished(false);
    try {
      const res = await api.getKanjiRevision(8);
      setData(res.data);
    } catch (err) {
      setError(err.message || 'Could not load revision session.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSession();
  }, []);

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-500)' }}>Building your daily kanji revision...</div>;
  }

  const tasks = data?.tasks || [];
  const current = tasks[idx];

  if (error) {
    return (
      <div className="kanji-page">
        <Link to="/kanji" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}>
          <ArrowLeft size={15} /> Back to Kanji Studio
        </Link>
        <div className="hw-feedback-box retry">{error}</div>
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <div className="kanji-page">
        <Link to="/kanji" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}>
          <ArrowLeft size={15} /> Back to Kanji Studio
        </Link>
        <section className="kanji-stage-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 36 }}>
          <TutorCompanion mood="thinking" size={120} message="Let’s learn our first kanji together!" />
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>No Kanji Ready for Revision Yet</h2>
          <p style={{ margin: 0, maxWidth: 460, color: 'var(--ink-500)' }}>
            Practice at least one kanji in Lesson 1 first. As soon as you start learning, weak and previously studied kanji will appear here for mixed recognition, reading, and handwriting revision!
          </p>
          <Link to="/kanji/lesson/1" className="btn btn-primary">
            Open Lesson 1 →
          </Link>
        </section>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="kanji-page">
        <section className="kanji-stage-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 34 }}>
          <TutorCompanion
            mood="celebrating"
            showConfetti
            size={134}
            message={`Revision complete! You scored ${score}/${tasks.length}! 🌸`}
          />
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>Daily Kanji Revision Complete!</h2>
          <p style={{ margin: 0, color: 'var(--ink-500)' }}>
            Score: <strong>{score} / {tasks.length}</strong>. Weak kanji are tracked automatically so they return more frequently.
          </p>
          <div className="stroke-controls">
            <button type="button" className="btn btn-primary" onClick={loadSession}>
              <RotateCcw size={15} /> Revise Again
            </button>
            <Link to="/kanji" className="btn btn-secondary">
              Back to Kanji Studio
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const handleChoice = async (opt) => {
    if (status !== 'idle') return;
    setSelected(opt);
    const isRight = opt === current.correctAnswer;
    setStatus(isRight ? 'correct' : 'wrong');
    if (isRight) setScore((s) => s + 1);
    try {
      await api.submitKanjiRevisionAnswer(current.kanjiId, { isCorrect: isRight, type: current.type });
    } catch {
      // non-blocking
    }
  };

  const handleHandwritingCheck = async (payload) => {
    const isRight = Boolean(payload.passed);
    setStatus(isRight ? 'correct' : 'wrong');
    if (isRight) setScore((s) => s + 1);
    try {
      await api.submitKanjiRevisionAnswer(current.kanjiId, { isCorrect: isRight, type: 'handwriting' });
    } catch {
      // non-blocking
    }
  };

  const handleNext = () => {
    if (idx < tasks.length - 1) {
      setIdx((i) => i + 1);
      setSelected('');
      setStatus('idle');
    } else {
      setFinished(true);
    }
  };

  return (
    <div className="kanji-page">
      <div className="kanji-study-topbar">
        <Link to="/kanji" className="btn btn-secondary btn-sm">
          <ArrowLeft size={15} /> Back to Kanji Studio
        </Link>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="k-badge weak">Weak pool: {data.weakCount}</span>
          <span className="k-badge in_progress">
            {idx + 1} / {tasks.length}
          </span>
        </div>
      </div>

      <section className="kanji-stage-panel kquiz-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span className="stroke-stage-label">
            Daily Revision · {current.type === 'handwriting' ? 'Freehand Writing' : current.type === 'reading' ? 'Reading' : 'Meaning'}
            {current.isWeak ? ' ★ Weak Kanji' : ''}
          </span>
          <span style={{ fontSize: '0.8rem', color: 'var(--ink-500)', fontWeight: 600 }}>
            Lesson {current.lesson}
          </span>
        </div>

        <div className="kanji-progress-bar">
          <div className="kanji-progress-fill" style={{ width: `${((idx + 1) / tasks.length) * 100}%` }} />
        </div>

        {current.type === 'handwriting' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ margin: 0, textAlign: 'center', fontSize: '1.12rem' }}>{current.prompt}</h3>
            <KanjiHandwritingCanvas
              kanji={{ _id: current.kanjiId, character: current.character, meaning: current.meaning }}
              freehandOnly
              revisionMode
              onSubmitAttempt={handleHandwritingCheck}
            />
            {status !== 'idle' && (
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <button type="button" className="btn btn-primary" onClick={handleNext}>
                  <CheckCircle2 size={15} /> {idx < tasks.length - 1 ? 'Next Revision Card →' : 'Finish Revision →'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="kquiz-prompt-box">
              <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{current.prompt}</div>
              <div className="kquiz-big-kanji" lang="ja">{current.character}</div>
            </div>

            <div className="kquiz-options">
              {current.options.map((opt) => {
                let cls = 'kquiz-opt';
                if (status !== 'idle') {
                  if (opt === current.correctAnswer) cls += ' correct';
                  else if (opt === selected) cls += ' wrong';
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    className={cls}
                    disabled={status !== 'idle'}
                    onClick={() => handleChoice(opt)}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {status !== 'idle' && (
              <div className={`hw-feedback-box ${status === 'correct' ? 'pass' : 'retry'}`}>
                <div style={{ fontWeight: 800, marginBottom: 4 }}>
                  {status === 'correct' ? 'Spot on! 🎉' : 'Good try — keep reviewing this one! 💗'}
                </div>
                <div style={{ marginBottom: 10 }}>{current.explanation}</div>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleNext}>
                  <CheckCircle2 size={15} /> {idx < tasks.length - 1 ? 'Next Revision Card →' : 'Finish Revision →'}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
