import React from 'react';
import { Volume2, Gauge, CheckCircle2, BookOpen } from 'lucide-react';
import RubyText from './RubyText';

/**
 * Phase 4: Furigana & Readings Lesson
 * Unlocked only after completing stroke order + 10 handwriting attempts.
 */
export default function KanjiReadingsLesson({
  kanji,
  onSpeak,
  voiceError = '',
  isLearned = false,
  onComplete,
}) {
  const kunList = kanji.kunYomi || [];
  const onList = kanji.onYomi || [];
  const vocabList = kanji.vocab || [];
  const sentencePlain = (kanji.sentence?.parts || []).map((p) => p.t).join('');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Hero: Kanji + Meaning */}
      <div className="readings-hero">
        <div className="readings-big-char" lang="ja">
          {kanji.character}
        </div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--rose-600)' }}>
            Phase 4 · Furigana & Readings
          </div>
          <h2 style={{ margin: '4px 0 6px', fontSize: '1.55rem', color: 'var(--ink-900)' }}>
            {kanji.meaning}
          </h2>
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-500)', lineHeight: 1.5 }}>
            Now that you practiced writing <strong>{kanji.character}</strong> 10 times, learn its readings, listen to natural pronunciation, and see how it works inside everyday words.
          </p>
        </div>
      </div>

      {voiceError && (
        <div className="hw-feedback-box retry">{voiceError}</div>
      )}

      {/* Kun-yomi & On-yomi Cards */}
      <div className="readings-grid">
        <div className="reading-card kun">
          <div className="reading-type-tag">Kun-yomi (Native Japanese · Hiragana)</div>
          <div className="reading-chips">
            {kunList.length > 0 ? (
              kunList.map((r, i) => {
                const spoken = r.replace(/\./g, '');
                return (
                  <button
                    key={i}
                    type="button"
                    className="reading-chip"
                    onClick={() => onSpeak(spoken, 0.85)}
                    title={`Listen to ${spoken}`}
                  >
                    {r}
                    <Volume2 size={14} />
                  </button>
                );
              })
            ) : (
              <span style={{ fontSize: '0.88rem', color: 'var(--ink-400)', fontStyle: 'italic' }}>
                No common kun-yomi at N4
              </span>
            )}
          </div>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-700)', lineHeight: 1.5 }}>
            <strong>When to use:</strong> {kanji.kunUsageNote || 'Used mainly when this kanji stands alone or takes hiragana endings (okurigana).'}
          </p>
        </div>

        <div className="reading-card on">
          <div className="reading-type-tag">On-yomi (Compound Reading · Katakana)</div>
          <div className="reading-chips">
            {onList.length > 0 ? (
              onList.map((r, i) => (
                <button
                  key={i}
                  type="button"
                  className="reading-chip on"
                  onClick={() => onSpeak(r, 0.85)}
                  title={`Listen to ${r}`}
                >
                  {r}
                  <Volume2 size={14} />
                </button>
              ))
            ) : (
              <span style={{ fontSize: '0.88rem', color: 'var(--ink-400)', fontStyle: 'italic' }}>
                No common on-yomi at N4
              </span>
            )}
          </div>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-700)', lineHeight: 1.5 }}>
            <strong>When to use:</strong> {kanji.onUsageNote || 'Used mainly when combined with another kanji into a compound word.'}
          </p>
        </div>
      </div>

      {/* Common Vocabulary with Furigana & Audio */}
      <div>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 12px', fontSize: '1.05rem', color: 'var(--ink-900)' }}>
          <BookOpen size={18} color="var(--rose-500)" /> Common Vocabulary (with Furigana)
        </h3>
        <div className="kanji-vocab-list">
          {vocabList.map((v, i) => (
            <div key={i} className="kanji-vocab-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  {Array.isArray(v.parts) && v.parts.length > 0 ? (
                    <RubyText parts={v.parts} size="lg" />
                  ) : (
                    <ruby className="kanji-ruby" style={{ fontSize: '1.45rem', fontFamily: 'var(--font-jp)' }}>
                      {v.word}
                      <rt>{v.reading}</rt>
                    </ruby>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '6px 9px' }}
                    onClick={() => onSpeak(v.reading || v.word, 0.95)}
                    aria-label={`Play ${v.reading}`}
                    title="Play normal speed"
                  >
                    <Volume2 size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '6px 9px' }}
                    onClick={() => onSpeak(v.reading || v.word, 0.65)}
                    aria-label={`Play ${v.reading} slowly`}
                    title="Play slowly"
                  >
                    <Gauge size={14} />
                  </button>
                </div>
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--ink-900)' }}>
                {v.meaning}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-500)', lineHeight: 1.45 }}>
                <strong>How to read:</strong> {v.howToRead || `Read as ${v.reading}.`}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Example Sentence with Furigana & Audio */}
      {kanji.sentence && (
        <div className="kanji-sentence-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span className="stroke-stage-label">Example Sentence</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSpeak(sentencePlain, 0.9)}>
                <Volume2 size={14} /> Listen
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSpeak(sentencePlain, 0.65)}>
                <Gauge size={14} /> Slow
              </button>
            </div>
          </div>
          <div style={{ padding: '6px 0' }}>
            <RubyText parts={kanji.sentence.parts} size="lg" />
          </div>
          <div style={{ fontSize: '0.96rem', color: 'var(--ink-700)', fontWeight: 600 }}>
            {kanji.sentence.english}
          </div>
        </div>
      )}

      {/* Proceed to Phase 5 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
        <div style={{ fontSize: '0.86rem', fontWeight: 600, color: isLearned ? 'var(--matcha-ink)' : 'var(--ink-500)' }}>
          {isLearned ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={17} /> Readings completed! Take the 5-question check to finish this kanji.
            </span>
          ) : (
            'Listen to the readings and vocabulary above, then start the 5 questions.'
          )}
        </div>
        <button type="button" className="btn btn-primary" onClick={onComplete}>
          Take 5 Reading Questions →
        </button>
      </div>
    </div>
  );
}
