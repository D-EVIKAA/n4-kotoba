import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw, Gauge, ChevronLeft, ChevronRight, CheckCircle2, Volume2 } from 'lucide-react';
import kanjiStrokesData from '../../data/kanjiStrokes.json';

function computeStrokeMetrics(d) {
  if (typeof document === 'undefined' || !d) {
    return { length: 100, start: { x: 20, y: 20 }, end: { x: 80, y: 80 }, angle: 0, arrowPoint: { x: 50, y: 50 } };
  }
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', d);
  svg.appendChild(p);
  try {
    const length = Math.max(1, p.getTotalLength());
    const start = p.getPointAtLength(0);
    const end = p.getPointAtLength(length);
    const mid = p.getPointAtLength(length * 0.55);
    const p1 = p.getPointAtLength(Math.max(0, length * 0.55 - 2));
    const p2 = p.getPointAtLength(Math.min(length, length * 0.55 + 2));
    const angle = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
    const endPrev = p.getPointAtLength(Math.max(0, length - 4));
    const endAngle = (Math.atan2(end.y - endPrev.y, end.x - endPrev.x) * 180) / Math.PI;
    return {
      length,
      start: { x: start.x, y: start.y },
      end: { x: end.x, y: end.y },
      arrowPoint: { x: mid.x, y: mid.y },
      angle,
      endAngle,
    };
  } catch {
    return { length: 100, start: { x: 20, y: 20 }, end: { x: 80, y: 80 }, arrowPoint: { x: 50, y: 50 }, angle: 0, endAngle: 0 };
  }
}

function GridBackground() {
  return (
    <g stroke="#e6cbd2" strokeWidth="0.6" strokeDasharray="3 3" opacity="0.9">
      <line x1="54.5" y1="0" x2="54.5" y2="109" />
      <line x1="0" y1="54.5" x2="109" y2="54.5" />
      <line x1="0" y1="0" x2="109" y2="109" opacity="0.45" />
      <line x1="109" y1="0" x2="0" y2="109" opacity="0.45" />
    </g>
  );
}

/**
 * Phase 2: Three-Stage Sequential Stroke-Order Teaching (KanjiVG authentic paths)
 *   Stage 1: Kanji character + pronunciation/meaning prompt
 *   Stage 2: Focused single-stroke demonstration with directional arrow & start/end markers
 *   Stage 3: Full square Japanese practice grid animating all strokes sequentially
 */
