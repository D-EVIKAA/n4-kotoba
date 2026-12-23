import React, { useEffect, useMemo, useState } from 'react';
import { Volume2, Gauge, CheckCircle2, ChevronLeft, ChevronRight, List, Play } from 'lucide-react';
import RubyText from './RubyText';
import AnimeSensei from './AnimeSensei';

/**
 * Phase 3/4: Automatic Step-by-Step Furigana & Reading Teaching
 * Hana-sensei automatically begins teaching as soon as the learner enters this phase:
 *   Slide 0: Kanji intro + meaning ("Today we are learning the readings of this kanji...")
 *   Slide 1: Kun-yomi (hiragana) + when used (if present)
 *   Slide 2: On-yomi (katakana) + when used (if present)
 *   Slides 3..N: Each common vocabulary word individually (furigana + meaning + how to read)
 *   Final Slide: Example sentence with furigana + English meaning (read aloud)
 */
export default function KanjiReadingsLesson({
  kanji,
  voice,
  isLearned = false,
  onComplete,
}) {
  const kunList = kanji.kunYomi || [];
  const onList = kanji.onYomi || [];
  const vocabList = kanji.vocab || [];
  const sentencePlain = (kanji.sentence?.parts || []).map((p) => p.t).join('');

  const slides = useMemo(() => {
    const list = [];

    // Slide 1: Intro
    list.push({
      key: 'intro',
      badge: '1 · Introduction',
      mood: 'welcome',
      message: `Today we are learning the readings of ${kanji.character}. It has different readings depending on the word!`,
      subText: `First, remember its meaning: "${kanji.meaning}". Let's learn each reading one by one.`,
      jpBadge: `${kanji.character}`,
      audio: [
        {
          lang: 'en',
          text: `Today we are learning the readings of this kanji. It has different readings depending on the word. Its meaning is ${kanji.meaning}.`,
        },
        ...(kunList[0] ? [{ lang: 'ja', text: kunList[0].replace(/\./g, '') }] : onList[0] ? [{ lang: 'ja', text: onList[0] }] : []),
      ],
    });

    // Slide 2: Kun-yomi (one reading focus!)
    if (kunList.length > 0) {
      const spokenKun = kunList.map((r) => r.replace(/\./g, ''));
      list.push({
        key: 'kun',
        badge: 'Kun-yomi (Hiragana)',
        mood: 'speaking',
        readings: kunList,
        readingKind: 'kun',
        message: `First, let's learn the kun-yomi reading: ${kunList.join(', ')}.`,
        subText: kanji.kunUsageNote || 'Kun-yomi is the native Japanese reading, used when a kanji stands alone or with hiragana endings.',
        jpBadge: kunList.join(' / '),
        audio: [
          { lang: 'en', text: 'First, here is the kun-yomi reading in hiragana.' },
          { lang: 'ja', text: spokenKun[0] },
          { lang: 'en', text: kanji.kunUsageNote || 'Used when the kanji stands alone.' },
        ],
      });
    }

    // Slide 3: On-yomi (separate slide!)
    if (onList.length > 0) {
      list.push({
        key: 'on',
        badge: 'On-yomi (Katakana)',
        mood: 'speaking',
        readings: onList,
        readingKind: 'on',
        message: `Next, let's learn the on-yomi reading: ${onList.join(', ')}.`,
        subText: kanji.onUsageNote || 'On-yomi is used when two or more kanji join together to form a compound word.',
        jpBadge: onList.join(' / '),
        audio: [
          { lang: 'en', text: 'Next, here is the on-yomi reading used inside compound words.' },
          { lang: 'ja', text: onList[0] },
          { lang: 'en', text: kanji.onUsageNote || 'Used inside compound words.' },
        ],
      });
    }

    // Slides for each common vocabulary word individually
    vocabList.forEach((v, idx) => {
      list.push({
        key: `vocab-${idx}`,
        badge: `Vocabulary ${idx + 1} of ${vocabList.length}`,
        mood: 'happy',
        vocab: v,
        message: `Look at how ${kanji.character} is read in "${v.meaning}": ${v.reading}.`,
        subText: v.howToRead || `Pronounced ${v.reading}.`,
        jpBadge: `${v.word}（${v.reading}）`,
        audio: [
          { lang: 'en', text: `Vocabulary word ${idx + 1}: ${v.meaning}.` },
          { lang: 'ja', text: v.reading || v.word },
          { lang: 'en', text: v.howToRead || '' },
        ],
      });
    });

    // Final slide: Example sentence with furigana
    if (kanji.sentence) {
      list.push({
        key: 'sentence',
        badge: 'Example Sentence',
        mood: 'celebrating',
        sentence: kanji.sentence,
        message: `Let's read a real sentence using ${kanji.character}!`,
        subText: `English meaning: "${kanji.sentence.english}"`,
        jpBadge: 'ぶんしょう',
        audio: [
          { lang: 'en', text: 'Now listen to a real Japanese sentence using this kanji.' },
          { lang: 'ja', text: sentencePlain, rate: 0.85 },
          { lang: 'en', text: `It means: ${kanji.sentence.english}` },
        ],
      });
    }

    return list;
  }, [kanji, kunList, onList, vocabList, sentencePlain]);

  const [stepIdx, setStepIdx] = useState(0);
  const [viewAll, setViewAll] = useState(false);
  const [visitedMax, setVisitedMax] = useState(0);

  const activeSlide = slides[stepIdx] || slides[0];

  // Reset when switching kanji
  useEffect(() => {
    setStepIdx(0);
    setViewAll(false);
    setVisitedMax(0);
  }, [kanji._id]);

  // AUTOMATICALLY teach & pronounce every slide as soon as it appears (no click needed!)
  useEffect(() => {
    if (viewAll || !activeSlide || !voice?.speakSequence) return;
    setVisitedMax((m) => Math.max(m, stepIdx));
    const timer = setTimeout(() => {
      voice.speakSequence(activeSlide.audio);
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kanji._id, stepIdx, viewAll]);

  const handleNext = () => {
    if (stepIdx < slides.length - 1) setStepIdx((i) => i + 1);
  };

  const handlePrev = () => {
    if (stepIdx > 0) setStepIdx((i) => i - 1);
  };

  const canStartQuiz = isLearned || visitedMax >= slides.length - 1 || viewAll;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Hana-sensei actively teaches */}
      <AnimeSensei
        mood={activeSlide.mood}
        message={viewAll ? `Here is the complete reading sheet for ${kanji.character}! Tap any button to listen again.` : activeSlide.message}
        subText={viewAll ? `Meaning: ${kanji.meaning}` : activeSlide.subText}
        jpBadge={activeSlide.jpBadge}
        isSpeaking={Boolean(voice?.isSpeaking)}
        muted={Boolean(voice?.muted)}
        onToggleMute={voice?.toggleMute}
        rate={voice?.rate || 0.9}
        onChangeRate={voice?.setRate}
        onReplay={() => voice?.speakSequence(activeSlide.audio, { force: true })}
        showControls
      />

      {voice?.error && <div className="hw-feedback-box retry">{voice.error}</div>}

      {/* Top view switcher */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-500)' }}>
          {viewAll
            ? 'Full Overview Sheet'
            : `Guided Teaching · Step ${stepIdx + 1} of ${slides.length}`}
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setViewAll((v) => !v)}
        >
          {viewAll ? <Play size={14} /> : <List size={14} />}
          {viewAll ? 'Back to Step-by-Step' : 'Show Full Overview'}
        </button>
      </div>

      {/* Mode A: Guided Step-by-Step Teaching (one reading/word at a time!) */}
      {!viewAll && (
        <>
          <div className="reading-slide-dots" aria-label="Reading lesson steps">
            {slides.map((s, i) => (
              <button
                key={s.key}
                type="button"
                className={`reading-slide-dot ${i === stepIdx ? 'active' : i <= visitedMax ? 'done' : ''}`}
                onClick={() => setStepIdx(i)}
                aria-label={`Step ${i + 1}: ${s.badge}`}
              />
            ))}
          </div>

          <div className="reading-lesson-slide">
            <span className="stroke-stage-label">{activeSlide.badge}</span>

            {activeSlide.key === 'intro' && (
              <>
                <div className="readings-big-char" style={{ width: 118, height: 118, fontSize: '4.4rem' }} lang="ja">
                  {kanji.character}
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--ink-900)' }}>
                  {kanji.meaning}
                </div>
                <div style={{ fontSize: '0.9rem', color: 'var(--ink-500)', maxWidth: 460 }}>
                  Listen to Hana-sensei, then tap <strong>Next Step →</strong> to learn each reading individually.
                </div>
              </>
            )}

            {activeSlide.readings && (
              <>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-500)' }}>
                  {activeSlide.readingKind === 'kun'
                    ? 'Native Japanese Reading (Hiragana)'
                    : 'Compound Reading (Katakana)'}
                </div>
                <div className="reading-chips" style={{ justifyContent: 'center' }}>
                  {activeSlide.readings.map((r, i) => {
                    const spoken = r.replace(/\./g, '');
                    return (
                      <button
                        key={i}
                        type="button"
                        className={`reading-chip ${activeSlide.readingKind === 'on' ? 'on' : ''}`}
                        style={{ fontSize: '1.6rem', padding: '10px 22px' }}
                        onClick={() => voice?.speakJa(spoken, voice.rate)}
                      >
                        {r} <Volume2 size={18} />
                      </button>
                    );
                  })}
                </div>
                <div style={{ fontSize: '0.94rem', color: 'var(--ink-700)', maxWidth: 500, lineHeight: 1.55 }}>
                  <strong>When to use:</strong> {activeSlide.subText}
                </div>
              </>
            )}

            {activeSlide.vocab && (
              <>
                <div style={{ padding: '4px 0' }}>
                  {Array.isArray(activeSlide.vocab.parts) && activeSlide.vocab.parts.length > 0 ? (
                    <RubyText parts={activeSlide.vocab.parts} size="xl" />
                  ) : (
                    <ruby className="kanji-ruby" style={{ fontSize: '2.2rem', fontFamily: 'var(--font-jp)' }}>
                      {activeSlide.vocab.word}
                      <rt>{activeSlide.vocab.reading}</rt>
                    </ruby>
                  )}
                </div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--ink-900)' }}>
                  {activeSlide.vocab.meaning}
                </div>
                <div style={{ fontSize: '0.9rem', color: 'var(--ink-500)', maxWidth: 480 }}>
                  {activeSlide.vocab.howToRead || `Read as ${activeSlide.vocab.reading}.`}
                </div>
                <div className="stroke-controls">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => voice?.speakJa(activeSlide.vocab.reading || activeSlide.vocab.word, voice.rate)}
                  >
                    <Volume2 size={15} /> Play Word
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => voice?.speakJa(activeSlide.vocab.reading || activeSlide.vocab.word, 0.65)}
                  >
                    <Gauge size={15} /> Slow
                  </button>
                </div>
              </>
            )}

            {activeSlide.sentence && (
              <>
                <RubyText parts={activeSlide.sentence.parts} size="lg" />
                <div style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--ink-700)' }}>
                  {activeSlide.sentence.english}
                </div>
                <div className="stroke-controls">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => voice?.speakJa(sentencePlain, Math.min(0.9, voice.rate))}
                  >
                    <Volume2 size={15} /> Read Sentence
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => voice?.speakJa(sentencePlain, 0.65)}
                  >
                    <Gauge size={15} /> Slow
                  </button>
                </div>
              </>
            )}

            <div className="stroke-controls" style={{ paddingTop: 10 }}>
              <button type="button" className="btn btn-secondary" onClick={handlePrev} disabled={stepIdx === 0}>
                <ChevronLeft size={16} /> Back
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => voice?.speakSequence(activeSlide.audio, { force: true })}
              >
                <Volume2 size={15} /> Replay Step
              </button>
              {stepIdx < slides.length - 1 && (
                <button type="button" className="btn btn-primary" onClick={handleNext}>
                  Next Step <ChevronRight size={16} />
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {/* Mode B: Full Overview Sheet */}
      {viewAll && (
        <>
          <div className="readings-grid">
            <div className="reading-card kun">
              <div className="reading-type-tag">Kun-yomi (Hiragana)</div>
              <div className="reading-chips">
                {kunList.length > 0 ? (
                  kunList.map((r, i) => (
                    <button key={i} type="button" className="reading-chip" onClick={() => voice?.speakJa(r.replace(/\./g, ''), voice.rate)}>
                      {r} <Volume2 size={14} />
                    </button>
                  ))
                ) : (
                  <span style={{ color: 'var(--ink-400)', fontStyle: 'italic' }}>No common kun-yomi</span>
                )}
              </div>
              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-700)' }}>{kanji.kunUsageNote}</p>
            </div>
            <div className="reading-card on">
              <div className="reading-type-tag">On-yomi (Katakana)</div>
              <div className="reading-chips">
                {onList.length > 0 ? (
                  onList.map((r, i) => (
                    <button key={i} type="button" className="reading-chip on" onClick={() => voice?.speakJa(r, voice.rate)}>
                      {r} <Volume2 size={14} />
                    </button>
                  ))
                ) : (
                  <span style={{ color: 'var(--ink-400)', fontStyle: 'italic' }}>No common on-yomi</span>
                )}
              </div>
              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-700)' }}>{kanji.onUsageNote}</p>
            </div>
          </div>
          <div className="kanji-vocab-list">
            {vocabList.map((v, i) => (
              <div key={i} className="kanji-vocab-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <RubyText parts={v.parts || [{ t: v.word, rt: v.reading }]} size="lg" />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => voice?.speakJa(v.reading || v.word, voice.rate)}>
                    <Volume2 size={14} />
                  </button>
                </div>
                <div style={{ fontWeight: 700 }}>{v.meaning}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-500)' }}>{v.howToRead}</div>
              </div>
            ))}
          </div>
          {kanji.sentence && (
            <div className="kanji-sentence-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="stroke-stage-label">Example Sentence</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => voice?.speakJa(sentencePlain, 0.85)}>
                  <Volume2 size={14} /> Listen
                </button>
              </div>
              <RubyText parts={kanji.sentence.parts} size="lg" />
              <div style={{ fontWeight: 600, color: 'var(--ink-700)' }}>{kanji.sentence.english}</div>
            </div>
          )}
        </>
      )}

      {/* Proceed to 10 Questions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
        <div style={{ fontSize: '0.86rem', fontWeight: 600, color: canStartQuiz ? 'var(--matcha-ink)' : 'var(--ink-500)' }}>
          {canStartQuiz ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={17} /> Ready for the 10-question practice check!
            </span>
          ) : (
            `Go through each reading step (${visitedMax + 1}/${slides.length}) to unlock the 10 questions.`
          )}
        </div>
        <button type="button" className="btn btn-primary" disabled={!canStartQuiz} onClick={onComplete}>
          Start 10 Questions →
        </button>
      </div>
    </div>
  );
}
