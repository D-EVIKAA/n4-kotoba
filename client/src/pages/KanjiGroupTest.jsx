import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, RotateCcw, Volume2 } from 'lucide-react';
import { api } from '../services/api';
import { useKanjiVoice } from '../hooks/useKanjiVoice';
import AnimeSensei from '../components/kanji/AnimeSensei';
import RubyText from '../components/kanji/RubyText';

/**
 * Progressive Cumulative Group Test Page
 *   Group 1: kanji 1–7
 *   Group 2: kanji 1–14
 *   Group 3: kanji 1–21
 *   Group 4: kanji 1–28 ... up to Group 30 (all 200 kanji)
 */
export default function KanjiGroupTest() {
  const { groupNumber } = useParams();
  const gNum = Number(groupNumber);
  const voice = useKanjiVoice();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState('');
  const [status, setStatus] = useState('idle'); // idle | correct | wrong
  const [streak, setStreak] = useState(0);
  const [breakdown, setBreakdown] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState(null);

  const loadTest = async () => {
    setLoading(true);
    setError('');
    setIdx(0);
    setSelected('');
    setStatus('idle');
    setStreak(0);
    setBreakdown([]);
    setSummary(null);
    try {
      const res = await api.getKanjiGroupTest(gNum);
      setData(res.data);
      voice.speakSequence([
        {
          lang: 'en',
          text: `Welcome to the cumulative Group ${gNum} test! We will mix all ${res.data.cumulativeEnd} kanji learned so far. Ganbatte!`,
        },
      ]);
    } catch (err) {
      setError(err.message || 'Could not load cumulative group test.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gNum]);

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-500)' }}>Mixing cumulative Group {gNum} test...</div>;
  }

  if (error || !data) {
    return (
      <div className="kanji-page">
        <Link to="/kanji" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}>
          <ArrowLeft size={15} /> Back to Kanji Studio
        </Link>
        <div className="hw-feedback-box retry">{error || 'Group test not found.'}</div>
      </div>
    );
  }

  if (summary) {
    return (
      <div className="kanji-page">
        <section className="kanji-stage-panel" style={{ alignItems: 'center', textAlign: 'center', gap: 18 }}>
          <AnimeSensei
            mood={summary.scorePercent >= 70 ? 'celebrating' : 'happy'}
            showConfetti={summary.scorePercent >= 70}
            message={
              summary.scorePercent >= 85
                ? `Omedetou!! ${summary.scorePercent}% on Cumulative Group ${gNum} (1–${data.cumulativeEnd} kanji)! 🎉`
                : summary.scorePercent >= 70
                ? `Great job! You scored ${summary.scorePercent}% across ${data.cumulativeEnd} kanji! 🌸`
                : `You finished the full cumulative test! Score: ${summary.scorePercent}%. Let's review the weak kanji together! 💗`
            }
            subText={`Saved to your MongoDB history — all earlier progress preserved.`}
            jpBadge={`Group ${gNum} · ${summary.scorePercent}%`}
            isSpeaking={voice.isSpeaking}
            muted={voice.muted}
            onToggleMute={voice.toggleMute}
            rate={voice.rate}
            onChangeRate={voice.setRate}
            showControls
          />

          <div className="kanji-stats-row" style={{ width: '100%' }}>
            <div className="kanji-stat-pill">
              <div className="kanji-stat-val rose">{summary.scorePercent}%</div>
              <div className="kanji-stat-label">Cumulative Score</div>
            </div>
            <div className="kanji-stat-pill">
              <div className="kanji-stat-val matcha">{summary.correctAnswers}/{summary.totalQuestions}</div>
              <div className="kanji-stat-label">Correct Answers</div>
            </div>
            <div className="kanji-stat-pill">
              <div className="kanji-stat-val">{summary.strongKanji.length}</div>
              <div className="kanji-stat-label">Strong Kanji</div>
            </div>
            <div className="kanji-stat-pill">
              <div className="kanji-stat-val amber">{summary.weakKanji.length}</div>
              <div className="kanji-stat-label">Need Revision</div>
            </div>
          </div>

          {summary.strongKanji.length > 0 && (
            <div style={{ width: '100%', textAlign: 'left' }}>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--matcha-ink)', marginBottom: 8 }}>
                Strong Kanji
              </div>
              <div className="kanji-char-chips">
                {summary.strongKanji.map((ch) => (
                  <span key={ch} className="kanji-char-chip mastered" lang="ja">{ch}</span>
                ))}
              </div>
            </div>
          )}

          {summary.weakKanji.length > 0 && (
            <div style={{ width: '100%', textAlign: 'left' }}>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--amber-ink)', marginBottom: 8 }}>
                Kanji to Revise
              </div>
              <div className="kanji-char-chips">
                {summary.weakKanji.map((ch) => (
                  <Link key={ch} to={`/kanji/study/${encodeURIComponent(ch)}`} className="kanji-char-chip weak" lang="ja">
                    {ch}
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="stroke-controls">
            <button type="button" className="btn btn-primary" onClick={loadTest}>
              <RotateCcw size={15} /> Retake Group {gNum} Test
            </button>
            {gNum < 30 && (
              <Link to={`/kanji/day/${gNum + 1}`} className="btn btn-secondary">
                Continue to Group {gNum + 1} →
              </Link>
            )}
            <Link to="/kanji" className="btn btn-secondary">
              Back to Kanji Studio
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const questions = data.questions || [];
  const currentQ = questions[idx];
  const isKanjiOpts = currentQ.options.some((o) => o.isKanji);

  const handleSelect = (val) => {
    if (status !== 'idle' || submitting) return;
    setSelected(val);
    const isRight = val === currentQ.correctAnswer;
    setStatus(isRight ? 'correct' : 'wrong');

    if (isRight) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      voice.speakSequence([
        { lang: 'en', text: nextStreak >= 3 ? `Sugoi! ${nextStreak} in a row!` : 'Correct!' },
        ...(currentQ.pronounceText ? [{ lang: 'ja', text: currentQ.pronounceText }] : []),
      ]);
    } else {
      setStreak(0);
      voice.speakSequence([
        { lang: 'en', text: `Oh, almost! ${currentQ.explanation}` },
        ...(currentQ.pronounceText ? [{ lang: 'ja', text: currentQ.pronounceText }] : []),
      ]);
    }
  };

  const handleNext = async () => {
    const isRight = selected === currentQ.correctAnswer;
    const nextBreakdown = [
      ...breakdown,
      {
        kanjiId: currentQ.kanjiId,
        character: currentQ.character,
        questionType: currentQ.type,
        isCorrect: isRight,
      },
    ];
    setBreakdown(nextBreakdown);

    if (idx < questions.length - 1) {
      setIdx((i) => i + 1);
      setSelected('');
      setStatus('idle');
    } else {
      setSubmitting(true);
      try {
        const res = await api.submitKanjiGroupTest(gNum, nextBreakdown);
        setSummary(res.data);
        voice.speakSequence([
          {
            lang: 'en',
            text:
              res.data.scorePercent >= 70
                ? `Hooray! You finished Group ${gNum} cumulative test with ${res.data.scorePercent} percent!`
                : `Good work finishing Group ${gNum}! You scored ${res.data.scorePercent} percent. Let's review the weak kanji.`,
          },
        ]);
      } catch (err) {
        setError(err.message || 'Could not save cumulative test result.');
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <div className="kanji-page">
      <div className="kanji-study-topbar">
        <Link to="/kanji" className="btn btn-secondary btn-sm">
          <ArrowLeft size={15} /> Back to Kanji Studio
        </Link>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className="k-badge in_progress">
            Kanji 1–{data.cumulativeEnd} Mixed
          </span>
          <span className="k-badge mastered">
            Q {idx + 1} / {questions.length}
          </span>
        </div>
      </div>

      <section className="kanji-stage-panel kquiz-card">
        <AnimeSensei
          mood={status === 'correct' ? (streak >= 3 ? 'celebrating' : 'thumbsup') : status === 'wrong' ? 'sad' : 'thinking'}
          message={
            status === 'correct'
              ? `Great! ${currentQ.explanation}`
              : status === 'wrong'
              ? `Gentle reminder: ${currentQ.explanation}`
              : `Group ${gNum} Cumulative Test — mixing all ${data.cumulativeEnd} kanji learned so far!`
          }
          subText={
            status === 'wrong'
              ? `Hint: ${currentQ.hint}`
              : `From Group ${currentQ.groupDay} (Lesson ${currentQ.lesson}) · ${currentQ.label}`
          }
          jpBadge={status !== 'idle' ? currentQ.character : `Group 1–${gNum}`}
          isSpeaking={voice.isSpeaking}
          muted={voice.muted}
          onToggleMute={voice.toggleMute}
          rate={voice.rate}
          onChangeRate={voice.setRate}
          onReplay={currentQ.pronounceText ? () => voice.speakJa(currentQ.pronounceText, voice.rate) : undefined}
          showControls
          showConfetti={status === 'correct' && streak >= 3}
          compact
        />

        <div className="kanji-progress-bar">
          <div className="kanji-progress-fill" style={{ width: `${((idx + 1) / questions.length) * 100}%` }} />
        </div>

        <div className="kquiz-prompt-box">
          <span className="stroke-stage-label">{currentQ.label}</span>
          <div style={{ fontWeight: 700, fontSize: '1.02rem' }}>{currentQ.prompt}</div>

          {currentQ.displayKanji && (
            <div className="kquiz-big-kanji" lang="ja">{currentQ.displayKanji}</div>
          )}
          {currentQ.displayFurigana && (
            <div className="kquiz-big-furigana" lang="ja">{currentQ.displayFurigana}</div>
          )}
          {currentQ.sentenceParts && (
            <>
              <RubyText parts={currentQ.sentenceParts} size="lg" />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => voice.speakJa(currentQ.audioText, 0.85)}
              >
                <Volume2 size={14} /> Listen
              </button>
            </>
          )}
        </div>

        <div className={`kquiz-options ${isKanjiOpts ? 'kanji-grid' : ''}`}>
          {currentQ.options.map((opt) => {
            const isPicked = selected === opt.value;
            const isRight = opt.value === currentQ.correctAnswer;
            let cls = 'kquiz-opt';
            if (opt.isKanji) cls += ' is-kanji';
            if (status !== 'idle') {
              if (isRight) cls += ' correct';
              else if (isPicked) cls += ' wrong';
            }
            return (
              <button
                key={opt.value}
                type="button"
                className={cls}
                disabled={status !== 'idle'}
                onClick={() => handleSelect(opt.value)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {status !== 'idle' && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" onClick={handleNext} disabled={submitting}>
              <CheckCircle2 size={16} />
              {submitting ? 'Saving...' : idx < questions.length - 1 ? 'Next Question →' : 'Finish Cumulative Test →'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
