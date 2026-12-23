import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Undo2, CheckCircle2, RotateCcw, PenTool, Volume2 } from 'lucide-react';
import kanjiStrokesData from '../../data/kanjiStrokes.json';
import KanjiStrokePlayer from './KanjiStrokePlayer';
import AnimeSensei from './AnimeSensei';

const GRID_LOGICAL = 218; // 2x KanjiVG 109 coordinate space for crisp mask scoring

function getAttemptGuideConfig(attemptNumber) {
  // Progressive fading across 10 required attempts:
  if (attemptNumber <= 3) {
    return { mode: 'trace', label: 'Guided Tracing (1–3)', guideOpacity: 0.32, showNumbers: true };
  }
  if (attemptNumber <= 6) {
    return { mode: 'light_trace', label: 'Light Tracing (4–6)', guideOpacity: 0.16, showNumbers: false };
  }
  if (attemptNumber <= 8) {
    return { mode: 'hint', label: 'Minimal Hint (7–8)', guideOpacity: 0.08, showNumbers: false };
  }
  return { mode: 'freehand', label: 'Freehand Writing (9–10+)', guideOpacity: 0, showNumbers: false };
}

/**
 * Evaluate user's drawn canvas strokes against real KanjiVG SVG vector paths.
 * Uses offscreen mask canvases (coverage + precision + non-empty check).
 */
function scoreDrawingAgainstKanjiVG(userStrokes, officialPaths) {
  if (!Array.isArray(userStrokes) || userStrokes.length === 0) {
    return { inkPixels: 0, score: 0, passed: false, reason: 'Please draw the kanji on the grid first.' };
  }

  // Render official mask (thick tolerance band)
  const targetCanvas = document.createElement('canvas');
  targetCanvas.width = GRID_LOGICAL;
  targetCanvas.height = GRID_LOGICAL;
  const tCtx = targetCanvas.getContext('2d');
  tCtx.scale(2, 2);
  tCtx.lineCap = 'round';
  tCtx.lineJoin = 'round';
  tCtx.strokeStyle = '#000';
  tCtx.lineWidth = 13.5;

  for (const d of officialPaths) {
    try {
      const p2d = new Path2D(d);
      tCtx.stroke(p2d);
    } catch {
      // ignore invalid path segment
    }
  }

  // Render user drawing normalized to GRID_LOGICAL
  const userCanvas = document.createElement('canvas');
  userCanvas.width = GRID_LOGICAL;
  userCanvas.height = GRID_LOGICAL;
  const uCtx = userCanvas.getContext('2d');
  uCtx.lineCap = 'round';
  uCtx.lineJoin = 'round';
  uCtx.strokeStyle = '#000';
  uCtx.lineWidth = 14;

  let pointCount = 0;
  for (const stroke of userStrokes) {
    if (!stroke || stroke.length < 1) continue;
    uCtx.beginPath();
    uCtx.moveTo(stroke[0].x * GRID_LOGICAL, stroke[0].y * GRID_LOGICAL);
    pointCount++;
    if (stroke.length === 1) {
      uCtx.lineTo(stroke[0].x * GRID_LOGICAL + 0.5, stroke[0].y * GRID_LOGICAL + 0.5);
    } else {
      for (let i = 1; i < stroke.length; i++) {
        uCtx.lineTo(stroke[i].x * GRID_LOGICAL, stroke[i].y * GRID_LOGICAL);
        pointCount++;
      }
    }
    uCtx.stroke();
  }

  const tData = tCtx.getImageData(0, 0, GRID_LOGICAL, GRID_LOGICAL).data;
  const uData = uCtx.getImageData(0, 0, GRID_LOGICAL, GRID_LOGICAL).data;

  let targetPixels = 0;
  let userPixels = 0;
  let overlapPixels = 0;

  for (let i = 3; i < tData.length; i += 4) {
    const tOn = tData[i] > 60;
    const uOn = uData[i] > 60;
    if (tOn) targetPixels++;
    if (uOn) userPixels++;
    if (tOn && uOn) overlapPixels++;
  }

  // Block tiny dots / accidental taps / empty canvas
  if (userPixels < 140 || pointCount < 4) {
    return {
      inkPixels: userPixels,
      score: 0,
      passed: false,
      reason: 'Too little ink drawn — please write the full kanji carefully.',
    };
  }

  const coverage = targetPixels > 0 ? overlapPixels / targetPixels : 0; // how much of kanji was covered
  const precision = userPixels > 0 ? overlapPixels / userPixels : 0; // how much of ink stayed on target

  const expectedCount = officialPaths.length;
  const strokeRatio = expectedCount > 0 ? userStrokes.length / expectedCount : 1;
  const strokePenalty =
    strokeRatio < 0.45 ? 0.6 : strokeRatio > 1.9 ? 0.72 : 1;

  const rawScore = (coverage * 0.56 + precision * 0.44) * 100 * strokePenalty;
  // Slightly generous scaling so neat finger drawing on phones feels rewarding
  const score = Math.min(100, Math.round(rawScore * 1.18));
  const passed = score >= 45 && coverage >= 0.3;

  let reason = '';
  if (passed && score >= 78) {
    reason = 'Beautiful shape and proportions! Keep going!';
  } else if (passed) {
    reason = 'Good attempt! Try following the stroke order even more smoothly next time.';
  } else if (coverage < 0.3) {
    reason = 'Some strokes are missing or in a different spot. Check the stroke-order replay below and try again!';
  } else if (precision < 0.35) {
    reason = 'A lot of ink went outside the kanji shape. Watch the stroke guide and keep strokes centered inside the grid.';
  } else {
    reason = 'Almost there! Review the animated stroke order and trace once more.';
  }

  return {
    inkPixels: userPixels,
    coverage: Number((coverage * 100).toFixed(1)),
    precision: Number((precision * 100).toFixed(1)),
    score,
    passed,
    reason,
  };
}

