import React, { useState, useEffect } from 'react';
import { Volume2, RotateCcw } from 'lucide-react';

/**
 * Fill-in-the-Missing-Hiragana tactile kana tile challenge (100% HIRAGANA + ENGLISH).
 */
export default function FillHiraganaActivity({
  activity,
  audio,
  onMoodChange,
  onResult,
}) {
  const blankSlots = (activity.slots || []).filter((s) => s.isBlank);
  const [filled, setFilled] = useState([]); // array of tile objects matching blankSlots order
  const [status, setStatus] = useState('idle'); // 'idle' | 'correct' | 'wrong'
  const [attempt, setAttempt] = useState(1);

  useEffect(() => {
    setFilled([]);
    setStatus('idle');
    setAttempt(1);
    if (onMoodChange) onMoodChange('thinking', 'Fill in the missing hiragana!');
  }, [activity.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePickTile = (tile) => {
    if (status !== 'idle') return;
    if (filled.some((t) => t.id === tile.id)) return;
    const nextFilled = [...filled, tile];
    setFilled(nextFilled);

    if (nextFilled.length === blankSlots.length) {
      const isCorrect = blankSlots.every((slot, i) => slot.char === nextFilled[i].char);

      if (isCorrect) {
        setStatus('correct');
        if (onMoodChange) onMoodChange('correct', 'Amazing! You got it! 🎉');
        audio.speakJapanese(activity.speakText, 0.85, { saveAsLast: false });
        setTimeout(() => onResult(true, nextFilled.map((t) => t.char).join('')), 950);
      } else if (attempt === 1) {
        setStatus('wrong');
        if (onMoodChange) onMoodChange('wrong', "Almost! Don't give up. Try again! 💗");
        setTimeout(() => {
          setFilled([]);
          setAttempt(2);
          setStatus('idle');
        }, 850);
      } else {
        setStatus('wrong');
        if (onMoodChange) onMoodChange('wrong', `It's "${activity.fullWord}"! 💗`);
        audio.speakJapanese(activity.speakText, 0.78, { saveAsLast: false });
        setTimeout(() => onResult(false, nextFilled.map((t) => t.char).join('')), 1550);
      }
    }
  };

  let blankCursor = 0;

  return (
    <div className="question-stage" style={{ margin: 0, padding: '22px 20px' }}>
      <p className="muted text-sm mb-2" style={{ fontWeight: 600 }}>
        {activity.prompt}
      </p>

      <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--rose-600)' }}>
        {activity.englishHint}
      </div>

      {/* Hiragana Word Character Slots */}
      <div className="kana-slots-row">
        {(activity.slots || []).map((slot) => {
          if (!slot.isBlank) {
            return (
              <span key={slot.index} className="kana-slot">
                {slot.char}
              </span>
            );
          }
          const myIdx = blankCursor++;
          const chosen = filled[myIdx];
          const cls =
            status === 'correct'
              ? 'slot-correct'
              : status === 'wrong'
              ? 'slot-wrong'
              : chosen
              ? 'filled'
              : 'blank';
          return (
            <span key={slot.index} className={`kana-slot ${cls}`}>
              {status === 'wrong' && attempt === 2 ? slot.char : chosen ? chosen.char : '？'}
            </span>
          );
        })}
      </div>

      {/* Audio replay */}
      <div className="flex justify-center gap-2 mb-3">
        <button
          type="button"
          className="voice-chip"
          onClick={() => audio.speakJapanese(activity.speakText, 0.85, { saveAsLast: false })}
        >
          <Volume2 size={14} />
          Hear Word
        </button>
        {filled.length > 0 && status === 'idle' && (
          <button type="button" className="voice-chip" onClick={() => setFilled([])}>
            <RotateCcw size={13} />
            Clear
          </button>
        )}
      </div>

      {/* Shuffled Kana Choices */}
      <div className="kana-bank">
        {(activity.tiles || []).map((tile) => {
          const used = filled.some((t) => t.id === tile.id);
          return (
            <button
              key={tile.id}
              type="button"
              className="kana-tile-btn"
              disabled={used || status !== 'idle'}
              onClick={() => handlePickTile(tile)}
            >
              {tile.char}
            </button>
          );
        })}
      </div>
    </div>
  );
}
