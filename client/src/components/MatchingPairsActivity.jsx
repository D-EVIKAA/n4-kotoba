import React, { useState, useEffect } from 'react';
import { Check, Volume2 } from 'lucide-react';

/**
 * Duolingo-style two-column Matching Pairs board (100% HIRAGANA + ENGLISH).
 * Left column: English cards (shuffled). Right column: Hiragana cards (shuffled).
 * - Correct match: green flash + happy companion + pair smoothly removed from board.
 * - Wrong match: gentle red shake + encouraging sad companion + reset selection.
 * - Must clear all pairs to proceed.
 */
export default function MatchingPairsActivity({
  activity,
  audio,
  onMoodChange,
  onPairResult,
  onComplete,
}) {
  const [selectedLeft, setSelectedLeft] = useState(null);
  const [selectedRight, setSelectedRight] = useState(null);
  const [matchedIds, setMatchedIds] = useState(new Set());
  const [flashCorrect, setFlashCorrect] = useState(null); // id
  const [flashWrong, setFlashWrong] = useState(null); // { left, right }
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    setSelectedLeft(null);
    setSelectedRight(null);
    setMatchedIds(new Set());
    setFlashCorrect(null);
    setFlashWrong(null);
    setLocked(false);
    if (onMoodChange) onMoodChange('thinking', 'Tap matching pairs!');
  }, [activity.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalPairs = activity.pairs?.length || 0;

  const evaluatePair = (leftItem, rightItem) => {
    setLocked(true);
    const isMatch = leftItem.id === rightItem.id;

    if (isMatch) {
      setFlashCorrect(leftItem.id);
      if (onMoodChange) onMoodChange('correct', 'Nice match! 🎉');
      if (onPairResult) onPairResult(leftItem.id, true);

      // Pronounce the matched Japanese hiragana word clearly
      audio.speakJapanese(rightItem.speakText || rightItem.text, 0.85, { saveAsLast: false });

      setTimeout(() => {
        setMatchedIds((prev) => {
          const next = new Set(prev);
          next.add(leftItem.id);
          if (next.size >= totalPairs && onComplete) {
            setTimeout(() => onComplete(), 450);
          }
          return next;
        });
        setFlashCorrect(null);
        setSelectedLeft(null);
        setSelectedRight(null);
        setLocked(false);
      }, 580);
    } else {
      setFlashWrong({ left: leftItem.id, right: rightItem.id });
      if (onMoodChange) onMoodChange('wrong', 'Almost! Try another pair 💗');
      if (onPairResult) onPairResult(leftItem.id, false);

      setTimeout(() => {
        setFlashWrong(null);
        setSelectedLeft(null);
        setSelectedRight(null);
        setLocked(false);
      }, 650);
    }
  };

  const handleLeftTap = (item) => {
    if (locked || matchedIds.has(item.id)) return;
    if (selectedLeft?.id === item.id) {
      setSelectedLeft(null);
      return;
    }
    setSelectedLeft(item);
    if (selectedRight) {
      evaluatePair(item, selectedRight);
    }
  };

  const handleRightTap = (item) => {
    if (locked || matchedIds.has(item.id)) return;
    // Pronounce Japanese hiragana card gently on tap!
    audio.speakJapanese(item.speakText || item.text, 0.85, { saveAsLast: false });

    if (selectedRight?.id === item.id) {
      setSelectedRight(null);
      return;
    }
    setSelectedRight(item);
    if (selectedLeft) {
      evaluatePair(selectedLeft, item);
    }
  };

  return (
    <div className="flex-col gap-3">
      <div className="flex items-center justify-between wrap gap-2">
        <p className="text-sm muted" style={{ fontWeight: 600 }}>
          {activity.prompt || 'Tap an English card and its matching hiragana card!'}
        </p>
        <span className="badge badge-matcha">
          <Check size={13} />
          {matchedIds.size} / {totalPairs} matched
        </span>
      </div>

      <div className="matching-grid">
        {/* LEFT: English */}
        <div className="matching-col">
          <div className="matching-col-label">English</div>
          {activity.leftColumn.map((item) => {
            const isMatched = matchedIds.has(item.id);
            const isCorrect = flashCorrect === item.id;
            const isWrong = flashWrong?.left === item.id;
            const isSel = selectedLeft?.id === item.id;
            return (
              <button
                key={`L_${item.id}`}
                type="button"
                disabled={isMatched || locked}
                onClick={() => handleLeftTap(item)}
                className={`match-card ${isMatched ? 'matched-out' : ''} ${isCorrect ? 'correct-flash' : ''} ${isWrong ? 'wrong-flash' : ''} ${isSel && !isCorrect && !isWrong ? 'selected' : ''}`}
              >
                <span>{item.text}</span>
              </button>
            );
          })}
        </div>

        {/* RIGHT: Pure Hiragana */}
        <div className="matching-col">
          <div className="matching-col-label">Hiragana</div>
          {activity.rightColumn.map((item) => {
            const isMatched = matchedIds.has(item.id);
            const isCorrect = flashCorrect === item.id;
            const isWrong = flashWrong?.right === item.id;
            const isSel = selectedRight?.id === item.id;
            return (
              <button
                key={`R_${item.id}`}
                type="button"
                disabled={isMatched || locked}
                onClick={() => handleRightTap(item)}
                className={`match-card jp-card ${isMatched ? 'matched-out' : ''} ${isCorrect ? 'correct-flash' : ''} ${isWrong ? 'wrong-flash' : ''} ${isSel && !isCorrect && !isWrong ? 'selected' : ''}`}
              >
                <span>{item.text}</span>
                <Volume2 size={14} color="#bc6277" style={{ opacity: 0.7 }} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
