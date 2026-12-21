import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Mic,
  MicOff,
  RotateCcw,
  Turtle,
  Volume2,
  PlayCircle,
  Keyboard,
  Award,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Headphones,
  Trophy,
  Star,
} from 'lucide-react';
import { api } from '../services/api';
import { useTutorAudio } from '../hooks/useTutorAudio';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { evaluateSpokenAnswer } from '../utils/answerMatcher';
import TutorCompanion from './TutorCompanion';
import MatchingPairsActivity from './MatchingPairsActivity';
import FillHiraganaActivity from './FillHiraganaActivity';
import ProgressRing from './ProgressRing';

/**
 * Complete Duolingo-style Progressive Micro-Lesson Player (100% HIRAGANA + ENGLISH).
 * Flow: Learn 3 words (auto-voice) -> Immediately practise those 3 words (+ occasional review)
 * with mixed activities (Matching Pairs, Speaking EN<->JP, Listening, Missing Hiragana, MCQ)
 * -> Small success screen -> Next 3 words -> Checkpoint every 3 groups -> Final Test!
 */
export default function ProgressiveLessonPlayer({
  lessonId,
  lessonTitle,
  initialSession, // from getGroupSession / getCheckpointSession / getFinalTestSession
  initialRoadmap,
  onStartNextGroup,
  onStartCheckpoint,
  onStartFinalTest,
  onGoDaily,
  onExit,
}) {
  const audio = useTutorAudio();
  const mic = useSpeechRecognition();

  const isGroupSession = initialSession.sessionType === 'group';
  const [stage, setStage] = useState(isGroupSession ? 'intro' : 'practice'); // 'intro' | 'practice' | 'complete'
  const [introIdx, setIntroIdx] = useState(0);
  const [actIdx, setActIdx] = useState(0);
  const [roadmap, setRoadmap] = useState(initialRoadmap);

  const [companionMood, setCompanionMood] = useState('thinking');
  const [companionMsg, setCompanionMsg] = useState('Let’s learn step by step!');
  const [showConfetti, setShowConfetti] = useState(false);

  // Activity state (for speaking / MCQ / listening)
  const [choiceSelectedId, setChoiceSelectedId] = useState(null);
  const [choiceAnswered, setChoiceAnswered] = useState(false);
  const [speakPhase, setSpeakPhase] = useState('speaking_q'); // 'speaking_q' | 'listening' | 'feedback_ok' | 'feedback_wrong'
  const [attemptNum, setAttemptNum] = useState(1);
  const [lastHeard, setLastHeard] = useState('');
  const [typedAnswer, setTypedAnswer] = useState('');
  const [showTypeInput, setShowTypeInput] = useState(!mic.isSupported);

  // Session scoring
  const [correctCount, setCorrectCount] = useState(0);
  const [incorrectCount, setIncorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [savingComplete, setSavingComplete] = useState(false);

  const autoTimerRef = useRef(null);
  const introSpokenRef = useRef(-1);
  const actSpokenRef = useRef('');
  const evalLockRef = useRef(false);
  const completedOnceRef = useRef(false);

  const introWords = initialSession.introWords || [];
  const activities = initialSession.activities || [];
  const currentIntro = introWords[introIdx];
  const currentAct = activities[actIdx];

  const totalWordsInLesson = roadmap?.totalWords || initialSession.totalWordsInLesson || 0;
  const wordsCompletedBefore = roadmap?.wordsCompleted || 0;

  const clearTimer = () => {
    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  };

  // Reset cleanly whenever a new group/checkpoint/final session starts
  useEffect(() => {
    clearTimer();
    audio.stop();
    mic.stopListening();
    setStage(initialSession.sessionType === 'group' ? 'intro' : 'practice');
    setIntroIdx(0);
    setActIdx(0);
    setCompanionMood('thinking');
    setCompanionMsg(initialSession.sessionType === 'group' ? '3 new words — let’s go!' : 'Time for a mixed review!');
    setShowConfetti(false);
    setChoiceSelectedId(null);
    setChoiceAnswered(false);
    setSpeakPhase('speaking_q');
    setAttemptNum(1);
    setLastHeard('');
    setTypedAnswer('');
    setCorrectCount(0);
    setIncorrectCount(0);
    setStreak(0);
    setBestStreak(0);
    introSpokenRef.current = -1;
    actSpokenRef.current = '';
    evalLockRef.current = false;
    completedOnceRef.current = false;
  }, [initialSession]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setRoadmap(initialRoadmap);
  }, [initialRoadmap]);

  useEffect(() => {
    return () => {
      clearTimer();
      audio.stop();
      mic.stopListening();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist individual answer to MongoDB LearningProgress
  const persistAnswer = useCallback(async (vocabId, isCorrect, qType) => {
    if (!vocabId || vocabId === 'match_board') return;
    try {
      await api.submitAnswer({
        vocabularyId: vocabId,
        isCorrect,
        questionType: qType,
        includeFollowUp: false,
      });
    } catch {
      // ignore non-blocking progress sync errors
    }
  }, []);

  const recordOutcome = useCallback(
    (isCorrect) => {
      if (isCorrect) {
        setCorrectCount((c) => c + 1);
        setStreak((s) => {
          const next = s + 1;
          setBestStreak((b) => Math.max(b, next));
          if (next >= 3) setShowConfetti(true);
          return next;
        });
      } else {
        setIncorrectCount((c) => c + 1);
        setStreak(0);
        setShowConfetti(false);
      }
    },
    []
  );

  // Auto-pronounce each of the 3 intro words when shown
  useEffect(() => {
    if (stage !== 'intro' || !currentIntro) return undefined;
    if (introSpokenRef.current === introIdx) return undefined;
    introSpokenRef.current = introIdx;

    const t = setTimeout(async () => {
      setCompanionMood('listening');
      setCompanionMsg('Listen & repeat!');
      await audio.speakSequence(
        [
          { text: currentIntro.english, lang: 'en-US', rate: 0.96 },
          { text: currentIntro.speakText || currentIntro.hiragana, lang: 'ja-JP', rate: 0.85 },
        ],
        { saveAsLast: true }
      );
      setCompanionMood('thinking');
      setCompanionMsg('Got it? Tap Next when ready!');
    }, 240);

    return () => clearTimeout(t);
  }, [stage, introIdx, currentIntro, audio]);

  const finishWholeSession = useCallback(async () => {
    clearTimer();
    audio.stop();
    mic.stopListening();
    setStage('complete');
    setCompanionMood('celebrating');
    setShowConfetti(true);
    setCompanionMsg(
      initialSession.sessionType === 'final'
        ? 'Lesson Complete! You’re a star! 🏆'
        : 'Awesome job finishing this group! 🎉'
    );

    if (completedOnceRef.current) return;
    completedOnceRef.current = true;
    setSavingComplete(true);

    try {
      const statsPayload = {
        totalQuestions: correctCount + incorrectCount,
        correctAnswers: correctCount,
        bestStreak,
      };
      let res;
      if (initialSession.sessionType === 'group') {
        res = await api.completeGroup(lessonId, initialSession.groupIndex, statsPayload);
      } else if (initialSession.sessionType === 'checkpoint') {
        res = await api.completeCheckpoint(lessonId, initialSession.upToGroupIndex, statsPayload);
      } else {
        res = await api.completeFinalTest(lessonId, statsPayload);
      }
      if (res?.data?.roadmap) setRoadmap(res.data.roadmap);
    } catch (err) {
      console.error('Failed to persist group completion:', err);
    } finally {
      setSavingComplete(false);
    }
  }, [audio, mic, initialSession, lessonId, correctCount, incorrectCount, bestStreak]);

  const goNextActivity = useCallback(() => {
    clearTimer();
    audio.stop();
    mic.stopListening();
    setShowConfetti(false);
    setChoiceSelectedId(null);
    setChoiceAnswered(false);
    setSpeakPhase('speaking_q');
    setAttemptNum(1);
    setLastHeard('');
    setTypedAnswer('');
    evalLockRef.current = false;

    if (actIdx + 1 >= activities.length) {
      finishWholeSession();
    } else {
      setActIdx((i) => i + 1);
    }
  }, [audio, mic, actIdx, activities.length, finishWholeSession]);

  // Evaluate spoken or typed answer for speaking activities
  const handleSpeakEvaluate = useCallback(
    async (candidates) => {
      if (!currentAct || evalLockRef.current) return;
      evalLockRef.current = true;
      clearTimer();
      mic.stopListening();
      audio.stop();

      const { isCorrect, matchedText } = evaluateSpokenAnswer(candidates, currentAct);
      setLastHeard(matchedText || (Array.isArray(candidates) ? candidates[0] : candidates) || '');

      if (isCorrect) {
        recordOutcome(true);
        setSpeakPhase('feedback_ok');
        setCompanionMood(streak + 1 >= 3 ? 'celebrating' : 'correct');
        setCompanionMsg('Amazing! You got it! 🎉');
        persistAnswer(currentAct.vocabularyId, true, currentAct.type);

        await audio.speakSequence(
          [
            { text: 'Amazing! You got it!', lang: 'en-US', rate: 1.0 },
            { text: currentAct.reveal?.speakText || currentAct.speakText, lang: 'ja-JP', rate: 0.85 },
          ],
          { saveAsLast: false }
        );
        autoTimerRef.current = setTimeout(goNextActivity, 950);
        return;
      }

      if (attemptNum === 1) {
        setSpeakPhase('listening');
        setAttemptNum(2);
        setTypedAnswer('');
        setCompanionMood('wrong');
        setCompanionMsg("Almost! Don't give up. Try again! 💗");
        await audio.speakEnglish("Almost! Don't give up. Let's try again!", 0.96, { saveAsLast: false });
        evalLockRef.current = false;
        if (mic.isSupported && !showTypeInput) {
          setCompanionMood('listening');
          mic.startListening({
            lang: currentAct.expectedLang || 'ja-JP',
            onResult: (alts) => handleSpeakEvaluate(alts),
            onBlocked: () => setShowTypeInput(true),
          });
        }
        return;
      }

      // Final wrong reveal
      recordOutcome(false);
      setSpeakPhase('feedback_wrong');
      setCompanionMood('wrong');
      setCompanionMsg('Listen & remember it! 💗');
      persistAnswer(currentAct.vocabularyId, false, currentAct.type);

      await audio.speakSequence(
        [
          { text: 'The answer is', lang: 'en-US', rate: 0.95 },
          { text: currentAct.reveal?.speakText || currentAct.speakText, lang: 'ja-JP', rate: 0.78 },
          { text: currentAct.reveal?.english || '', lang: 'en-US', rate: 0.95 },
        ],
        { saveAsLast: false }
      );
      autoTimerRef.current = setTimeout(goNextActivity, 1500);
    },
    [currentAct, attemptNum, streak, mic, audio, showTypeInput, recordOutcome, persistAnswer, goNextActivity]
  );

  const speakEvalRef = useRef(handleSpeakEvaluate);
  useEffect(() => {
    speakEvalRef.current = handleSpeakEvaluate;
  }, [handleSpeakEvaluate]);

  const startMicNow = useCallback(() => {
    if (!currentAct) return;
    audio.stop();
    setCompanionMood('listening');
    setCompanionMsg(currentAct.expectedLang === 'ja-JP' ? 'Listening for Japanese...' : 'Listening for English...');
    setSpeakPhase('listening');
    const ok = mic.startListening({
      lang: currentAct.expectedLang || 'ja-JP',
      onResult: (alts) => speakEvalRef.current(alts),
      onBlocked: () => setShowTypeInput(true),
      onNoSpeech: () => setCompanionMood('thinking'),
    });
    if (!ok) setShowTypeInput(true);
  }, [currentAct, audio, mic]);

  // Auto-play audio when each practice activity loads
  useEffect(() => {
    if (stage !== 'practice' || !currentAct) return undefined;
    if (actSpokenRef.current === currentAct.id) return undefined;
    actSpokenRef.current = currentAct.id;

    const isSpeakingType = currentAct.type === 'en_to_jp_speak' || currentAct.type === 'jp_to_en_speak';
    if (currentAct.type === 'matching_pairs') {
      return undefined;
    }

    const t = setTimeout(async () => {
      if (isSpeakingType) {
        setCompanionMood('thinking');
        setCompanionMsg('Listen to the question...');
        setSpeakPhase('speaking_q');
      } else if (currentAct.type === 'listen_identify') {
        setCompanionMood('listening');
        setCompanionMsg('Listen carefully!');
      } else {
        setCompanionMood('thinking');
      }

      if (currentAct.speechSegments?.length) {
        await audio.speakSequence(currentAct.speechSegments, { saveAsLast: true });
      }

      if (isSpeakingType && actSpokenRef.current === currentAct.id) {
        if (mic.isSupported) startMicNow();
        else {
          setShowTypeInput(true);
          setSpeakPhase('listening');
        }
      }
    }, 240);

    return () => clearTimeout(t);
  }, [stage, currentAct]); // eslint-disable-line react-hooks/exhaustive-deps

  // Handle Multiple Choice & Listen-Identify answer taps
  const handleChoiceTap = async (opt) => {
    if (choiceAnswered || !currentAct) return;
    setChoiceSelectedId(opt.id);
    setChoiceAnswered(true);
    const ok = Boolean(opt.isCorrect);
    recordOutcome(ok);
    persistAnswer(currentAct.vocabularyId, ok, currentAct.type);

    if (ok) {
      setCompanionMood(streak + 1 >= 3 ? 'celebrating' : 'correct');
      setCompanionMsg('Amazing! You got it! 🎉');
      await audio.speakJapanese(currentAct.reveal?.speakText || currentAct.speakText, 0.85, { saveAsLast: false });
      autoTimerRef.current = setTimeout(goNextActivity, 950);
    } else {
      setCompanionMood('wrong');
      setCompanionMsg("Almost! Listen & remember it! 💗");
      await audio.speakSequence(
        [
          { text: currentAct.reveal?.speakText || currentAct.speakText, lang: 'ja-JP', rate: 0.78 },
          { text: currentAct.reveal?.english || '', lang: 'en-US', rate: 0.95 },
        ],
        { saveAsLast: false }
      );
      autoTimerRef.current = setTimeout(goNextActivity, 1450);
    }
  };

  /* Dual Progress Computation */
  const currentGroupProgressPct =
    stage === 'intro'
      ? Math.round(((introIdx + 1) / Math.max(1, introWords.length)) * 100)
      : stage === 'complete'
      ? 100
      : Math.round(((actIdx + 1) / Math.max(1, activities.length)) * 100);

  const displayWordsDone =
    stage === 'complete'
      ? roadmap?.wordsCompleted || wordsCompletedBefore
      : wordsCompletedBefore;
  const lessonProgressPct =
    totalWordsInLesson > 0 ? Math.round((displayWordsDone / totalWordsInLesson) * 100) : 0;

  /* ==========================================================================
     STAGE 3: SMALL GROUP / CHECKPOINT / FINAL COMPLETION SCREEN
     ========================================================================== */
  if (stage === 'complete') {
    const total = correctCount + incorrectCount;
    const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 100;
    const isFinal = initialSession.sessionType === 'final';
    const isCheckpoint = initialSession.sessionType === 'checkpoint';
    const nextGroupIdx = isGroupSession ? initialSession.groupIndex + 1 : (initialSession.upToGroupIndex ?? 0) + 1;
    const hasNextGroup = roadmap && nextGroupIdx < roadmap.totalGroups;

    return (
      <div className="practice-shell page-enter">
        <div className="practice-card" style={{ textAlign: 'center' }}>
          <TutorCompanion
            mood="celebrating"
            showConfetti
            size={150}
            message={
              isFinal
                ? 'すばらしい！ Lesson complete! 🏆'
                : isCheckpoint
                ? 'Checkpoint cleared! ✨'
                : `Group ${initialSession.groupNumber} complete! 🎉`
            }
          />

          <p className="page-kicker mt-3">
            {isFinal ? 'Final Lesson Test Complete' : isCheckpoint ? 'Mixed Revision Checkpoint Complete' : `Group ${initialSession.groupNumber} of ${initialSession.totalGroups} Complete`}
          </p>
          <h2 style={{ fontSize: '1.8rem', marginBottom: 6 }}>
            {isFinal ? 'You finished the entire lesson!' : isCheckpoint ? 'Great memory check!' : 'Nice work! Ready for the next 3 words?'}
          </h2>

          <p className="text-xs muted mb-5">
            {savingComplete
              ? 'Saving your progress to MongoDB...'
              : `Lesson progress saved: ${displayWordsDone} / ${totalWordsInLesson} words (${lessonProgressPct}%)`}
          </p>

          <div className="flex justify-center mb-6">
            <ProgressRing
              percent={accuracy}
              size={140}
              stroke={12}
              label="Accuracy"
              sublabel={`${correctCount}/${total}`}
            />
          </div>

          <div className="stats-grid" style={{ maxWidth: 520, margin: '0 auto 22px' }}>
            <div className="stat-card" style={{ padding: 14, textAlign: 'center' }}>
              <div className="stat-value" style={{ fontSize: '1.45rem', color: 'var(--matcha-ink)' }}>{correctCount}</div>
              <div className="stat-label">Correct</div>
            </div>
            <div className="stat-card" style={{ padding: 14, textAlign: 'center' }}>
              <div className="stat-value" style={{ fontSize: '1.45rem', color: 'var(--rose-600)' }}>{bestStreak}</div>
              <div className="stat-label">Best Streak</div>
            </div>
            <div className="stat-card" style={{ padding: 14, textAlign: 'center' }}>
              <div className="stat-value" style={{ fontSize: '1.45rem' }}>{displayWordsDone}/{totalWordsInLesson}</div>
              <div className="stat-label">Lesson Words</div>
            </div>
          </div>

          {isGroupSession && introWords.length > 0 && (
            <div className="flex wrap justify-center gap-2 mb-6">
              {introWords.map((w) => (
                <span key={w._id} className="badge badge-matcha" style={{ padding: '6px 14px', fontSize: '0.88rem' }}>
                  <CheckCircle2 size={14} />
                  <span className="jp" style={{ fontWeight: 700 }}>{w.hiragana}</span>
                  <span>— {w.english}</span>
                </span>
              ))}
            </div>
          )}

          <div className="flex wrap justify-center gap-3">
            {isGroupSession && initialSession.hasCheckpointAfter && (
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => onStartCheckpoint(initialSession.groupIndex)}
              >
                <Star size={18} />
                Start Mixed Revision Checkpoint
              </button>
            )}

            {((isGroupSession && !initialSession.hasCheckpointAfter && hasNextGroup) ||
              (isCheckpoint && hasNextGroup)) && (
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => onStartNextGroup(nextGroupIdx)}
              >
                Learn Next 3 Words (Group {nextGroupIdx + 1})
                <ArrowRight size={18} />
              </button>
            )}

            {isGroupSession && initialSession.isFinalGroup && (
              <button type="button" className="btn btn-primary btn-lg" onClick={onStartFinalTest}>
                <Trophy size={18} />
                Take Final Test (All {totalWordsInLesson} Words)
              </button>
            )}

            {isFinal && onGoDaily && (
              <button type="button" className="btn btn-primary btn-lg" onClick={onGoDaily}>
                <Sparkles size={18} />
                Go to Daily Practice
              </button>
            )}

            <button type="button" className="btn btn-outline btn-lg" onClick={() => onExit(roadmap)}>
              Back to Lesson Path
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ==========================================================================
     DUAL PROGRESS HEADER (Shown during Intro & Practice!)
     ========================================================================== */
  const DualProgressHeader = (
    <div className="dual-progress-grid">
      <div className="card" style={{ padding: '12px 16px', boxShadow: 'none' }}>
        <div className="flex justify-between text-xs muted mb-1">
          <strong>
            {isGroupSession
              ? `Group ${initialSession.groupNumber} • ${stage === 'intro' ? `Learn ${introIdx + 1}/${introWords.length}` : `Activity ${actIdx + 1}/${activities.length}`}`
              : `${initialSession.sessionType === 'final' ? 'Final Test' : 'Checkpoint'} • ${actIdx + 1}/${activities.length}`}
          </strong>
          <span>{currentGroupProgressPct}%</span>
        </div>
        <div className="progress-track" style={{ height: 8 }}>
          <div className="progress-fill" style={{ width: `${currentGroupProgressPct}%` }} />
        </div>
      </div>

      <div className="card" style={{ padding: '12px 16px', boxShadow: 'none' }}>
        <div className="flex justify-between text-xs muted mb-1">
          <strong>Entire Lesson Progress</strong>
          <span>{displayWordsDone} / {totalWordsInLesson} words</span>
        </div>
        <div className="progress-track" style={{ height: 8 }}>
          <div className="progress-fill matcha" style={{ width: `${lessonProgressPct}%` }} />
        </div>
      </div>
    </div>
  );

  /* ==========================================================================
     STAGE 1: LEARN ONLY 3 NEW WORDS (Intro Mode)
     ========================================================================== */
  if (stage === 'intro' && currentIntro) {
    const isLastIntro = introIdx + 1 >= introWords.length;
    return (
      <div className="practice-shell page-enter">
        <div className="flex items-center justify-between wrap gap-3 mb-3">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { audio.stop(); onExit(roadmap); }}>
            <ArrowLeft size={16} />
            Lesson Path
          </button>
          <span className="badge badge-rose">
            Group {initialSession.groupNumber} of {initialSession.totalGroups} ({initialSession.wordRangeLabel}) • Hiragana Only
          </span>
        </div>

        {DualProgressHeader}

        <div className="practice-card">
          <div className="tutor-stage-grid">
            <TutorCompanion mood={companionMood} message={companionMsg} size={138} />

            <div className="flex-col gap-4">
              <div className="question-stage" style={{ margin: 0, textAlign: 'left', padding: '22px 24px' }}>
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase muted" style={{ fontWeight: 700, letterSpacing: '0.08em' }}>
                    New Word {introIdx + 1} of {introWords.length}
                  </span>
                  <span className="badge badge-neutral">100% Hiragana</span>
                </div>

                <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--rose-600)', marginTop: 10 }}>
                  {currentIntro.english}
                </div>

                <div className="hiragana-hero-word mt-2">{currentIntro.hiragana}</div>

                <div className="flex wrap gap-2 mt-4">
                  <button
                    type="button"
                    className="voice-chip"
                    onClick={() => audio.speakJapanese(currentIntro.speakText || currentIntro.hiragana, 0.85)}
                  >
                    <Volume2 size={14} />
                    Replay
                  </button>
                  <button
                    type="button"
                    className="voice-chip"
                    onClick={() => audio.speakJapanese(currentIntro.speakText || currentIntro.hiragana, 0.6)}
                  >
                    <Turtle size={14} />
                    Slow
                  </button>
                </div>
              </div>

              <div style={{ background: 'var(--cream-bg)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: '12px 15px' }}>
                <p className="text-sm" style={{ color: 'var(--ink-700)', lineHeight: 1.5 }}>
                  {currentIntro.simpleExplanation}
                </p>
              </div>

              {currentIntro.exampleSentence && (
                <div className="vocab-sentence" style={{ padding: '12px 15px' }}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="vocab-sentence-jp">{currentIntro.exampleSentence}</div>
                      <div className="vocab-sentence-en">{currentIntro.exampleTranslation}</div>
                    </div>
                    <button
                      type="button"
                      className="voice-chip"
                      onClick={() => audio.speakJapanese(currentIntro.exampleSentence, 0.85)}
                    >
                      <Volume2 size={13} />
                    </button>
                  </div>
                </div>
              )}

              {audio.error && <div className="voice-notice text-xs">{audio.error}</div>}
            </div>
          </div>

          <div className="flex items-center justify-between wrap gap-3 mt-6 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
            <button
              type="button"
              className="btn btn-outline"
              disabled={introIdx === 0}
              onClick={() => {
                audio.stop();
                introSpokenRef.current = -1;
                setIntroIdx((i) => Math.max(0, i - 1));
              }}
            >
              <ArrowLeft size={16} />
              Back
            </button>

            {isLastIntro ? (
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => {
                  audio.stop();
                  actSpokenRef.current = '';
                  setStage('practice');
                }}
              >
                <PlayCircle size={19} />
                Start Practice ({introWords.length} Words)!
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => {
                  audio.stop();
                  introSpokenRef.current = -1;
                  setIntroIdx((i) => i + 1);
                }}
              >
                Next Word ({introIdx + 2}/{introWords.length})
                <ArrowRight size={17} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ==========================================================================
     STAGE 2: INTERACTIVE MIXED PRACTICE FOR THE GROUP
     ========================================================================== */
  if (!currentAct) return null;

  const isSpeaking = currentAct.type === 'en_to_jp_speak' || currentAct.type === 'jp_to_en_speak';
  const isChoice =
    currentAct.type === 'multiple_choice_en' ||
    currentAct.type === 'multiple_choice_jp' ||
    currentAct.type === 'listen_identify';
  const isFeedbackSpeak = speakPhase === 'feedback_ok' || speakPhase === 'feedback_wrong';
  const expectedJa = currentAct.expectedLang === 'ja-JP';

  return (
    <div className="practice-shell page-enter">
      <div className="flex items-center justify-between wrap gap-3 mb-3">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            clearTimer();
            audio.stop();
            mic.stopListening();
            onExit(roadmap);
          }}
        >
          <ArrowLeft size={16} />
          Lesson Path
        </button>

        <div className="flex wrap items-center gap-2 text-sm">
          <span className="badge badge-matcha">✓ {correctCount}</span>
          <span className="badge badge-plum">✕ {incorrectCount}</span>
          <span className="badge badge-amber">🔥 {streak}</span>
        </div>
      </div>

      {DualProgressHeader}

      <div className="practice-card">
        <div className="flex items-center justify-between wrap gap-2 mb-4">
          <span className="text-xs muted" style={{ fontWeight: 700 }}>
            {lessonTitle} • {initialSession.wordRangeLabel || initialSession.title}
          </span>
          <span className={`badge ${currentAct.isReviewWord ? 'badge-amber' : 'badge-rose'}`}>
            {currentAct.type === 'listen_identify' ? <Headphones size={12} /> : <Sparkles size={12} />}
            {currentAct.formatLabel}
          </span>
        </div>

        <div className="tutor-stage-grid">
          <TutorCompanion
            mood={companionMood}
            message={companionMsg}
            showConfetti={showConfetti}
            size={136}
          />

          <div className="flex-col gap-3">
            {/* A. MATCHING PAIRS (Duolingo two-column board) */}
            {currentAct.type === 'matching_pairs' && (
              <MatchingPairsActivity
                activity={currentAct}
                audio={audio}
                onMoodChange={(m, msg) => {
                  setCompanionMood(m);
                  setCompanionMsg(msg);
                }}
                onPairResult={(vocabId, ok) => {
                  recordOutcome(ok);
                  persistAnswer(vocabId, ok, 'matching_pairs');
                }}
                onComplete={() => {
                  setCompanionMood('celebrating');
                  setCompanionMsg('All pairs matched! 🎉');
                  autoTimerRef.current = setTimeout(goNextActivity, 900);
                }}
              />
            )}

            {/* B. FILL IN THE MISSING HIRAGANA */}
            {currentAct.type === 'fill_hiragana' && (
              <FillHiraganaActivity
                activity={currentAct}
                audio={audio}
                onMoodChange={(m, msg) => {
                  setCompanionMood(m);
                  setCompanionMsg(msg);
                }}
                onResult={(ok) => {
                  recordOutcome(ok);
                  persistAnswer(currentAct.vocabularyId, ok, 'fill_hiragana');
                  goNextActivity();
                }}
              />
            )}

            {/* C. LISTEN & IDENTIFY / MULTIPLE CHOICE (100% Hiragana) */}
            {isChoice && (
              <>
                <div className="question-stage" style={{ margin: 0, padding: '22px 20px' }}>
                  <p className="muted text-sm mb-2" style={{ fontWeight: 600 }}>
                    {currentAct.prompt}
                  </p>

                  {currentAct.hideWordUntilAnswered && !choiceAnswered ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-lg mt-2"
                      onClick={() => audio.speakJapanese(currentAct.speakText, 0.85, { saveAsLast: false })}
                    >
                      <Volume2 size={20} />
                      Play Word
                    </button>
                  ) : (
                    <div className={currentAct.type === 'multiple_choice_en' ? '' : 'hiragana-hero-word'} style={currentAct.type === 'multiple_choice_en' ? { fontSize: '1.5rem', fontWeight: 700 } : undefined}>
                      {currentAct.hideWordUntilAnswered ? currentAct.reveal?.hiragana : currentAct.displayText}
                    </div>
                  )}

                  <div className="flex justify-center gap-2 mt-3">
                    <button
                      type="button"
                      className="voice-chip"
                      onClick={() => audio.replayLast()}
                    >
                      <RotateCcw size={13} />
                      Replay
                    </button>
                    <button
                      type="button"
                      className="voice-chip"
                      onClick={() => audio.speakJapanese(currentAct.speakText, 0.6, { saveAsLast: false })}
                    >
                      <Turtle size={13} />
                      Slow
                    </button>
                  </div>
                </div>

                <div className="options-grid">
                  {currentAct.options.map((opt, idx) => {
                    let cls = '';
                    if (choiceAnswered) {
                      if (opt.isCorrect) cls = 'correct';
                      else if (choiceSelectedId === opt.id) cls = 'wrong';
                    }
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={choiceAnswered}
                        className={`option-btn jp ${cls}`}
                        onClick={() => handleChoiceTap(opt)}
                      >
                        <span className="option-key">{idx + 1}</span>
                        <span>{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* D. SPEAKING (English -> Japanese / Japanese -> English) */}
            {isSpeaking && (
              <>
                <div className="question-stage" style={{ margin: 0, padding: '22px 20px' }}>
                  <p className="muted text-sm mb-2" style={{ fontWeight: 600 }}>
                    {currentAct.prompt}
                  </p>
                  <div className={expectedJa ? '' : 'hiragana-hero-word'} style={expectedJa ? { fontSize: '1.6rem', fontWeight: 700 } : undefined}>
                    {currentAct.displayText}
                  </div>
                  <div className="flex justify-center gap-2 mt-3">
                    <button type="button" className="voice-chip" onClick={() => audio.replayLast()}>
                      <RotateCcw size={13} />
                      Replay
                    </button>
                    <button type="button" className="voice-chip" onClick={() => audio.speakJapanese(currentAct.speakText, 0.6, { saveAsLast: false })}>
                      <Turtle size={13} />
                      Slow
                    </button>
                  </div>
                </div>

                {!isFeedbackSpeak ? (
                  <div className="flex-col items-center gap-3">
                    {mic.isSupported && (
                      <div className="flex-col items-center gap-2">
                        <button
                          type="button"
                          className={`mic-ring-btn ${mic.isListening ? 'listening' : ''}`}
                          onClick={() => (mic.isListening ? mic.stopListening() : startMicNow())}
                          aria-label={mic.isListening ? 'Stop microphone' : 'Tap to speak'}
                        >
                          {mic.isListening ? <Mic size={30} /> : <MicOff size={26} />}
                        </button>
                        <span className="badge badge-neutral text-xs">
                          {mic.isListening
                            ? `● Listening (${expectedJa ? 'ja-JP' : 'en-US'})`
                            : audio.isSpeaking
                            ? 'Reading question...'
                            : 'Tap mic to speak'}
                        </span>
                      </div>
                    )}

                    {(mic.interimTranscript || mic.isListening) && (
                      <div className="live-transcript-box w-full jp">
                        {mic.interimTranscript || (expectedJa ? 'Speak Japanese...' : 'Speak English...')}
                      </div>
                    )}

                    {(mic.error || audio.error) && (
                      <div className="voice-notice text-xs w-full">
                        <AlertCircle size={15} style={{ flexShrink: 0 }} />
                        <span>{mic.error || audio.error}</span>
                      </div>
                    )}

                    {!showTypeInput && mic.isSupported ? (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowTypeInput(true)}>
                        <Keyboard size={14} />
                        Type instead
                      </button>
                    ) : (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (typedAnswer.trim()) handleSpeakEvaluate([typedAnswer.trim()]);
                        }}
                        className="flex gap-2 w-full"
                      >
                        <input
                          type="text"
                          className="input jp"
                          placeholder={expectedJa ? 'Type hiragana (e.g. みず)...' : 'Type English meaning...'}
                          value={typedAnswer}
                          onChange={(e) => setTypedAnswer(e.target.value)}
                        />
                        <button type="submit" className="btn btn-primary" disabled={!typedAnswer.trim()}>
                          Check
                        </button>
                      </form>
                    )}
                  </div>
                ) : (
                  <div className={`feedback-panel ${speakPhase === 'feedback_ok' ? 'correct' : 'wrong'}`} style={{ margin: 0 }}>
                    <div className="flex items-start justify-between wrap gap-3">
                      <div>
                        <div className="flex items-center gap-2" style={{ fontWeight: 700 }}>
                          {speakPhase === 'feedback_ok' ? <CheckCircle2 size={18} /> : <Award size={18} />}
                          <span>
                            {speakPhase === 'feedback_ok'
                              ? 'Amazing! You got it! 🎉'
                              : "Almost! Let's remember it! 💗"}
                          </span>
                        </div>
                        {lastHeard && (
                          <div className="text-xs mt-1">
                            You said: <strong className="jp">“{lastHeard}”</strong>
                          </div>
                        )}
                        <div className="mt-1">
                          <strong className="jp" style={{ fontSize: '1.35rem', marginRight: 8 }}>
                            {currentAct.reveal?.hiragana}
                          </strong>
                          <span>— {currentAct.reveal?.english}</span>
                        </div>
                      </div>
                      <button type="button" className="btn btn-primary btn-sm" onClick={goNextActivity}>
                        Next <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