export default function KanjiStrokePlayer({
  kanji,
  onComplete,
  onSpeak,
  isWatched = false,
  compact = false,
  autoPlay = true,
}) {
  const strokeEntry = kanjiStrokesData[kanji?.character];
  const strokes = strokeEntry?.strokes || [];
  const numbers = strokeEntry?.numbers || [];

  const [activeIdx, setActiveIdx] = useState(0);
  const [strokeProgress, setStrokeProgress] = useState(0); // 0..1 for current stroke
  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [slowMode, setSlowMode] = useState(false);
  const [showComplete, setShowComplete] = useState(false);
  const [finishedOnce, setFinishedOnce] = useState(isWatched);
  const [showNumbers, setShowNumbers] = useState(true);

  const rafRef = useRef(null);
  const startTimeRef = useRef(null);
  const pauseTimerRef = useRef(null);

  const metrics = useMemo(() => strokes.map(computeStrokeMetrics), [strokes]);

  const stopTimers = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    rafRef.current = null;
    pauseTimerRef.current = null;
  };

  // Reset when kanji changes
  useEffect(() => {
    stopTimers();
    setActiveIdx(0);
    setStrokeProgress(0);
    setShowComplete(false);
    setFinishedOnce(isWatched);
    setIsPlaying(autoPlay);
    return stopTimers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kanji?.character]);

  // Animate active stroke
  useEffect(() => {
    stopTimers();
    if (!isPlaying || strokes.length === 0) return undefined;

    const curLen = metrics[activeIdx]?.length || 80;
    const baseMs = Math.min(1300, Math.max(520, curLen * 9));
    const duration = slowMode ? baseMs * 2.15 : baseMs;

    startTimeRef.current = null;
    setStrokeProgress(0);

    const tick = (now) => {
      if (startTimeRef.current === null) startTimeRef.current = now;
      const elapsed = now - startTimeRef.current;
      const t = Math.min(1, elapsed / duration);
      // Smooth ease-in-out
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setStrokeProgress(eased);

      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        // Hold briefly so beginner can observe start/end/direction
        pauseTimerRef.current = setTimeout(() => {
          if (activeIdx < strokes.length - 1) {
            setActiveIdx((prev) => prev + 1);
          } else {
            setIsPlaying(false);
            setShowComplete(true);
            setFinishedOnce(true);
          }
        }, slowMode ? 620 : 280);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return stopTimers;
  }, [activeIdx, isPlaying, slowMode, strokes.length, metrics]);

  const handleReplay = (slow = slowMode) => {
    stopTimers();
    setSlowMode(slow);
    setShowComplete(false);
    setActiveIdx(0);
    setStrokeProgress(0);
    setIsPlaying(true);
  };

  const handleSelectStroke = (idx) => {
    stopTimers();
    setShowComplete(false);
    setActiveIdx(idx);
    setStrokeProgress(0);
    setIsPlaying(true);
  };

  const handlePrev = () => {
    const next = Math.max(0, activeIdx - 1);
    handleSelectStroke(next);
  };

  const handleNext = () => {
    const next = Math.min(strokes.length - 1, activeIdx + 1);
    handleSelectStroke(next);
  };

  if (!strokeEntry) {
    return (
      <div className="hw-feedback-box retry">
        Stroke-order vector data not found for {kanji?.character}.
      </div>
    );
  }

  const currentD = strokes[activeIdx];
  const curMetric = metrics[activeIdx] || { length: 100, start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, arrowPoint: { x: 0, y: 0 }, angle: 0, endAngle: 0 };
  const drawnOffset = curMetric.length * (1 - strokeProgress);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className={compact ? '' : 'stroke-three-stage'}>
        {/* Stage 1: Kanji Character & Pronunciation Prompt */}
        {!compact && (
          <div className="stroke-stage-box">
            <span className="stroke-stage-label">1 · Character</span>
            <div className="stroke-prompt-char" lang="ja">
              {kanji.character}
            </div>
            <div className="stroke-prompt-meaning">{kanji.meaning}</div>
            <div className="stroke-prompt-meta">
              {strokes.length} strokes · Lesson {kanji.lesson} ({kanji.lessonTitleEn})
            </div>
            {onSpeak && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onSpeak(kanji.vocab?.[0]?.reading || kanji.character)}
              >
                <Volume2 size={15} />
                Listen Prompt
              </button>
            )}
          </div>
        )}

        {/* Stage 2: Focused Single-Stroke Demonstration with Directional Arrow */}
        {!compact && (
          <div className="stroke-stage-box">
            <span className="stroke-stage-label">
              2 · Stroke {activeIdx + 1} of {strokes.length}
            </span>
            <div className="jp-grid-frame compact">
              <svg viewBox="0 0 109 109" width="100%" height="100%" role="img" aria-label={`Stroke ${activeIdx + 1} direction`}>
                <GridBackground />
                {/* Full kanji ghost */}
                {strokes.map((d, i) => (
                  <path
                    key={`ghost-${i}`}
                    d={d}
                    fill="none"
                    stroke={i < activeIdx ? '#d8cbd0' : '#f1e6e9'}
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
                {/* Focused stroke full guide */}
                <path
                  d={currentD}
                  fill="none"
                  stroke="#f2c4cf"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Animated active stroke */}
                <path
                  d={currentD}
                  fill="none"
                  stroke="#bc6277"
                  strokeWidth="5.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={curMetric.length}
                  strokeDashoffset={showComplete ? 0 : drawnOffset}
                />
                {/* Start position marker */}
                <circle
                  cx={curMetric.start.x}
                  cy={curMetric.start.y}
                  r="4.2"
                  fill="#3c6e49"
                  stroke="#fff"
                  strokeWidth="1.4"
                />
                {/* Directional arrow along stroke */}
                <g transform={`translate(${curMetric.arrowPoint.x}, ${curMetric.arrowPoint.y}) rotate(${curMetric.angle})`}>
                  <polygon points="5.5,0 -3.5,-4 -1.8,0 -3.5,4" fill="#9f495e" />
                </g>
                {/* End position marker */}
                <circle
                  cx={curMetric.end.x}
                  cy={curMetric.end.y}
                  r="3.8"
                  fill="#bc6277"
                  stroke="#fff"
                  strokeWidth="1.3"
                />
              </svg>
            </div>
            <div className="stroke-legend">
              <span>
                <span className="legend-dot" style={{ background: '#3c6e49' }} />
                Start
              </span>
              <span>
                <span className="legend-dot" style={{ background: '#9f495e' }} />
                Arrow
              </span>
              <span>
                <span className="legend-dot" style={{ background: '#bc6277' }} />
                End
              </span>
            </div>
          </div>
        )}

        {/* Stage 3: Full Sequential Stroke-Order Practice Grid */}
        <div className="stroke-stage-box main-grid">
          <span className="stroke-stage-label">
            {compact ? `Stroke Order Replay (${strokes.length} strokes)` : '3 · Practice Grid Animation'}
          </span>
          <div className="jp-grid-frame" style={compact ? { maxWidth: 220 } : undefined}>
            <svg
              viewBox="0 0 109 109"
              width="100%"
              height="100%"
              role="img"
              aria-label={`Complete stroke order diagram for ${kanji.character}`}
            >
              <GridBackground />
              {/* Faint guide of all strokes */}
              {strokes.map((d, i) => (
                <path
                  key={`bg-${i}`}
                  d={d}
                  fill="none"
                  stroke="#efe4e7"
                  strokeWidth="4.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}

              {/* Already completed strokes */}
              {strokes.map((d, i) => {
                if (!showComplete && i >= activeIdx) return null;
                return (
                  <path
                    key={`done-${i}`}
                    d={d}
                    fill="none"
                    stroke="#382a2f"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}

              {/* Currently animating stroke */}
              {!showComplete && currentD && (
                <>
                  <path
                    d={currentD}
                    fill="none"
                    stroke="#bc6277"
                    strokeWidth="5.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={curMetric.length}
                    strokeDashoffset={drawnOffset}
                  />
                  {/* Moving start dot */}
                  <circle
                    cx={curMetric.start.x}
                    cy={curMetric.start.y}
                    r="3.2"
                    fill="#3c6e49"
                    stroke="#fff"
                    strokeWidth="1"
                  />
                  {/* Direction arrowhead near end */}
                  <g transform={`translate(${curMetric.end.x}, ${curMetric.end.y}) rotate(${curMetric.endAngle || 0})`}>
                    <polygon points="3.8,0 -2.6,-2.8 -1.2,0 -2.6,2.8" fill="#bc6277" />
                  </g>
                </>
              )}

              {/* Stroke order numbers */}
              {showNumbers &&
                numbers.map((num) => {
                  const isCurrent = !showComplete && num.n - 1 === activeIdx;
                  const isVisible = showComplete || num.n - 1 <= activeIdx;
                  if (!isVisible) return null;
                  return (
                    <text
                      key={`num-${num.n}`}
                      x={num.x}
                      y={num.y}
                      fontSize="7.4"
                      fontWeight={isCurrent ? '800' : '600'}
                      fill={isCurrent ? '#bc6277' : '#7f6b72'}
                      style={{ fontFamily: 'sans-serif', userSelect: 'none' }}
                    >
                      {num.n}
                    </text>
                  );
                })}
            </svg>
          </div>

          <div className="stroke-controls">
            <button type="button" className="btn btn-secondary btn-sm" onClick={handlePrev} disabled={activeIdx === 0 && !showComplete}>
              <ChevronLeft size={15} /> Prev
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => handleReplay(false)}>
              {isPlaying && !slowMode ? <RotateCcw size={15} /> : <Play size={15} />}
              Replay
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleReplay(true)}>
              <Gauge size={15} />
              Slow 0.5×
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleNext} disabled={activeIdx >= strokes.length - 1 && !showComplete}>
              Next <ChevronRight size={15} />
            </button>
          </div>

          {!compact && (
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-500)', display: 'flex', alignItems: 'center', gap: 10 }}>
              <span>
                {showComplete
                  ? `Complete! All ${strokes.length} strokes shown.`
                  : `Showing stroke ${activeIdx + 1} / ${strokes.length} ${slowMode ? '(slow motion)' : ''}`}
              </span>
              <button
                type="button"
                style={{ background: 'none', border: 'none', color: 'var(--rose-600)', fontWeight: 700, cursor: 'pointer', fontSize: '0.76rem' }}
                onClick={() => setShowNumbers((v) => !v)}
              >
                {showNumbers ? 'Hide numbers' : 'Show numbers'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Individual stroke selector strip */}
      {!compact && (
        <div className="stroke-step-strip" aria-label="Select individual stroke">
          {strokes.map((_, idx) => (
            <button
              key={idx}
              type="button"
              className={`stroke-num-btn ${!showComplete && activeIdx === idx ? 'active' : idx < activeIdx || showComplete ? 'watched' : ''}`}
              onClick={() => handleSelectStroke(idx)}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* Proceed to Phase 3 button */}
      {!compact && onComplete && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.86rem', color: finishedOnce ? 'var(--matcha-ink)' : 'var(--ink-500)', fontWeight: 600 }}>
            {finishedOnce ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={17} /> Stroke order watched! Ready for 10 handwriting attempts.
              </span>
            ) : (
              'Watch the stroke order animation once (or click replay / slow) to unlock handwriting training.'
            )}
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onComplete}
            disabled={!finishedOnce}
          >
            Start 10 Handwriting Attempts →
          </button>
        </div>
      )}
    </div>
  );
}