/**
 * Phase 3: Interactive Android-friendly Handwriting Canvas
 * Requires 10 REAL non-empty attempts moving from guided tracing → freehand.
 */
export default function KanjiHandwritingCanvas({
  kanji,
  attemptsDone = 0,
  attemptHistory = [],
  onSubmitAttempt,
  onContinueToReadings,
  freehandOnly = false,
  revisionMode = false,
  voice = null,
}) {
  const strokeEntry = kanjiStrokesData[kanji?.character];
  const officialPaths = strokeEntry?.strokes || [];
  const numbers = strokeEntry?.numbers || [];

  const cleanKun = (kanji?.kunYomi || []).map((r) => r.replace(/\./g, '')).filter(Boolean);
  const mainReading = cleanKun[0] || kanji?.vocab?.[0]?.reading || (kanji?.onYomi || [])[0] || '';
  const readingNote = kanji?.kunUsageNote || kanji?.onUsageNote || `In everyday Japanese, read ${kanji?.character} as ${mainReading}.`;

  const canvasRef = useRef(null);
  const strokesRef = useRef([]); // array of strokes, each stroke is [{x,y}] normalized 0..1
  const drawingRef = useRef(false);

  const [hasInk, setHasInk] = useState(false);
  const [strokeCount, setStrokeCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [showReplay, setShowReplay] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const nextAttemptNumber = attemptsDone + 1;
  const guideConfig = freehandOnly
    ? { mode: 'freehand', label: 'Freehand Memory Test', guideOpacity: 0, showNumbers: false }
    : getAttemptGuideConfig(Math.min(nextAttemptNumber, 10));

  const redrawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#382a2f';
    ctx.lineWidth = Math.max(8, w * 0.036);

    for (const stroke of strokesRef.current) {
      if (!stroke || stroke.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0].x * w, stroke[0].y * h);
      if (stroke.length === 1) {
        ctx.lineTo(stroke[0].x * w + 0.5, stroke[0].y * h + 0.5);
      } else {
        for (let i = 1; i < stroke.length; i++) {
          ctx.lineTo(stroke[i].x * w, stroke[i].y * h);
        }
      }
      ctx.stroke();
    }
  };

  // Setup crisp HiDPI canvas sizing
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 320;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    redrawCanvas();
  }, [kanji?.character]);

  // Clear board when switching kanji
  useEffect(() => {
    strokesRef.current = [];
    setHasInk(false);
    setStrokeCount(0);
    setFeedback(null);
    setShowReplay(false);
    setErrorMsg('');
    redrawCanvas();
  }, [kanji?.character]);

  const getNormPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    if (submitting) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawingRef.current = true;
    setErrorMsg('');
    const pt = getNormPoint(e);
    strokesRef.current = [...strokesRef.current, [pt]];
    setStrokeCount(strokesRef.current.length);
    setHasInk(true);
    redrawCanvas();
  };

  const handlePointerMove = (e) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const pt = getNormPoint(e);
    const current = strokesRef.current[strokesRef.current.length - 1];
    if (current) {
      current.push(pt);
      redrawCanvas();
    }
  };

  const handlePointerUp = (e) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    drawingRef.current = false;
  };

  const handleClear = () => {
    strokesRef.current = [];
    setHasInk(false);
    setStrokeCount(0);
    setErrorMsg('');
    redrawCanvas();
  };

  const handleUndo = () => {
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    setHasInk(strokesRef.current.length > 0);
    redrawCanvas();
  };

  const handleCheck = async () => {
    setErrorMsg('');
    if (!hasInk || strokesRef.current.length === 0) {
      setErrorMsg('Please draw the kanji inside the grid before submitting — empty attempts are not counted.');
      return;
    }

    const result = scoreDrawingAgainstKanjiVG(strokesRef.current, officialPaths);
    if (result.inkPixels < 140) {
      setErrorMsg(result.reason);
      return;
    }

    setSubmitting(true);
    try {
      if (onSubmitAttempt) {
        await onSubmitAttempt({
          userStrokeCount: strokesRef.current.length,
          inkPixels: result.inkPixels,
          score: result.score,
          passed: result.passed,
          mode: guideConfig.mode,
        });
      }
      setFeedback(result);
      setShowReplay(!result.passed);

      // Interactive anime reaction + automatic dual-language speech after EVERY attempt!
      const attemptLabel = Math.min(attemptsDone + 1, 10);
      if (voice?.speakSequence) {
        const praise = result.passed
          ? attemptLabel >= 10
            ? `Amazing! You finished all 10 writing attempts for ${kanji.meaning}! Let's learn its readings now!`
            : `Great work! Attempt ${attemptLabel} done! You just practiced ${kanji.meaning}!`
          : `Good try on attempt ${attemptLabel}! Don't worry, let's check the stroke order and try once more!`;
        voice.speakSequence([
          { lang: 'en', text: praise },
          ...(mainReading ? [{ lang: 'ja', text: mainReading }] : []),
          { lang: 'en', text: `Meaning: ${kanji.meaning}.` },
        ]);
      }

      // Clear canvas automatically after attempt so next attempt starts fresh
      strokesRef.current = [];
      setHasInk(false);
      setStrokeCount(0);
      redrawCanvas();
    } catch (err) {
      setErrorMsg(err.message || 'Could not save handwriting attempt.');
    } finally {
      setSubmitting(false);
    }
  };

  const unlocked = attemptsDone >= 10;

  const senseiMood = feedback
    ? feedback.passed
      ? unlocked && !revisionMode
        ? 'celebrating'
        : 'thumbsup'
      : 'sad'
    : 'welcome';

  const senseiMessage = feedback
    ? feedback.passed
      ? unlocked && !revisionMode
        ? `Yatta! You completed all 10 attempts for ${kanji.character}! Ready for Furigana & Readings! 🎉`
        : `Great work! You just practised ${kanji.character}!`
      : `Almost there! Don't give up — watch the stroke order and try once more! 💗`
    : revisionMode
    ? `Try writing "${kanji.meaning}" from memory on the grid!`
    : `Let's write ${kanji.character} together! Attempt ${Math.min(nextAttemptNumber, 10)} of 10 (${guideConfig.label}).`;

  const senseiSub = feedback
    ? `Reading: ${mainReading || '—'} · Meaning: ${kanji.meaning}. ${readingNote}`
    : `After every attempt, I will check your strokes and say the reading aloud!`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Active Anime Study Companion */}
      <AnimeSensei
        mood={senseiMood}
        message={senseiMessage}
        subText={senseiSub}
        jpBadge={mainReading ? `${kanji.character} · ${mainReading}` : kanji.character}
        isSpeaking={Boolean(voice?.isSpeaking)}
        muted={Boolean(voice?.muted)}
        onToggleMute={voice?.toggleMute}
        rate={voice?.rate || 0.9}
        onChangeRate={voice?.setRate}
        onReplay={() =>
          voice?.speakSequence([
            { lang: 'ja', text: mainReading || kanji.character },
            { lang: 'en', text: `Meaning: ${kanji.meaning}. ${readingNote}` },
          ], { force: true })
        }
        showControls={Boolean(voice)}
        showConfetti={Boolean(feedback?.passed && unlocked && !revisionMode)}
        compact={revisionMode}
      />

      <div className="hw-layout">
        {/* Left: Interactive Square Handwriting Grid */}
        <div className="hw-canvas-wrap">
          <div className={`hw-mode-banner ${guideConfig.mode === 'freehand' ? 'freehand' : ''}`}>
            {revisionMode
              ? 'Freehand Revision Practice'
              : `Attempt ${Math.min(nextAttemptNumber, 10)} / 10 · ${guideConfig.label}`}
          </div>

          <div className="jp-grid-frame canvas-box">
            {/* Guide SVG layer underneath the drawing canvas */}
            <svg
              viewBox="0 0 109 109"
              width="100%"
              height="100%"
              style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
              aria-hidden="true"
            >
              <g stroke="#e6cbd2" strokeWidth="0.7" strokeDasharray="3 3">
                <line x1="54.5" y1="0" x2="54.5" y2="109" />
                <line x1="0" y1="54.5" x2="109" y2="54.5" />
                <line x1="0" y1="0" x2="109" y2="109" opacity="0.45" />
                <line x1="109" y1="0" x2="0" y2="109" opacity="0.45" />
              </g>
              {guideConfig.guideOpacity > 0 &&
                officialPaths.map((d, idx) => (
                  <path
                    key={idx}
                    d={d}
                    fill="none"
                    stroke="#bc6277"
                    strokeOpacity={guideConfig.guideOpacity}
                    strokeWidth="4.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              {guideConfig.showNumbers &&
                numbers.map((n) => (
                  <text
                    key={n.n}
                    x={n.x}
                    y={n.y}
                    fontSize="6.6"
                    fill="#bc6277"
                    opacity="0.65"
                    fontWeight="700"
                  >
                    {n.n}
                  </text>
                ))}
            </svg>

            {/* Finger / mouse drawing canvas */}
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={handlePointerUp}
              aria-label={`Handwriting practice canvas for ${kanji.character}`}
            />
          </div>

          <div style={{ fontSize: '0.8rem', color: 'var(--ink-500)', textAlign: 'center' }}>
            <PenTool size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            Draw with your finger or mouse · Strokes drawn: <strong>{strokeCount}</strong> / {officialPaths.length}
          </div>

          <div className="stroke-controls">
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleUndo} disabled={!hasInk || submitting}>
              <Undo2 size={15} /> Undo
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleClear} disabled={!hasInk || submitting}>
              <Eraser size={15} /> Clear
            </button>
            <button type="button" className="btn btn-primary" onClick={handleCheck} disabled={submitting}>
              <CheckCircle2 size={16} />
              {submitting ? 'Checking...' : revisionMode ? 'Check Writing' : `Submit Attempt ${nextAttemptNumber}`}
            </button>
          </div>

          {errorMsg && (
            <div className="hw-feedback-box retry" style={{ width: '100%' }}>
              {errorMsg}
            </div>
          )}
        </div>

        {/* Right: 10-Attempt Progress Tracker & Feedback */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {!revisionMode && (
            <div className="kanji-stage-box" style={{ background: 'var(--cream-bg)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong style={{ fontSize: '0.94rem' }}>10 Required Attempts</strong>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: unlocked ? 'var(--matcha-ink)' : 'var(--rose-600)' }}>
                  {attemptsDone} / 10 done
                </span>
              </div>
              <div className="kanji-progress-bar" style={{ marginBottom: 12 }}>
                <div
                  className={`kanji-progress-fill ${unlocked ? 'matcha' : ''}`}
                  style={{ width: `${Math.min(100, (attemptsDone / 10) * 100)}%` }}
                />
              </div>
              <div className="hw-attempt-grid">
                {Array.from({ length: 10 }).map((_, i) => {
                  const rec = attemptHistory[i];
                  const num = i + 1;
                  const cls = rec ? (rec.passed ? 'pass' : 'retry') : num === nextAttemptNumber ? 'current' : '';
                  return (
                    <div key={num} className={`hw-attempt-cell ${cls}`}>
                      <div>#{num}</div>
                      <div style={{ fontSize: '0.68rem', fontWeight: 600 }}>
                        {rec ? `${rec.score}%` : num <= 3 ? 'Trace' : num <= 6 ? 'Light' : num <= 8 ? 'Hint' : 'Free'}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-500)', marginTop: 10, lineHeight: 1.45 }}>
                Attempts 1–3 show a clear guide. Attempts 4–6 fade lighter. Attempts 7–8 show minimal hints. Attempts 9–10 are <strong>freehand</strong>!
              </div>
            </div>
          )}

          {feedback && (
            <div className={`hw-feedback-box ${feedback.passed ? 'pass' : 'retry'}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <strong style={{ fontSize: '0.96rem' }}>
                  {feedback.passed ? `Great work! Shape match: ${feedback.score}%` : `Let's refine it! Shape match: ${feedback.score}%`}
                </strong>
                {voice?.speakJa && mainReading && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => voice.speakJa(mainReading, voice.rate)}
                  >
                    <Volume2 size={14} /> Hear {mainReading}
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: '0.88rem', marginBottom: 6 }}>
                <span><strong>Kanji:</strong> <span lang="ja">{kanji.character}</span></span>
                <span><strong>Reading:</strong> <span lang="ja">{mainReading || '—'}</span></span>
                <span><strong>Meaning:</strong> {kanji.meaning}</span>
              </div>
              <div style={{ fontSize: '0.84rem', marginBottom: 4 }}>{readingNote}</div>
              <div style={{ fontSize: '0.82rem', opacity: 0.9 }}>{feedback.reason}</div>
              {!feedback.passed && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ marginTop: 10 }}
                  onClick={() => setShowReplay((v) => !v)}
                >
                  <RotateCcw size={14} /> {showReplay ? 'Hide stroke order' : 'Show stroke order again'}
                </button>
              )}
            </div>
          )}

          {!feedback && (
            <div style={{ background: 'var(--sakura-50)', border: '1px solid var(--sakura-200)', borderRadius: 'var(--radius-lg)', padding: 14, fontSize: '0.85rem', color: 'var(--ink-700)', lineHeight: 1.5 }}>
              <strong>Tip:</strong> Start each stroke smoothly from the correct spot. If you make a mistake, we will replay the official stroke order right here so you can improve on your next try.
            </div>
          )}

          {!revisionMode && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => setShowReplay((v) => !v)}
            >
              <RotateCcw size={14} /> {showReplay ? 'Hide Stroke-Order Hint' : 'Replay Stroke Order'}
            </button>
          )}
        </div>
      </div>

      {/* Inline Stroke-Order Replay when mistakes happen (or requested) */}
      {showReplay && (
        <div style={{ borderTop: '1px dashed var(--border-strong)', paddingTop: 16 }}>
          <KanjiStrokePlayer kanji={kanji} compact autoPlay />
        </div>
      )}

      {/* Phase 4 unlock footer */}
      {!revisionMode && onContinueToReadings && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.86rem', fontWeight: 600, color: unlocked ? 'var(--matcha-ink)' : 'var(--ink-500)' }}>
            {unlocked
              ? 'All 10 handwriting attempts complete! Furigana & Readings unlocked.'
              : `Complete ${10 - attemptsDone} more real drawing attempt${10 - attemptsDone === 1 ? '' : 's'} to unlock Furigana & Readings.`}
          </div>
          <button type="button" className="btn btn-primary" disabled={!unlocked} onClick={onContinueToReadings}>
            Continue to Furigana & Readings →
          </button>
        </div>
      )}
    </div>
  );
}
