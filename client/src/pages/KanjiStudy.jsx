import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Lock } from 'lucide-react';
import { api } from '../services/api';
import { useJapaneseVoice } from '../hooks/useJapaneseVoice';
import KanjiStrokePlayer from '../components/kanji/KanjiStrokePlayer';
import KanjiHandwritingCanvas from '../components/kanji/KanjiHandwritingCanvas';
import KanjiReadingsLesson from '../components/kanji/KanjiReadingsLesson';
import KanjiQuizFive from '../components/kanji/KanjiQuizFive';

const PHASES = [
  { key: 'stroke_order', num: 1, title: 'Stroke Order' },
  { key: 'handwriting', num: 2, title: 'Write 10×' },
  { key: 'readings', num: 3, title: 'Furigana & Readings' },
  { key: 'quiz', num: 4, title: '5 Questions' },
];

export default function KanjiStudy() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { speak, error: voiceError } = useJapaneseVoice();

  const [kanji, setKanji] = useState(null);
  const [activePhase, setActivePhase] = useState('stroke_order');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const handleSpeak = useCallback(
    (text, rate = 0.9) => {
      speak(text, { rate });
    },
    [speak]
  );

  const loadKanji = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getKanjiDetail(id);
      const data = res.data;
      setKanji(data);
      const p = data.progress || {};
      // Resume at the learner's exact saved unlocked phase
      if (p.currentPhase === 'completed') setActivePhase('quiz');
      else setActivePhase(p.currentPhase || 'stroke_order');
    } catch (err) {
      setError(err.message || 'Could not load kanji.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadKanji();
  }, [loadKanji]);

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-500)' }}>Loading Kanji Studio...</div>;
  }

  if (error || !kanji) {
    return (
      <div className="kanji-page">
        <Link to="/kanji" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}>
          <ArrowLeft size={15} /> Back to Kanji Studio
        </Link>
        <div className="hw-feedback-box retry">{error || 'Kanji not found.'}</div>
      </div>
    );
  }

  const p = kanji.progress || {};
  const strokeDone = Boolean(p.strokeOrderWatched);
  const hwDone = (p.handwritingAttempts || 0) >= 10;
  const readDone = Boolean(p.readingsLearned);
  const quizDone = Boolean(p.quizCompleted);

  const isUnlocked = (phaseKey) => {
    if (phaseKey === 'stroke_order') return true;
    if (phaseKey === 'handwriting') return strokeDone;
    if (phaseKey === 'readings') return strokeDone && hwDone;
    if (phaseKey === 'quiz') return strokeDone && hwDone && readDone;
    return false;
  };

  const isDone = (phaseKey) => {
    if (phaseKey === 'stroke_order') return strokeDone;
    if (phaseKey === 'handwriting') return hwDone;
    if (phaseKey === 'readings') return readDone;
    if (phaseKey === 'quiz') return quizDone;
    return false;
  };

  const updateProgressLocally = (nextProgress) => {
    setKanji((prev) => ({ ...prev, progress: { ...(prev?.progress || {}), ...nextProgress } }));
  };

  const handleStrokeComplete = async () => {
    try {
      const res = await api.completeKanjiStrokeOrder(kanji._id);
      updateProgressLocally(res.data);
      setActivePhase('handwriting');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleHandwritingSubmit = async (payload) => {
    const res = await api.submitKanjiHandwriting(kanji._id, payload);
    updateProgressLocally(res.data.progress);
  };

  const handleReadingsComplete = async () => {
    try {
      const res = await api.completeKanjiReadings(kanji._id);
      updateProgressLocally(res.data);
      setActivePhase('quiz');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleQuizComplete = (summary) => {
    if (summary?.progress) {
      updateProgressLocally(summary.progress);
    }
  };

  const handleNextKanji = () => {
    if (kanji.nextKanji) {
      navigate(`/kanji/study/${kanji.nextKanji._id}`);
    } else {
      navigate(`/kanji/lesson/${kanji.lesson}`);
    }
  };

  return (
    <div className="kanji-page">
      {/* Top navigation */}
      <div className="kanji-study-topbar">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <Link to={`/kanji/lesson/${kanji.lesson}`} className="btn btn-secondary btn-sm">
            <ArrowLeft size={15} /> Lesson {kanji.lesson} ({kanji.lessonTitleEn})
          </Link>
          <span className={`k-badge ${p.status || 'not_started'}`}>
            {p.status === 'mastered'
              ? 'Mastered'
              : p.status === 'weak'
              ? 'Needs Revision'
              : p.status === 'in_progress'
              ? 'In Progress'
              : 'Not Started'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {kanji.prevKanji && (
            <Link to={`/kanji/study/${kanji.prevKanji._id}`} className="btn btn-secondary btn-sm">
              <ArrowLeft size={14} /> {kanji.prevKanji.character}
            </Link>
          )}
          {kanji.nextKanji && (
            <Link to={`/kanji/study/${kanji.nextKanji._id}`} className="btn btn-secondary btn-sm">
              {kanji.nextKanji.character} <ArrowRight size={14} />
            </Link>
          )}
        </div>
      </div>

      {/* Lesson Siblings Quick Strip */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        <span style={{ fontSize: '0.76rem', color: 'var(--ink-500)', fontWeight: 700, marginRight: 4 }}>
          L{kanji.lesson}:
        </span>
        {(kanji.lessonSiblings || []).map((sib) => (
          <Link
            key={sib._id}
            to={`/kanji/study/${sib._id}`}
            className="kanji-char-chip"
            style={
              String(sib._id) === String(kanji._id)
                ? { background: 'var(--rose-500)', borderColor: 'var(--rose-500)', color: '#fff' }
                : undefined
            }
            lang="ja"
          >
            {sib.character}
          </Link>
        ))}
      </div>

      {/* Strict 4-Stage Learning Sequence Stepper */}
      <div className="kanji-stepper" role="tablist" aria-label="Kanji learning sequence">
        {PHASES.map((phase) => {
          const unlocked = isUnlocked(phase.key);
          const done = isDone(phase.key);
          const active = activePhase === phase.key;
          return (
            <button
              key={phase.key}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={!unlocked}
              className={`kanji-step-btn ${unlocked ? 'unlocked' : 'locked'} ${active ? 'active' : ''} ${done ? 'done' : ''}`}
              onClick={() => unlocked && setActivePhase(phase.key)}
            >
              <span className="kanji-step-num">
                {done ? <Check size={14} strokeWidth={3} /> : !unlocked ? <Lock size={12} /> : phase.num}
              </span>
              <span>
                {phase.key === 'handwriting'
                  ? `Write (${Math.min(10, p.handwritingAttempts || 0)}/10)`
                  : phase.title}
              </span>
            </button>
          );
        })}
      </div>

      {error && <div className="hw-feedback-box retry">{error}</div>}

      {/* Main Active Phase Panel */}
      <section className="kanji-stage-panel">
        {activePhase === 'stroke_order' && (
          <KanjiStrokePlayer
            kanji={kanji}
            isWatched={strokeDone}
            onSpeak={handleSpeak}
            onComplete={handleStrokeComplete}
          />
        )}

        {activePhase === 'handwriting' && (
          <KanjiHandwritingCanvas
            kanji={kanji}
            attemptsDone={p.handwritingAttempts || 0}
            attemptHistory={p.handwritingHistory || []}
            onSubmitAttempt={handleHandwritingSubmit}
            onContinueToReadings={() => setActivePhase('readings')}
          />
        )}

        {activePhase === 'readings' && (
          <KanjiReadingsLesson
            kanji={kanji}
            onSpeak={handleSpeak}
            voiceError={voiceError}
            isLearned={readDone}
            onComplete={handleReadingsComplete}
          />
        )}

        {activePhase === 'quiz' && (
          <KanjiQuizFive
            kanji={kanji}
            onSpeak={handleSpeak}
            onQuizComplete={handleQuizComplete}
            onNextKanji={handleNextKanji}
            nextKanji={kanji.nextKanji}
          />
        )}
      </section>

      <div className="kanji-attribution">
        Stroke vectors from{' '}
        <a href="https://kanjivg.tagaini.net/" target="_blank" rel="noreferrer">
          KanjiVG
        </a>{' '}
        (CC BY-SA 3.0). Day {kanji.day} of 30 · Kanji #{kanji.globalOrder} of 200.
      </div>
    </div>
  );
}
