import React, { useEffect, useState } from 'react';
import { Volume2, Gauge, CheckCircle2, RotateCcw, ArrowRight } from 'lucide-react';
import RubyText from './RubyText';
import AnimeSensei from './AnimeSensei';
import { api } from '../../services/api';

/**
 * Phase 4/5: Exactly 10 Reading & Recognition Questions per Kanji
 *   Q1–Q5: Recognition & Meaning
 *   Q6–Q10: Furigana, Kun/On Readings, Vocabulary Pronunciation & Sentence Understanding
 * Active Hana-sensei reactions, helpful hints on mistakes, auto-pronunciation after answering.
 */
export default function KanjiQuizFive({ kanji, voice, onQuizComplete, onNextKanji, nextKanji }) {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState('');
  const [status, setStatus] = useState('idle'); // idle | correct | wrong
  const [attemptCount, setAttemptCount] = useState(0);
  const [recordedAnswers, setRecordedAnswers] = useState([]);
  const [streak, setStreak] = useState(0);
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
    setStreak(0);
    setSummary(null);

    api
      .getKanjiQuiz(kanji._id)
      .then((res) => {
        if (!active) return;
        setQuestions(res.data.questions || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Could not load 10 quiz questions.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [kanji._id]);

  const currentQ = questions[idx];

  // Auto-play audio ONLY for the listening question (Q5)
  useEffect(() => {
    if (currentQ?.type === 'audio_vocab_meaning' && currentQ.audioText && voice?.speakJa) {
      const t = setTimeout(() => voice.speakJa(currentQ.audioText, 0.85, { force: false }), 300);
      return () => clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, currentQ?.type]);

  if (loading) {
    return <div style={{ padding: 30, textAlign: 'center', color: 'var(--ink-500)' }}>Preparing your 10 questions...</div>;
  }

  if (error) {
    return <div className="hw-feedback-box retry">{error}</div>;
  }

  if (summary) {
    const perfect = summary.score === summary.total;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'center', textAlign: 'center' }}>
        <AnimeSensei
          mood={perfect ? 'celebrating' : summary.score >= 7 ? 'thumbsup' : 'happy'}
          showConfetti={summary.score >= 7}
          message={
            perfect
              ? `Sugoi!! Perfect ${summary.score}/${summary.total} on ${kanji.character}! 🎉`
              : summary.score >= 7
              ? `Awesome job! You scored ${summary.score}/${summary.total} (Reading accuracy: ${summary.readingAccuracy}%)! 🌸`
              : `Good effort! You got ${summary.score}/${summary.total}. I added ${kanji.character} to Weak Kanji so we can review it together! 💗`
          }
          subText={`All 10 questions saved to MongoDB. Reading accuracy: ${summary.readingAccuracy}%.`}
          jpBadge={`${kanji.character} · ${summary.score}/${summary.total}`}
          isSpeaking={Boolean(voice?.isSpeaking)}
          muted={Boolean(voice?.muted)}
          onToggleMute={voice?.toggleMute}
          rate={voice?.rate || 0.9}
          onChangeRate={voice?.setRate}
          showControls
        />
        <div className="kanji-stats-row" style={{ width: '100%' }}>
          <div className="kanji-stat-pill">
            <div className="kanji-stat-val rose">{summary.score}/{summary.total}</div>
            <div className="kanji-stat-label">First-Try Score</div>
          </div>
          <div className="kanji-stat-pill">
            <div className="kanji-stat-val matcha">{summary.readingAccuracy}%</div>
            <div className="kanji-stat-label">Reading Accuracy</div>
          </div>
          <div className="kanji-stat-pill">
            <div className="kanji-stat-val">{summary.wrongAttempts}</div>
            <div className="kanji-stat-label">Retries Used</div>
          </div>
          <div className="kanji-stat-pill">
            <div className={`kanji-stat-val ${summary.status === 'mastered' ? 'matcha' : 'amber'}`}>
              {summary.status === 'mastered' ? 'Mastered' : 'Revise'}
            </div>
            <div className="kanji-stat-label">Status</div>
          </div>
        </div>
        <div className="stroke-controls">
          {summary.score < summary.total && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setIdx(0);
                setSelected('');
                setStatus('idle');
                setAttemptCount(0);
                setRecordedAnswers([]);
                setStreak(0);
                setSummary(null);
              }}
            >
              <RotateCcw size={16} /> Retry 10 Questions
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
      const nextStreak = tries === 1 ? streak + 1 : 0;
      setStreak(nextStreak);
      setStatus('correct');

      if (voice?.speakSequence) {
        voice.speakSequence([
          {
            lang: 'en',
            text: nextStreak >= 3 ? `Amazing streak of ${nextStreak}! Correct!` : 'Correct! Well done!',
          },
          ...(currentQ.pronounceText ? [{ lang: 'ja', text: currentQ.pronounceText }] : []),
        ]);
      }
    } else {
      setStreak(0);
      setStatus('wrong');
      if (voice?.speakSequence) {
        voice.speakSequence([
          { lang: 'en', text: `Not quite. ${currentQ.hint || 'Try again!'}` },
        ]);
      }
    }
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
        if (voice?.speakSequence) {
          voice.speakSequence([
            {
              lang: 'en',
              text:
                res.data.score >= 8
                  ? `Congratulations! You finished all 10 questions with ${res.data.score} out of 10!`
                  : `You completed all 10 questions! Score: ${res.data.score} out of 10. Keep going!`,
            },
          ]);
        }
        if (onQuizComplete) onQuizComplete(res.data);
      } catch (err) {
        setError(err.message || 'Failed to save quiz results.');
      } finally {
        setSaving(false);
      }
    }
  };

  const senseiMood =
    status === 'correct'
      ? streak >= 3
        ? 'celebrating'
        : 'thumbsup'
      : status === 'wrong'
      ? 'confused'
      : 'thinking';

  const senseiMessage =
    status === 'correct'
      ? streak >= 3
        ? `Wow, ${streak} in a row! ${currentQ.explanation}`
        : `Awesome! ${currentQ.explanation}`
      : status === 'wrong'
      ? `Almost! Here's a hint: ${currentQ.hint}`
      : idx < 5
      ? `Part 1 (Meaning & Recognition) — take your time!`
      : `Part 2 (Readings & Furigana) — you've got this!`;

  const isKanjiOptions = currentQ.options.some((o) => o.isKanji);

  return (
    <div className="kquiz-card">
      {/* Expressive Anime Companion */}
      <AnimeSensei
        mood={senseiMood}
        message={senseiMessage}
        subText={status === 'wrong' ? 'Tap Try Again to pick the right answer!' : streak >= 2 ? `Current streak: ${streak} 🔥` : `Question ${idx + 1} of ${questions.length}`}
        jpBadge={kanji.character}
        isSpeaking={Boolean(voice?.isSpeaking)}
        muted={Boolean(voice?.muted)}
        onToggleMute={voice?.toggleMute}
        rate={voice?.rate || 0.9}
        onChangeRate={voice?.setRate}
        onReplay={currentQ.pronounceText ? () => voice?.speakJa(currentQ.pronounceText, voice.rate) : undefined}
        showControls
        showConfetti={status === 'correct' && streak >= 3}
        compact
      />

      {/* Progress dots */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <span className="stroke-stage-label">{currentQ.title}</span>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {questions.map((_, i) => (
            <span
              key={i}
              style={{
                width: 16,
                height: 6,
                borderRadius: 99,
                background: i < idx ? 'var(--matcha-ink)' : i === idx ? 'var(--rose-500)' : '#e6d8dc',
              }}
            />
          ))}
        </div>
      </div>

      {/* Prompt Box */}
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

        {currentQ.type === 'audio_vocab_meaning' && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div className="stroke-controls">
              <button type="button" className="btn btn-primary" onClick={() => voice?.speakJa(currentQ.audioText, voice.rate)}>
                <Volume2 size={16} /> Play Word
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => voice?.speakJa(currentQ.audioText, 0.65)}>
                <Gauge size={16} /> Slow
              </button>
            </div>
            {status === 'correct' && (
              <div style={{ fontSize: '1.22rem', fontWeight: 700, color: 'var(--matcha-ink)', fontFamily: 'var(--font-jp)' }}>
                {currentQ.correctAnswer}（{currentQ.audioText}）
              </div>
            )}
          </div>
        )}

        {currentQ.sentenceParts && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <RubyText parts={currentQ.sentenceParts} size="lg" />
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => voice?.speakJa(currentQ.audioText, 0.85)}>
              <Volume2 size={14} /> Listen to Sentence
            </button>
          </div>
        )}
      </div>

      {/* Options */}
      <div className={`kquiz-options ${isKanjiOptions ? 'kanji-grid' : ''}`}>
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

      {/* Action Footer */}
      {status !== 'idle' && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
          {status === 'wrong' ? (
            <button type="button" className="btn btn-secondary" onClick={() => { setSelected(''); setStatus('idle'); }}>
              <RotateCcw size={15} /> Try Again
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={handleAdvance} disabled={saving}>
              <CheckCircle2 size={16} />
              {saving ? 'Saving...' : idx < questions.length - 1 ? `Next Question (${idx + 2}/10) →` : 'Finish & Save Score →'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
