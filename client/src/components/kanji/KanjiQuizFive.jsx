import React, { useEffect, useState } from 'react';
import { Volume2, Gauge, CheckCircle2, RotateCcw, ArrowRight } from 'lucide-react';
import RubyText from './RubyText';
import TutorCompanion from '../TutorCompanion';
import { api } from '../../services/api';

/**
 * Phase 5: Exactly Five Reading & Recognition Questions
 *   1. Kanji → meaning
 *   2. Kanji → reading
 *   3. Audio → vocabulary word (hidden initially!)
 *   4. Furigana → kanji
 *   5. Sentence with furigana → meaning
 * Immediate explanation feedback + warm encouragement + retry mistakes.
 */
export default function KanjiQuizFive({ kanji, onSpeak, onQuizComplete, onNextKanji, nextKanji }) {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState('');
  const [status, setStatus] = useState('idle'); // idle | correct | wrong
  const [attemptCount, setAttemptCount] = useState(0);
  const [recordedAnswers, setRecordedAnswers] = useState([]);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setIdx(0);
    setSelected('');
    setStatus('idle');
    setAttemptCount(0);
    setRecordedAnswers([]);
    setSummary(null);

    api
      .getKanjiQuiz(kanji._id)
      .then((res) => {
        if (!active) return;
        setQuestions(res.data.questions || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Could not load quiz questions.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [kanji._id]);

  const currentQ = questions[idx];

  // Auto-play audio when reaching Listening Q3
  useEffect(() => {
    if (currentQ?.type === 'audio_vocab' && currentQ.audioText && onSpeak) {
      const t = setTimeout(() => onSpeak(currentQ.audioText, 0.85), 350);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [currentQ, onSpeak]);

  if (loading) {
    return <div style={{ padding: 30, textAlign: 'center', color: 'var(--ink-500)' }}>Preparing your 5 questions...</div>;
  }

  if (error) {
    return <div className="hw-feedback-box retry">{error}</div>;
  }

  if (summary) {
    const perfect = summary.score === 5;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center', padding: '16px 8px' }}>
        <TutorCompanion
          mood={perfect ? 'celebrating' : summary.score >= 4 ? 'correct' : 'thinking'}
          showConfetti={summary.score >= 4}
          size={136}
          message={
            perfect
              ? 'Perfect 5/5! You truly mastered this kanji! 🎉'
              : summary.score >= 4
              ? 'Wonderful job! Progress saved to your journal! 🌸'
              : 'Good effort! This kanji is added to Weak Kanji so we can revise it together 💗'
          }
        />
        <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.7rem' }}>
          {kanji.character} · {summary.score} / 5 First-Try Score
        </h2>
        <div style={{ fontSize: '0.92rem', color: 'var(--ink-500)' }}>
          Status:{' '}
          <span className={`k-badge ${summary.status}`}>
            {summary.status === 'mastered' ? 'Mastered' : summary.status === 'weak' ? 'Needs Revision' : 'Completed'}
          </span>
        </div>
        <div className="stroke-controls" style={{ marginTop: 6 }}>
          {summary.score < 5 && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setIdx(0);
                setSelected('');
                setStatus('idle');
                setAttemptCount(0);
                setRecordedAnswers([]);
                setSummary(null);
              }}
            >
              <RotateCcw size={16} /> Retry 5 Questions
            </button>
          )}
          {nextKanji && (
            <button type="button" className="btn btn-primary" onClick={onNextKanji}>
              Next Kanji: {nextKanji.character} <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!currentQ) return null;

  const handleSelect = (optValue) => {
    if (status === 'correct' || saving) return;
    const tries = attemptCount + 1;
    setSelected(optValue);
    setAttemptCount(tries);

    if (optValue === currentQ.correctAnswer) {
      setStatus('correct');
      if (currentQ.audioText && onSpeak) {
        onSpeak(currentQ.audioText, 0.9);
      }
    } else {
      setStatus('wrong');
    }
  };

  const handleRetryQuestion = () => {
    setSelected('');
    setStatus('idle');
  };

  const handleAdvance = async () => {
    const newRecord = {
      questionType: currentQ.type,
      selected,
      isCorrect: true,
      attempts: Math.max(1, attemptCount),
    };
    const nextList = [...recordedAnswers, newRecord];
    setRecordedAnswers(nextList);

    if (idx < questions.length - 1) {
      setIdx((i) => i + 1);
      setSelected('');
      setStatus('idle');
      setAttemptCount(0);
    } else {
      setSaving(true);
      try {
        const res = await api.submitKanjiQuiz(kanji._id, nextList);
        setSummary(res.data);
        if (onQuizComplete) onQuizComplete(res.data);
      } catch (err) {
        setError(err.message || 'Failed to save quiz results.');
      } finally {
        setSaving(false);
      }
    }
  };

  const companionMood = status === 'correct' ? 'correct' : status === 'wrong' ? 'wrong' : currentQ.type === 'audio_vocab' ? 'listening' : 'thinking';

  return (
    <div className="kquiz-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <span className="stroke-stage-label">{currentQ.title}</span>
        <div style={{ display: 'flex', gap: 6 }}>
          {questions.map((_, i) => (
            <span
              key={i}
              style={{
                width: 22,
                height: 6,
                borderRadius: 99,
                background: i < idx ? 'var(--matcha-ink)' : i === idx ? 'var(--rose-500)' : '#e6d8dc',
              }}
            />
          ))}
        </div>
      </div>

      {/* Prompt Card */}
      <div className="kquiz-prompt-box">
        <div style={{ fontWeight: 700, fontSize: '1.02rem', color: 'var(--ink-900)' }}>
          {currentQ.prompt}
        </div>

        {currentQ.displayKanji && (
          <div className="kquiz-big-kanji" lang="ja">
            {currentQ.displayKanji}
          </div>
        )}

        {currentQ.displayFurigana && (
          <div className="kquiz-big-furigana" lang="ja">
            {currentQ.displayFurigana}
          </div>
        )}

        {currentQ.type === 'audio_vocab' && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div className="stroke-controls">
              <button type="button" className="btn btn-primary" onClick={() => onSpeak(currentQ.audioText, 0.9)}>
                <Volume2 size={16} /> Play Word
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => onSpeak(currentQ.audioText, 0.65)}>
                <Gauge size={16} /> Slow
              </button>
            </div>
            {status === 'correct' && (
              <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--matcha-ink)', fontFamily: 'var(--font-jp)' }}>
                {currentQ.correctAnswer}（{currentQ.audioText}）
              </div>
            )}
          </div>
        )}

        {currentQ.sentenceParts && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <RubyText parts={currentQ.sentenceParts} size="lg" />
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSpeak(currentQ.audioText, 0.85)}>
              <Volume2 size={14} /> Listen to Sentence
            </button>
          </div>
        )}
      </div>

      {/* Options */}
      <div className={`kquiz-options ${currentQ.type === 'furigana_to_kanji' ? 'kanji-grid' : ''}`}>
        {currentQ.options.map((opt) => {
          const isPicked = selected === opt.value;
          const isRight = opt.value === currentQ.correctAnswer;
          let cls = 'kquiz-opt';
          if (opt.isKanji) cls += ' is-kanji';
          if (status === 'correct' && isRight) cls += ' correct';
          else if (status === 'wrong' && isPicked) cls += ' wrong';

          return (
            <button
              key={opt.value}
              type="button"
              className={cls}
              disabled={status !== 'idle'}
              onClick={() => handleSelect(opt.value)}
            >
              <span>{opt.label}</span>
              {status === 'correct' && opt.reveal && (
                <span style={{ fontSize: '0.8rem', opacity: 0.85, fontFamily: 'var(--font-jp)' }}>{opt.reveal}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Immediate Feedback + Warm Companion */}
      {status !== 'idle' && (
        <div
          className={`hw-feedback-box ${status === 'correct' ? 'pass' : 'retry'}`}
          style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}
        >
          <div style={{ width: 78, flexShrink: 0 }}>
            <TutorCompanion mood={companionMood} size={74} />
          </div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontWeight: 800, fontSize: '1rem', marginBottom: 4 }}>
              {status === 'correct'
                ? 'Amazing! You got it! 🎉'
                : 'Almost! Don’t worry — let’s try again! 💗'}
            </div>
            <div style={{ fontSize: '0.88rem' }}>
              {status === 'correct'
                ? currentQ.explanation
                : `Not quite "${selected}". Think about ${kanji.character}’s reading and meaning, then tap Try Again!`}
            </div>
            <div style={{ marginTop: 10 }}>
              {status === 'wrong' ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleRetryQuestion}>
                  <RotateCcw size={14} /> Try Again
                </button>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={handleAdvance} disabled={saving}>
                  <CheckCircle2 size={15} />
                  {saving ? 'Saving...' : idx < questions.length - 1 ? 'Next Question →' : 'Finish Kanji →'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
