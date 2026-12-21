import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Mic,
  MicOff,
  RotateCcw,
  Turtle,
  Volume2,
  Pause,
  Play,
  Keyboard,
  SkipForward,
  Award,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { useTutorAudio } from '../hooks/useTutorAudio';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { evaluateSpokenAnswer } from '../utils/answerMatcher';
import TutorCompanion from './TutorCompanion';
import ProgressRing from './ProgressRing';

/**
 * Voice-First Interactive Speaking Tutor Engine (100% HIRAGANA + ENGLISH).
 * Auto-speaks every question -> waits for audio to end -> auto-listens via real SpeechRecognition ->
 * reacts with cute animated companion -> gentle retry on 1st miss -> reveals & pronounces on 2nd miss ->
 * auto-advances to next question -> saves progress to MongoDB!
 */
export default function SpeakingPracticeEngine({
  title,
  subtitle,
  practiceType,
  lessonId = null,
  lessonIds = [],
  initialQuestions = [],
  onExit,
  onRestart,
  onGoDaily,
  onRetryDifficult,
  onCompleted,
}) {
  const audio = useTutorAudio();
  const mic = useSpeechRecognition();

  const [queue, setQueue] = useState(initialQuestions);
  const [currentIndex, setCurrentIndex] = useState(0);
  // phase: 'idle' | 'speaking_q' | 'listening' | 'retry_wait' | 'feedback_correct' | 'feedback_wrong' | 'paused' | 'finished'
  const [phase, setPhase] = useState('speaking_q');
  const [paused, setPaused] = useState(false);
  const [attemptNum, setAttemptNum] = useState(1); // 1 or 2 (retry)
  const [lastHeard, setLastHeard] = useState('');
  const [typedAnswer, setTypedAnswer] = useState('');
  const [showTypeInput, setShowTypeInput] = useState(!mic.isSupported);

  const [results, setResults] = useState([]);
  const [missedWordsMap, setMissedWordsMap] = useState(new Map());
  const [masteredIds, setMasteredIds] = useState(new Set());
  const [currentStreak, setCurrentStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [showConfetti, setShowConfetti] = useState(false);
  const [feedbackHeadline, setFeedbackHeadline] = useState('');
  const [companionMsg, setCompanionMsg] = useState('');
  const [companionMood, setCompanionMood] = useState('thinking');
  const [savingFinal, setSavingFinal] = useState(false);
  const [savedFinal, setSavedFinal] = useState(false);
  const [requeuedNotice, setRequeuedNotice] = useState(false);

  const autoTimerRef = useRef(null);
  const activeQuestionRunRef = useRef(0);
  const savedOnceRef = useRef(false);
  const evaluatingRef = useRef(false);

  const currentQ = queue[currentIndex];
  const totalQ = queue.length;
  const correctCount = results.filter((r) => r.isCorrect).length;
  const incorrectCount = results.filter((r) => !r.isCorrect).length;
  const progressPct = totalQ > 0 ? Math.round(((currentIndex + (phase === 'feedback_correct' || phase === 'feedback_wrong' ? 1 : 0)) / totalQ) * 100) : 0;

  const clearAutoTimer = () => {
    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  };

  // Reset when new question list arrives
  useEffect(() => {
    clearAutoTimer();
    audio.stop();
    mic.stopListening();
    setQueue(initialQuestions);
    setCurrentIndex(0);
    setAttemptNum(1);
    setLastHeard('');
    setTypedAnswer('');
    setResults([]);
    setMissedWordsMap(new Map());
    setMasteredIds(new Set());
    setCurrentStreak(0);
    setBestStreak(0);
    setShowConfetti(false);
    setSavedFinal(false);
    setPaused(false);
    setPhase('speaking_q');
    setCompanionMood('thinking');
    setCompanionMsg('Let’s listen together!');
    setRequeuedNotice(false);
    savedOnceRef.current = false;
    evaluatingRef.current = false;
  }, [initialQuestions]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      clearAutoTimer();
      audio.stop();
      mic.stopListening();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const finishSession = useCallback(async (finalResults, finalBestStreak) => {
    clearAutoTimer();
    audio.stop();
    mic.stopListening();
    setPhase('finished');
    setCompanionMood('celebrating');
    setShowConfetti(true);
    setCompanionMsg('You did amazing! 🎉');

    if (savedOnceRef.current) return;
    savedOnceRef.current = true;
    setSavingFinal(true);

    try {
      const c = finalResults.filter((r) => r.isCorrect).length;
      const ic = finalResults.length - c;
      await api.saveQuizResult({
        practiceType,
        lessonId,
        lessonIds,
        totalQuestions: finalResults.length,
        correctAnswers: c,
        incorrectAnswers: ic,
        bestStreak: finalBestStreak,
        questionBreakdown: finalResults,
      });
      setSavedFinal(true);
      if (onCompleted) onCompleted();
    } catch (err) {
      console.error('Failed to save session result:', err);
    } finally {
      setSavingFinal(false);
    }
  }, [audio, mic, practiceType, lessonId, lessonIds, onCompleted]);

  const advanceToNext = useCallback(
    (latestResults = results, latestBest = bestStreak) => {
      clearAutoTimer();
      audio.stop();
      mic.stopListening();
      setShowConfetti(false);
      setRequeuedNotice(false);
      setFeedbackHeadline('');
      setLastHeard('');
      setTypedAnswer('');
      setAttemptNum(1);
      evaluatingRef.current = false;

      if (currentIndex + 1 >= queue.length) {
        finishSession(latestResults, latestBest);
      } else {
        setCurrentIndex((i) => i + 1);
        setPhase('speaking_q');
      }
    },
    [audio, mic, currentIndex, queue.length, finishSession, results, bestStreak]
  );

  const handleEvaluation = useCallback(
    async (candidates) => {
      if (!currentQ || evaluatingRef.current) return;
      if (phase === 'feedback_correct' || phase === 'feedback_wrong' || phase === 'finished') return;

      evaluatingRef.current = true;
      clearAutoTimer();
      mic.stopListening();
      audio.stop();

      const { isCorrect, matchedText } = evaluateSpokenAnswer(candidates, currentQ);
      setLastHeard(matchedText || (Array.isArray(candidates) ? candidates[0] : candidates) || '');

      if (isCorrect) {
        const nextStreak = currentStreak + 1;
        const nextBest = Math.max(bestStreak, nextStreak);
        setCurrentStreak(nextStreak);
        setBestStreak(nextBest);

        const celebrate = nextStreak >= 3;
        setShowConfetti(celebrate);
        setCompanionMood(celebrate ? 'celebrating' : 'correct');
        setFeedbackHeadline('Amazing! You got it! 🎉');
        setCompanionMsg(celebrate ? `${nextStreak} in a row! Superstar! ✨` : 'Amazing! You got it! 🎉');
        setPhase('feedback_correct');

        const updatedResults = [
          ...results,
          { vocabularyId: currentQ.vocabularyId, questionType: currentQ.type, isCorrect: true },
        ];
        setResults(updatedResults);

        try {
          const res = await api.submitAnswer({
            vocabularyId: currentQ.vocabularyId,
            isCorrect: true,
            questionType: currentQ.type,
            mode: 'speaking',
          });
          if (res.data?.progress?.status === 'mastered') {
            setMasteredIds((prev) => new Set([...prev, currentQ.vocabularyId]));
          }
        } catch (err) {
          console.error('Could not persist answer:', err);
        }

        // Play warm praise + Japanese pronunciation, then auto-advance!
        await audio.speakSequence(
          [
            { text: nextStreak >= 3 ? 'Amazing! Great streak!' : 'Amazing! You got it!', lang: 'en-US', rate: 1.0 },
            { text: currentQ.reveal?.speakText || currentQ.speakText, lang: 'ja-JP', rate: 0.85 },
          ],
          { saveAsLast: false }
        );

        if (!paused) {
          autoTimerRef.current = setTimeout(() => {
            advanceToNext(updatedResults, nextBest);
          }, 1100);
        }
        return;
      }

      // WRONG ANSWER — First attempt gives an encouraging RETRY chance without spoiling!
      if (attemptNum === 1) {
        setCompanionMood('wrong');
        setFeedbackHeadline("Almost! Don't give up. Let's try again! 💗");
        setCompanionMsg("Almost! You've got this! 💗");
        setPhase('retry_wait');
        setAttemptNum(2);
        setTypedAnswer('');

        await audio.speakSequence(
          [{ text: "Almost! Don't give up. Let's try again!", lang: 'en-US', rate: 0.96 }],
          { saveAsLast: false }
        );

        evaluatingRef.current = false;
        if (!paused && mic.isSupported && !showTypeInput) {
          setCompanionMood('listening');
          setCompanionMsg('Try speaking again!');
          setPhase('listening');
          mic.startListening({
            lang: currentQ.expectedLang || 'ja-JP',
            onResult: (alts) => handleEvaluation(alts),
            onBlocked: () => setShowTypeInput(true),
          });
        } else {
          setPhase('listening');
        }
        return;
      }

      // WRONG ANSWER — After retry: reveal correct Hiragana answer + pronounce + save + re-queue later!
      setCurrentStreak(0);
      setShowConfetti(false);
      setCompanionMood('wrong');
      setFeedbackHeadline("Almost! Don't give up. Let's remember it for next time! 💗");
      setCompanionMsg('Listen & remember it together! 💗');
      setPhase('feedback_wrong');

      const updatedResults = [
        ...results,
        { vocabularyId: currentQ.vocabularyId, questionType: currentQ.type, isCorrect: false },
      ];
      setResults(updatedResults);

      setMissedWordsMap((prev) => {
        const next = new Map(prev);
        next.set(currentQ.vocabularyId, {
          vocabularyId: currentQ.vocabularyId,
          ...currentQ.reveal,
        });
        return next;
      });

      try {
        const res = await api.submitAnswer({
          vocabularyId: currentQ.vocabularyId,
          isCorrect: false,
          questionType: currentQ.type,
          mode: 'speaking',
          includeFollowUp: !currentQ.isFollowUp,
        });
        const followUp = res.data?.followUpQuestion;
        if (followUp && !currentQ.isFollowUp) {
          const tagged = {
            ...followUp,
            id: `${followUp.id}_fu_${Date.now()}`,
            isFollowUp: true,
            formatLabel: `${followUp.formatLabel} • Retry Later`,
          };
          setQueue((prev) => {
            const copy = prev.slice();
            const insertAt = Math.min(copy.length, currentIndex + 3);
            copy.splice(insertAt, 0, tagged);
            return copy;
          });
          setRequeuedNotice(true);
        }
      } catch (err) {
        console.error('Could not persist incorrect answer:', err);
      }

      // Automatically pronounce the correct answer cleanly
      await audio.speakSequence(
        [
          { text: 'The answer is', lang: 'en-US', rate: 0.96 },
          { text: currentQ.reveal?.speakText || currentQ.speakText, lang: 'ja-JP', rate: 0.78 },
          { text: currentQ.reveal?.english || '', lang: 'en-US', rate: 0.95 },
        ],
        { saveAsLast: false }
      );

      if (!paused) {
        autoTimerRef.current = setTimeout(() => {
          advanceToNext(updatedResults, bestStreak);
        }, 1800);
      }
    },
    [
      currentQ,
      phase,
      attemptNum,
      currentStreak,
      bestStreak,
      results,
      paused,
      mic,
      audio,
      showTypeInput,
      currentIndex,
      advanceToNext,
    ]
  );

  // Ref for stable callback inside startMicForQuestion
  const evalRef = useRef(handleEvaluation);
  useEffect(() => {
    evalRef.current = handleEvaluation;
  }, [handleEvaluation]);

  const startMicForCurrent = useCallback(() => {
    if (!currentQ || paused) return;
    audio.stop();
    setCompanionMood('listening');
    setCompanionMsg(
      currentQ.expectedLang === 'ja-JP'
        ? 'Listening for Japanese (hiragana)...'
        : 'Listening for English meaning...'
    );
    setPhase('listening');

    const started = mic.startListening({
      lang: currentQ.expectedLang || 'ja-JP',
      onResult: (alts) => evalRef.current(alts),
      onBlocked: () => {
        setShowTypeInput(true);
        setCompanionMood('thinking');
        setCompanionMsg('Tap the mic button or type below!');
      },
      onNoSpeech: () => {
        setCompanionMood('thinking');
        setCompanionMsg('Didn’t catch that — tap the mic to try again!');
      },
    });

    if (!started) {
      setShowTypeInput(true);
    }
  }, [currentQ, paused, audio, mic]);

  // Automatic Question Flow: speak question first, THEN wait until finished before opening mic!
  useEffect(() => {
    if (!currentQ || paused || phase !== 'speaking_q') return undefined;

    const runId = ++activeQuestionRunRef.current;
    evaluatingRef.current = false;
    setCompanionMood('thinking');
    setCompanionMsg('Listen to the question...');
    mic.stopListening();

    const segments = currentQ.speechSegments?.length
      ? currentQ.speechSegments
      : [{ text: currentQ.prompt, lang: 'en-US' }];

    const run = async () => {
      await audio.speakSequence(segments, { saveAsLast: true });
      if (activeQuestionRunRef.current !== runId || paused) return;
      if (mic.isSupported) {
        startMicForCurrent();
      } else {
        setShowTypeInput(true);
        setPhase('listening');
        setCompanionMsg('Type your answer below!');
      }
    };

    const t = setTimeout(run, 250);
    return () => clearTimeout(t);
  }, [currentIndex, currentQ, phase, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTogglePause = () => {
    if (paused) {
      setPaused(false);
      if (phase === 'feedback_correct' || phase === 'feedback_wrong') {
        advanceToNext();
      } else {
        setPhase('speaking_q');
      }
    } else {
      setPaused(true);
      clearAutoTimer();
      audio.stop();
      mic.stopListening();
      setCompanionMood('thinking');
      setCompanionMsg('Paused — resume whenever you’re ready!');
    }
  };

  const handleTypedSubmit = (e) => {
    e.preventDefault();
    const val = typedAnswer.trim();
    if (!val) return;
    handleEvaluation([val]);
  };

  /* ==========================================================================
     END-OF-LESSON CELEBRATION REPORT
     ========================================================================== */
  if (phase === 'finished') {
    const score = results.length > 0 ? Math.round((correctCount / results.length) * 100) : 0;
    const missedList = Array.from(missedWordsMap.values());

    return (
      <div className="practice-shell page-enter">
        <div className="practice-card" style={{ textAlign: 'center' }}>
          <TutorCompanion
            mood="celebrating"
            showConfetti
            size={156}
            message={score >= 85 ? 'すばらしい！ You rocked it! 🎉' : score >= 60 ? 'よくできました！ Keep shining! ✨' : 'いい れんしゅう！ Great effort! 💗'}
          />

          <p className="page-kicker mt-3">End-of-Session Report</p>
          <h2 style={{ fontSize: '1.9rem', marginBottom: 4 }}>{title}</h2>
          <p className="muted text-xs mb-5">
            {savingFinal
              ? 'Saving your progress to MongoDB...'
              : savedFinal
              ? 'All progress & word mastery saved to MongoDB automatically.'
              : 'Session complete.'}
          </p>

          <div className="flex justify-center mb-6">
            <ProgressRing percent={score} size={146} stroke={12} label="Accuracy" sublabel={`${correctCount}/${results.length}`} />
          </div>

          <div className="stats-grid" style={{ maxWidth: 640, margin: '0 auto 24px' }}>
            <div className="stat-card" style={{ padding: 14, textAlign: 'center' }}>
              <div className="stat-value" style={{ fontSize: '1.5rem' }}>{results.length}</div>
              <div className="stat-label">Total Questions</div>
            </div>
            <div className="stat-card" style={{ padding: 14, textAlign: 'center' }}>
              <div className="stat-value" style={{ fontSize: '1.5rem', color: 'var(--matcha-ink)' }}>{correctCount}</div>
              <div className="stat-label">Correct</div>
            </div>
            <div className="stat-card" style={{ padding: 14, textAlign: 'center' }}>
              <div className="stat-value" style={{ fontSize: '1.5rem', color: 'var(--plum-ink)' }}>{incorrectCount}</div>
              <div className="stat-label">Incorrect</div>
            </div>
            <div className="stat-card" style={{ padding: 14, textAlign: 'center' }}>
              <div className="stat-value" style={{ fontSize: '1.5rem', color: 'var(--rose-600)' }}>{bestStreak}</div>
              <div className="stat-label">Best Streak</div>
            </div>
            <div className="stat-card" style={{ padding: 14, textAlign: 'center' }}>
              <div className="stat-value" style={{ fontSize: '1.5rem', color: 'var(--matcha-ink)' }}>{masteredIds.size}</div>
              <div className="stat-label">Words Mastered</div>
            </div>
            <div className="stat-card" style={{ padding: 14, textAlign: 'center' }}>
              <div className="stat-value" style={{ fontSize: '1.5rem', color: 'var(--amber-ink)' }}>{missedList.length}</div>
              <div className="stat-label">Need Practice</div>
            </div>
          </div>

          {missedList.length > 0 && (
            <div className="card mb-5" style={{ textAlign: 'left', background: 'var(--cream-bg)', boxShadow: 'none' }}>
              <h4 className="mb-3" style={{ fontSize: '0.96rem' }}>
                Words needing more practice ({missedList.length})
              </h4>
              <div className="flex-col gap-2">
                {missedList.map((w) => (
                  <div
                    key={w.vocabularyId}
                    className="flex items-center justify-between wrap gap-2"
                    style={{
                      padding: '10px 14px',
                      background: 'var(--surface)',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <span className="jp" style={{ fontWeight: 700, fontSize: '1.18rem', marginRight: 10 }}>
                        {w.hiragana || w.word}
                      </span>
                      <span className="text-sm muted">{w.english}</span>
                    </div>
                    <button
                      type="button"
                      className="voice-chip"
                      onClick={() => audio.speakJapanese(w.speakText || w.hiragana, 0.8)}
                    >
                      <Volume2 size={14} />
                      Hear
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex wrap justify-center gap-3">
            {missedList.length > 0 && onRetryDifficult && (
              <button
                type="button"
                className="btn btn-secondary btn-lg"
                onClick={() => onRetryDifficult(missedList.map((w) => w.vocabularyId))}
              >
                <RotateCcw size={17} />
                Retry Difficult Words
              </button>
            )}
            {onGoDaily && (
              <button type="button" className="btn btn-matcha btn-lg" onClick={onGoDaily}>
                <Sparkles size={17} />
                Go to Daily Practice
              </button>
            )}
            {onRestart && (
              <button type="button" className="btn btn-outline btn-lg" onClick={onRestart}>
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

  if (!currentQ) return null;

  const isFeedback = phase === 'feedback_correct' || phase === 'feedback_wrong';
  const expectedJa = currentQ.expectedLang === 'ja-JP';

  return (
    <div className="practice-shell page-enter">
      {/* Header Row */}
      <div className="flex items-center justify-between wrap gap-3 mb-3">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            clearAutoTimer();
            audio.stop();
            mic.stopListening();
            onExit();
          }}
        >
          <ArrowLeft size={16} />
          Exit Practice
        </button>

        <div className="flex wrap items-center gap-2 text-sm">
          <span className="badge badge-matcha">✓ {correctCount}</span>
          <span className="badge badge-plum">✕ {incorrectCount}</span>
          <span className="badge badge-amber">🔥 {currentStreak} streak</span>
          <span className="muted" style={{ fontWeight: 700, marginLeft: 4 }}>
            {currentIndex + 1} / {totalQ}
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="progress-track mb-5" style={{ height: 10 }}>
        <div className="progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      {/* Main Tutor Card */}
      <div className="practice-card">
        <div className="flex items-center justify-between wrap gap-2 mb-4">
          <div>
            <span className="text-xs muted" style={{ fontWeight: 700 }}>{title}</span>
            {subtitle && <span className="text-xs subtle"> • {subtitle}</span>}
          </div>
          <div className="flex items-center gap-2">
            <span className="badge badge-rose">
              {expectedJa ? 'Speak Japanese' : 'Speak English'}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleTogglePause}
              title={paused ? 'Resume auto-flow' : 'Pause auto-flow'}
            >
              {paused ? <Play size={15} /> : <Pause size={15} />}
              <span>{paused ? 'Resume' : 'Pause'}</span>
            </button>
          </div>
        </div>

        {/* Companion + Question Stage */}
        <div className="tutor-stage-grid">
          <TutorCompanion
            mood={companionMood}
            message={companionMsg}
            showConfetti={showConfetti}
            size={148}
          />

          <div className="flex-col gap-4">
            <div className="question-stage" style={{ margin: 0, padding: '24px 22px' }}>
              <p className="muted text-sm mb-2" style={{ fontWeight: 600 }}>
                {currentQ.prompt}
              </p>

              <div className={expectedJa ? '' : 'hiragana-hero-word'} style={expectedJa ? { fontSize: 'clamp(1.6rem, 3.4vw, 2.2rem)', fontWeight: 700, color: 'var(--ink-900)' } : undefined}>
                {currentQ.displayText}
              </div>

              <div className="flex justify-center wrap gap-2 mt-4">
                <button
                  type="button"
                  className="voice-chip"
                  onClick={() => audio.replayLast()}
                  title="Replay question audio"
                >
                  <RotateCcw size={14} />
                  Replay
                </button>
                <button
                  type="button"
                  className="voice-chip"
                  onClick={() =>
                    audio.speakJapanese(currentQ.speakText, 0.6, { saveAsLast: false })
                  }
                  title="Play Japanese word slowly"
                >
                  <Turtle size={14} />
                  Slow
                </button>
              </div>
            </div>

            {/* Active Listening / Feedback Area */}
            {!isFeedback ? (
              <div className="flex-col items-center gap-3">
                {/* Real Microphone Button */}
                {mic.isSupported && (
                  <div className="flex-col items-center gap-2">
                    <button
                      type="button"
                      className={`mic-ring-btn ${mic.isListening ? 'listening' : ''}`}
                      onClick={() => {
                        if (mic.isListening) {
                          mic.stopListening();
                          setCompanionMood('thinking');
                          setCompanionMsg('Tap to speak again');
                        } else {
                          startMicForCurrent();
                        }
                      }}
                      aria-label={mic.isListening ? 'Stop microphone' : 'Tap to speak answer'}
                    >
                      {mic.isListening ? <Mic size={32} /> : <MicOff size={28} />}
                    </button>

                    <div className="status-pill-row text-xs">
                      {mic.isListening ? (
                        <span className="badge badge-rose">● Microphone Listening ({expectedJa ? 'ja-JP' : 'en-US'})</span>
                      ) : (
                        <span className="badge badge-neutral">
                          {audio.isSpeaking ? 'Speaking question...' : 'Tap microphone to speak'}
                        </span>
                      )}
                      {attemptNum === 2 && (
                        <span className="badge badge-amber">Retry attempt 2 of 2</span>
                      )}
                    </div>
                  </div>
                )}

                {/* Gentle retry encouragement before reveal */}
                {attemptNum === 2 && feedbackHeadline && (
                  <div
                    className="feedback-panel wrong"
                    style={{ margin: 0, width: '100%', textAlign: 'center', padding: '12px 16px' }}
                  >
                    <strong>{feedbackHeadline}</strong>
                    {lastHeard && (
                      <div className="text-xs mt-1 muted">I heard: “{lastHeard}”</div>
                    )}
                  </div>
                )}

                {/* Live Interim Transcript */}
                {(mic.interimTranscript || mic.isListening) && (
                  <div className="live-transcript-box w-full jp">
                    {mic.interimTranscript || (expectedJa ? 'Speak in Japanese...' : 'Speak in English...')}
                  </div>
                )}

                {/* Mic / Browser Error Notice */}
                {(mic.error || audio.error) && (
                  <div className="voice-notice text-xs w-full">
                    <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{mic.error || audio.error}</span>
                  </div>
                )}

                {/* Typing Fallback Toggle + Input */}
                <div className="w-full">
                  {!showTypeInput && mic.isSupported ? (
                    <div className="flex justify-center gap-3">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setShowTypeInput(true)}
                      >
                        <Keyboard size={14} />
                        Type answer instead
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleEvaluation([''])}
                      >
                        <SkipForward size={14} />
                        Skip
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleTypedSubmit} className="flex gap-2 mt-1">
                      <input
                        type="text"
                        className="input jp"
                        placeholder={
                          expectedJa
                            ? 'Type hiragana answer (e.g. みず)...'
                            : 'Type English meaning...'
                        }
                        value={typedAnswer}
                        onChange={(e) => setTypedAnswer(e.target.value)}
                        autoFocus={!mic.isSupported}
                      />
                      <button type="submit" className="btn btn-primary" disabled={!typedAnswer.trim()}>
                        Check
                      </button>
                    </form>
                  )}
                  {!mic.isSupported && (
                    <p className="text-xs subtle mt-1" style={{ textAlign: 'center' }}>
                      Live speech recognition isn’t available in this browser (try Chrome or Edge). Typing works fully!
                    </p>
                  )}
                </div>
              </div>
            ) : (
              /* Feedback Panel (Correct or Final Wrong Reveal) */
              <div
                className={`feedback-panel ${phase === 'feedback_correct' ? 'correct' : 'wrong'}`}
                style={{ margin: 0 }}
              >
                <div className="flex items-start justify-between wrap gap-3">
                  <div>
                    <div className="flex items-center gap-2" style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                      {phase === 'feedback_correct' ? <CheckCircle2 size={20} /> : <Award size={20} />}
                      <span>{feedbackHeadline}</span>
                    </div>

                    {lastHeard && (
                      <div className="text-xs mt-1" style={{ color: 'var(--ink-700)' }}>
                        You answered: <strong className="jp">“{lastHeard}”</strong>
                      </div>
                    )}

                    <div className="mt-2" style={{ color: 'var(--ink-900)' }}>
                      <strong className="jp" style={{ fontSize: '1.45rem', marginRight: 10 }}>
                        {currentQ.reveal?.hiragana}
                      </strong>
                      <span style={{ fontWeight: 600 }}>— {currentQ.reveal?.english}</span>
                    </div>

                    {currentQ.reveal?.exampleSentence && (
                      <div className="text-xs mt-2" style={{ color: 'var(--ink-700)' }}>
                        <div className="jp">{currentQ.reveal.exampleSentence}</div>
                        <div className="muted">{currentQ.reveal.exampleTranslation}</div>
                      </div>
                    )}

                    <div className="flex wrap gap-2 mt-3">
                      <button
                        type="button"
                        className="voice-chip"
                        onClick={() => audio.speakJapanese(currentQ.reveal?.speakText, 0.8)}
                      >
                        <Volume2 size={14} />
                        Listen
                      </button>
                      {requeuedNotice && (
                        <span className="badge badge-amber">Scheduled again later in this session</span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => advanceToNext()}
                  >
                    {currentIndex + 1 >= totalQ ? 'See Report' : 'Next'}
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
