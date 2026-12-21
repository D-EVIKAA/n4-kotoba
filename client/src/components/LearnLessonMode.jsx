import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Turtle,
  Volume2,
  PlayCircle,
  BookOpen,
} from 'lucide-react';
import { useTutorAudio } from '../hooks/useTutorAudio';
import TutorCompanion from './TutorCompanion';

/**
 * First-Time Learning Mode (100% HIRAGANA + ENGLISH).
 * Teaches every vocabulary word individually with automatic voice before practice begins.
 */
export default function LearnLessonMode({ lessonTitle, vocabulary = [], onStartPractice, onExit }) {
  const audio = useTutorAudio();
  const [index, setIndex] = useState(0);
  const [companionMood, setCompanionMood] = useState('thinking');
  const [autoSpokenIdx, setAutoSpokenIdx] = useState(-1);

  const current = vocabulary[index];
  const total = vocabulary.length;
  const pct = total > 0 ? Math.round(((index + 1) / total) * 100) : 0;

  const pronounceWord = useCallback(
    async (wordObj, slow = false) => {
      if (!wordObj) return;
      setCompanionMood('listening');
      await audio.speakSequence(
        [
          { text: wordObj.english, lang: 'en-US', rate: 0.96 },
          { text: wordObj.speakText || wordObj.hiragana || wordObj.word, lang: 'ja-JP', rate: slow ? 0.62 : 0.85 },
        ],
        { saveAsLast: true }
      );
      setCompanionMood('thinking');
    },
    [audio]
  );

  // Automatically pronounce each new word when it appears
  useEffect(() => {
    if (!current || autoSpokenIdx === index) return undefined;
    setAutoSpokenIdx(index);
    const timer = setTimeout(() => {
      pronounceWord(current, false);
    }, 260);
    return () => clearTimeout(timer);
  }, [current, index, autoSpokenIdx, pronounceWord]);

  // Stop audio on unmount
  useEffect(() => () => audio.stop(), [audio]);

  if (!current) return null;

  const isLast = index + 1 >= total;

  return (
    <div className="practice-shell page-enter">
      <div className="flex items-center justify-between wrap gap-3 mb-4">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { audio.stop(); onExit(); }}>
          <ArrowLeft size={16} />
          Exit Lesson
        </button>

        <div className="flex items-center gap-2 text-sm">
          <span className="badge badge-rose">
            <BookOpen size={13} />
            Learning Mode • Hiragana Only
          </span>
          <span className="muted" style={{ fontWeight: 600 }}>
            Word {index + 1} / {total}
          </span>
        </div>
      </div>

      <div className="progress-track mb-5" style={{ height: 10 }}>
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>

      <div className="practice-card">
        <div className="text-xs muted mb-3" style={{ fontWeight: 600 }}>
          {lessonTitle} • Step 1: Learn each word first
        </div>

        <div className="tutor-stage-grid">
          <TutorCompanion
            mood={audio.isSpeaking ? 'listening' : companionMood}
            message={
              audio.isSpeaking
                ? 'Listen carefully!'
                : 'Say it out loud with me!'
            }
            size={136}
          />

          <div className="flex-col gap-4">
            <div className="question-stage" style={{ margin: 0, textAlign: 'left', padding: '24px 26px' }}>
              <div className="text-xs uppercase muted" style={{ letterSpacing: '0.08em', fontWeight: 700 }}>
                English Meaning
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--rose-600)', marginTop: 4 }}>
                {current.english}
              </div>

              <div className="text-xs uppercase muted mt-4" style={{ letterSpacing: '0.08em', fontWeight: 700 }}>
                Japanese (Hiragana)
              </div>
              <div className="hiragana-hero-word mt-1">
                {current.hiragana || current.word}
              </div>

              <div className="flex wrap gap-2 mt-4">
                <button
                  type="button"
                  className="voice-chip"
                  onClick={() => audio.speakJapanese(current.speakText || current.hiragana, 0.85)}
                >
                  <Volume2 size={15} />
                  Replay
                </button>
                <button
                  type="button"
                  className="voice-chip"
                  onClick={() => audio.speakJapanese(current.speakText || current.hiragana, 0.6)}
                >
                  <Turtle size={15} />
                  Slow
                </button>
                <button
                  type="button"
                  className="voice-chip"
                  onClick={() => pronounceWord(current, false)}
                >
                  <RotateCcw size={14} />
                  English + Japanese
                </button>
              </div>
            </div>

            {/* Simple Beginner Explanation */}
            <div
              style={{
                background: 'var(--cream-bg)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: '14px 16px',
              }}
            >
              <div className="text-xs" style={{ fontWeight: 700, color: 'var(--rose-600)', marginBottom: 4 }}>
                Simple explanation
              </div>
              <p className="text-sm" style={{ color: 'var(--ink-700)', lineHeight: 1.55 }}>
                {current.simpleExplanation}
              </p>
            </div>

            {/* One Simple Hiragana Example */}
            {current.exampleSentence && (
              <div className="vocab-sentence" style={{ padding: '14px 16px' }}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs muted" style={{ fontWeight: 700, marginBottom: 4 }}>
                      Example (hiragana)
                    </div>
                    <div className="vocab-sentence-jp" style={{ fontSize: '1.08rem' }}>
                      {current.exampleSentence}
                    </div>
                    {current.exampleTranslation && (
                      <div className="vocab-sentence-en">{current.exampleTranslation}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="voice-chip"
                    onClick={() => audio.speakJapanese(current.exampleSentence, 0.85)}
                    title="Hear example sentence"
                  >
                    <Volume2 size={14} />
                    Hear
                  </button>
                </div>
              </div>
            )}

            {audio.error && (
              <div className="voice-notice text-xs">{audio.error}</div>
            )}
          </div>
        </div>

        {/* Navigation Row */}
        <div className="flex items-center justify-between wrap gap-3 mt-6 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
          <button
            type="button"
            className="btn btn-outline"
            disabled={index === 0}
            onClick={() => {
              audio.stop();
              setIndex((i) => Math.max(0, i - 1));
            }}
          >
            <ArrowLeft size={16} />
            Previous Word
          </button>

          {isLast ? (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => {
                audio.stop();
                onStartPractice();
              }}
            >
              <PlayCircle size={19} />
              Start Speaking Practice!
            </button>
          ) : (
            <div className="flex wrap gap-2">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  audio.stop();
                  onStartPractice();
                }}
              >
                Skip to Practice
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  audio.stop();
                  setIndex((i) => i + 1);
                }}
              >
                Next Word
                <ArrowRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
