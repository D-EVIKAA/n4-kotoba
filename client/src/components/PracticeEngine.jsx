import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Volume2,
  Sparkles,
  RotateCcw,
  Award,
  Headphones,
} from 'lucide-react';
import { api } from '../services/api';
import { useJapaneseVoice } from '../hooks/useJapaneseVoice';
import VoiceControls from './VoiceControls';
import ProgressRing from './ProgressRing';

export default function PracticeEngine({
  title,
  subtitle,
  practiceType,
  lessonId = null,
  lessonIds = [],
  initialQuestions = [],
  onExit,
  onRestart,
  onCompleted,
}) {
  const voice = useJapaneseVoice();
  const [queue, setQueue] = useState(initialQuestions);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [answered, setAnswered] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [results, setResults] = useState([]);
  const [missedWords, setMissedWords] = useState([]);
  const [requeuedNotice, setRequeuedNotice] = useState(false);
  const [finished, setFinished] = useState(false);
  const [savingResult, setSavingResult] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [wordStatusFeedback, setWordStatusFeedback] = useState('');
  const savedOnceRef = useRef(false);
  const autoPlayedRef = useRef('');

  const currentQuestion = queue[currentIndex];
  const totalQuestions = queue.length;
  const correctCount = results.filter((r) => r.isCorrect).length;
  const incorrectCount = results.filter((r) => !r.isCorrect).length;
  const progressPercent = totalQuestions > 0 ? Math.round(((currentIndex + (answered ? 1 : 0)) / totalQuestions) * 100) : 0;

  // Reset when initialQuestions change (e.g. restarting session)
  useEffect(() => {
    setQueue(initialQuestions);
    setCurrentIndex(0);
    setSelectedOptionId(null);
    setAnswered(false);
    setIsCorrect(false);
    setResults([]);
    setMissedWords([]);
    setRequeuedNotice(false);
    setFinished(false);
    setSavedFlag(false);
    setWordStatusFeedback('');
    savedOnceRef.current = false;
    autoPlayedRef.current = '';
  }, [initialQuestions]);

  // Auto-play audio for listening questions when they appear
  useEffect(() => {
    if (!currentQuestion || finished) return;
    if (
      currentQuestion.hideWordUntilAnswered &&
      currentQuestion.audioText &&
      autoPlayedRef.current !== currentQuestion.id &&
      voice.hasJapaneseVoice
    ) {
      autoPlayedRef.current = currentQuestion.id;
      const timer = setTimeout(() => {
        voice.speak(currentQuestion.audioText);
      }, 280);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [currentQuestion, finished, voice]);

  const handleSelectOption = useCallback(
    async (option) => {
      if (answered || !currentQuestion) return;

      const correct = Boolean(option.isCorrect);
      setSelectedOptionId(option.id);
      setIsCorrect(correct);
      setAnswered(true);
      setRequeuedNotice(false);
      setWordStatusFeedback('');

      setResults((prev) => [
        ...prev,
        {
          vocabularyId: currentQuestion.vocabularyId,
          questionType: currentQuestion.type,
          isCorrect: correct,
        },
      ]);

      if (!correct) {
        setMissedWords((prev) => {
          if (prev.some((w) => w.vocabularyId === currentQuestion.vocabularyId)) return prev;
          return [
            ...prev,
            {
              vocabularyId: currentQuestion.vocabularyId,
              ...currentQuestion.reveal,
            },
          ];
        });
      }

      // Speak word softly after answering a listening or JP word question
      if (currentQuestion.hideWordUntilAnswered && currentQuestion.reveal?.speakText && voice.hasJapaneseVoice) {
        voice.speak(currentQuestion.reveal.speakText);
      }

      // Persist attempt immediately to MongoDB & schedule follow-up if incorrect
      try {
        const res = await api.submitAnswer({
          vocabularyId: currentQuestion.vocabularyId,
          isCorrect: correct,
          questionType: currentQuestion.type,
          includeFollowUp: !correct && !currentQuestion.isFollowUp,
        });

        const updatedStatus = res.data?.progress?.status;
        if (updatedStatus === 'mastered') {
          setWordStatusFeedback('Word status: Mastered (5+ strong attempts!)');
        } else if (updatedStatus === 'needs_revision') {
          setWordStatusFeedback('Marked for revision in your Revision list.');
        }

        const followUp = res.data?.followUpQuestion;
        if (!correct && followUp && !currentQuestion.isFollowUp) {
          const taggedFollowUp = {
            ...followUp,
            id: `${followUp.id}_fu_${Date.now()}`,
            isFollowUp: true,
            formatLabel: `${followUp.formatLabel} • Review`,
          };
          setQueue((prev) => {
            const copy = prev.slice();
            // Insert 2–3 cards ahead (never immediately consecutive)
            const insertAt = Math.min(copy.length, currentIndex + 3);
            copy.splice(insertAt, 0, taggedFollowUp);
            return copy;
          });
          setRequeuedNotice(true);
        }
      } catch (err) {
        console.error('Failed to persist answer:', err);
      }
    },
    [answered, currentQuestion, currentIndex, voice]
  );

  const finishSession = useCallback(async () => {
    setFinished(true);
    if (savedOnceRef.current) return;
    savedOnceRef.current = true;
    setSavingResult(true);

    try {
      const correctTotal = results.filter((r) => r.isCorrect).length;
      const incorrectTotal = results.length - correctTotal;
      await api.saveQuizResult({
        practiceType,
        lessonId,
        lessonIds,
        totalQuestions: results.length,
        correctAnswers: correctTotal,
        incorrectAnswers: incorrectTotal,
        questionBreakdown: results,
      });
      setSavedFlag(true);
      if (onCompleted) onCompleted();
    } catch (err) {
      console.error('Failed to save quiz result:', err);
    } finally {
      setSavingResult(false);
    }
  }, [results, practiceType, lessonId, lessonIds, onCompleted]);

  const handleNext = useCallback(() => {
    if (!answered) return;
    voice.stop();
    if (currentIndex + 1 >= queue.length) {
      finishSession();
    } else {
      setCurrentIndex((i) => i + 1);
      setSelectedOptionId(null);
      setAnswered(false);
      setIsCorrect(false);
      setRequeuedNotice(false);
      setWordStatusFeedback('');
    }
  }, [answered, currentIndex, queue.length, finishSession, voice]);

  // Keyboard shortcuts: 1-4 answer, Enter next, R replay audio
  useEffect(() => {
    if (finished || !currentQuestion) return undefined;
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (!answered && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (currentQuestion.options[idx]) {
          handleSelectOption(currentQuestion.options[idx]);
        }
      } else if (answered && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleNext();
      } else if ((e.key === 'r' || e.key === 'R') && currentQuestion.audioText) {
        voice.speak(currentQuestion.audioText);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, answered, currentQuestion, handleSelectOption, handleNext, voice]);

  if (finished) {
    const score = results.length > 0 ? Math.round((correctCount / results.length) * 100) : 0;
    return (
      <div className="practice-shell page-enter">
        <div className="practice-card" style={{ textAlign: 'center' }}>
          <div className="flex justify-center mb-3">
            <div className="stat-icon" style={{ width: 52, height: 52, borderRadius: 16 }}>
              <Award size={26} />
            </div>
          </div>
          <p className="page-kicker">Session Complete</p>
          <h2 style={{ fontSize: '1.9rem', marginBottom: 6 }}>
            {score >= 85 ? 'すばらしい！ Great work!' : score >= 60 ? 'よくできました！ Keep going!' : 'いい れんしゅうでした！ Nice practice!'}
          </h2>
          <p className="muted text-sm">{title}</p>

          <div className="flex justify-center mt-6 mb-6">
            <ProgressRing
              percent={score}
              size={156}
              stroke={13}
              label="Score"
              sublabel={`${correctCount}/${results.length}`}
            />
          </div>

          <div className="stats-grid" style={{ maxWidth: 520, margin: '0 auto 24px' }}>
            <div className="stat-card" style={{ padding: 14, textAlign: 'center' }}>
              <div className="stat-value" style={{ fontSize: '1.5rem' }}>{results.length}</div>
              <div className="stat-label">Answered</div>
            </div>
            <div className="stat-card" style={{ padding: 14, textAlign: 'center' }}>
              <div className="stat-value" style={{ fontSize: '1.5rem', color: 'var(--matcha-ink)' }}>{correctCount}</div>
              <div className="stat-label">Correct</div>
            </div>
            <div className="stat-card" style={{ padding: 14, textAlign: 'center' }}>
              <div className="stat-value" style={{ fontSize: '1.5rem', color: 'var(--plum-ink)' }}>{incorrectCount}</div>
              <div className="stat-label">To Review</div>
            </div>
          </div>

          <p className="text-xs subtle mb-5">
            {savingResult
              ? 'Saving session results to MongoDB...'
              : savedFlag
              ? 'Results and word-level progress have been saved to MongoDB.'
              : 'Session summary ready.'}
          </p>

          {missedWords.length > 0 && (
            <div className="card" style={{ textAlign: 'left', background: 'var(--cream-bg)', boxShadow: 'none', marginBottom: 24 }}>
              <h4 className="mb-3" style={{ fontSize: '0.96rem' }}>
                Words to revise ({missedWords.length})
              </h4>
              <div className="flex-col gap-2">
                {missedWords.map((w) => (
                  <div
                    key={w.vocabularyId}
                    className="flex items-center justify-between wrap gap-2"
                    style={{
                      padding: '10px 12px',
                      background: 'var(--surface)',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <span className="jp" style={{ fontWeight: 700, fontSize: '1.05rem', marginRight: 8 }}>
                        {w.word}
                      </span>
                      {w.reading && w.reading !== w.word && (
                        <span className="jp text-sm" style={{ color: 'var(--rose-600)', marginRight: 10 }}>
                          ({w.reading})
                        </span>
                      )}
                      <span className="text-sm muted">{w.english}</span>
                    </div>
                    <VoiceControls voice={voice} text={w.speakText || w.word} compact />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex wrap justify-center gap-3">
            {onRestart && (
              <button type="button" className="btn btn-secondary btn-lg" onClick={onRestart}>
                <RotateCcw size={16} />
                Practice Again
              </button>
            )}
            <button type="button" className="btn btn-primary btn-lg" onClick={onExit}>
              Done & Return
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return null;
  }

  const isListeningHidden = currentQuestion.hideWordUntilAnswered && !answered;

  return (
    <div className="practice-shell page-enter">
      {/* Top Bar */}
      <div className="flex items-center justify-between wrap gap-3 mb-4">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onExit}>
          <ArrowLeft size={16} />
          Exit Practice
        </button>

        <div className="flex items-center gap-3 text-sm">
          <span className="badge badge-matcha">✓ {correctCount}</span>
          <span className="badge badge-plum">✕ {incorrectCount}</span>
          <span className="muted" style={{ fontWeight: 600 }}>
            {currentIndex + 1} / {totalQuestions}
          </span>
        </div>
      </div>

      {/* Progress Track */}
      <div className="progress-track mb-5" style={{ height: 10 }}>
        <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
      </div>

      {/* Main Question Card */}
      <div className="practice-card">
        <div className="flex items-center justify-between wrap gap-2">
          <div>
            <span className="text-xs muted" style={{ fontWeight: 600 }}>
              {title}
            </span>
            {subtitle && <span className="text-xs subtle"> • {subtitle}</span>}
          </div>
          <span className={`badge ${currentQuestion.isFollowUp ? 'badge-amber' : 'badge-rose'}`}>
            {currentQuestion.type === 'listening' ? <Headphones size={12} /> : <Sparkles size={12} />}
            {currentQuestion.formatLabel}
          </span>
        </div>

        {/* Question Stage */}
        <div className="question-stage">
          <p className="muted text-sm mb-3" style={{ fontWeight: 500 }}>
            {currentQuestion.prompt}
          </p>

          {isListeningHidden ? (
            <div className="flex-col items-center gap-4" style={{ padding: '12px 0' }}>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => voice.speak(currentQuestion.audioText)}
                style={{ minWidth: 210 }}
              >
                <Volume2 size={20} />
                Play Japanese Word
              </button>
              <span className="text-xs subtle">
                Written Japanese is hidden until you submit an answer.
              </span>
            </div>
          ) : (
            <>
              <div
                className={`question-display ${
                  ['sentence_completion', 'sentence_meaning'].includes(currentQuestion.type) ? 'sentence' : ''
                }`}
              >
                {currentQuestion.hideWordUntilAnswered
                  ? currentQuestion.reveal?.word
                  : currentQuestion.displayText}
              </div>

              {currentQuestion.hideWordUntilAnswered && currentQuestion.reveal?.reading && (
                <div className="jp mt-2" style={{ color: 'var(--rose-600)', fontWeight: 600 }}>
                  {currentQuestion.reveal.reading}
                </div>
              )}

              {!currentQuestion.hideWordUntilAnswered && currentQuestion.displaySubtext && (
                <div className="muted text-sm mt-2">{currentQuestion.displaySubtext}</div>
              )}
            </>
          )}

          {/* Audio Controls for any question that has audio */}
          {currentQuestion.audioText && (
            <div className="flex justify-center mt-4">
              <VoiceControls
                voice={voice}
                text={currentQuestion.audioText}
                label={isListeningHidden ? 'Listen' : 'Pronounce'}
              />
            </div>
          )}
        </div>

        {/* Answer Options */}
        <div className="options-grid">
          {currentQuestion.options.map((opt, idx) => {
            const isSelected = selectedOptionId === opt.id;
            let stateClass = '';
            if (answered) {
              if (opt.isCorrect) stateClass = 'correct';
              else if (isSelected && !opt.isCorrect) stateClass = 'wrong';
            } else if (isSelected) {
              stateClass = 'selected';
            }

            return (
              <button
                key={opt.id}
                type="button"
                className={`option-btn jp ${stateClass}`}
                disabled={answered}
                onClick={() => handleSelectOption(opt)}
              >
                <span className="option-key">{idx + 1}</span>
                <span style={{ flex: 1, lineHeight: 1.4 }}>{opt.text}</span>
                {answered && opt.isCorrect && <CheckCircle2 size={18} style={{ flexShrink: 0 }} />}
                {answered && isSelected && !opt.isCorrect && <XCircle size={18} style={{ flexShrink: 0 }} />}
              </button>
            );
          })}
        </div>

        {/* Instant Feedback Panel */}
        {answered && (
          <div className={`feedback-panel ${isCorrect ? 'correct' : 'wrong'}`}>
            <div className="flex items-start justify-between wrap gap-3">
              <div style={{ flex: 1, minWidth: 220 }}>
                <div className="flex items-center gap-2" style={{ fontWeight: 700, fontSize: '1.02rem' }}>
                  {isCorrect ? <CheckCircle2 size={19} /> : <XCircle size={19} />}
                  <span>{isCorrect ? 'Correct!' : 'Not quite — let’s review this word.'}</span>
                </div>

                <div className="mt-2 text-sm" style={{ color: 'var(--ink-900)' }}>
                  <strong className="jp" style={{ fontSize: '1.12rem' }}>
                    {currentQuestion.reveal?.word}
                  </strong>
                  {currentQuestion.reveal?.reading &&
                    currentQuestion.reveal.reading !== currentQuestion.reveal.word && (
                      <span className="jp" style={{ marginLeft: 8, color: 'var(--rose-600)' }}>
                        【{currentQuestion.reveal.reading}】
                      </span>
                    )}
                  <span style={{ marginLeft: 8 }}>— {currentQuestion.reveal?.english}</span>
                </div>

                {currentQuestion.reveal?.exampleSentence && (
                  <div className="text-xs mt-2" style={{ color: 'var(--ink-700)', lineHeight: 1.5 }}>
                    <div className="jp">{currentQuestion.reveal.exampleSentence}</div>
                    {currentQuestion.reveal.exampleTranslation && (
                      <div className="muted">{currentQuestion.reveal.exampleTranslation}</div>
                    )}
                  </div>
                )}

                <div className="flex wrap gap-2 mt-3">
                  <VoiceControls
                    voice={voice}
                    text={currentQuestion.reveal?.speakText || currentQuestion.reveal?.word}
                    compact
                    label="Listen"
                  />
                  {requeuedNotice && (
                    <span className="badge badge-amber">Re-queued for review later in this session</span>
                  )}
                  {wordStatusFeedback && (
                    <span className="badge badge-neutral">{wordStatusFeedback}</span>
                  )}
                </div>
              </div>

              <button type="button" className="btn btn-primary" onClick={handleNext}>
                {currentIndex + 1 >= totalQuestions ? 'Finish Session' : 'Next Question'}
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        <p className="text-xs subtle mt-4" style={{ textAlign: 'center' }}>
          Keyboard shortcuts: <strong>1–4</strong> to answer • <strong>Enter</strong> for next • <strong>R</strong> to replay audio
        </p>
      </div>
    </div>
  );
}
