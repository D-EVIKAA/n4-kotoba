import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { api } from '../services/api';

function KanjiItemCard({ item }) {
  const p = item.progress || {};
  const strokeDone = Boolean(p.strokeOrderWatched);
  const hwDone = (p.handwritingAttempts || 0) >= 10;
  const readDone = Boolean(p.readingsLearned);
  const quizDone = Boolean(p.quizCompleted);

  const badgeLabel =
    p.status === 'mastered'
      ? 'Mastered'
      : p.status === 'weak'
      ? 'Revise'
      : p.status === 'in_progress'
      ? `HW ${p.handwritingAttempts || 0}/10`
      : 'New';

  return (
    <Link to={`/kanji/study/${item._id}`} className="kanji-item-card">
      <div className="kanji-item-top">
        <div className="kanji-item-glyph" lang="ja">
          {item.character}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
            <div className="kanji-item-meaning">{item.meaning}</div>
            <span className={`k-badge ${p.status || 'not_started'}`}>{badgeLabel}</span>
          </div>
          <div className="kanji-item-sub">
            {item.strokeCount} strokes · Day {item.day}
          </div>
        </div>
      </div>

      {/* 4 phase progress dots */}
      <div className="kanji-step-dots" title="Stroke → Handwriting (10×) → Readings → 5 Questions">
        <div className={`kanji-step-dot ${strokeDone ? 'done' : 'active'}`} />
        <div className={`kanji-step-dot ${hwDone ? 'done' : strokeDone ? 'active' : ''}`} />
        <div className={`kanji-step-dot ${readDone ? 'done' : hwDone ? 'active' : ''}`} />
        <div className={`kanji-step-dot ${quizDone ? 'done' : readDone ? 'active' : ''}`} />
      </div>
      <div style={{ fontSize: '0.72rem', color: 'var(--ink-500)', display: 'flex', justifyContent: 'space-between' }}>
        <span>Stroke</span>
        <span>HW {Math.min(10, p.handwritingAttempts || 0)}/10</span>
        <span>Read</span>
        <span>Quiz</span>
      </div>
    </Link>
  );
}

export default function KanjiLesson({ mode = 'lesson' }) {
  const params = useParams();
  const num = Number(mode === 'day' ? params.day : params.lessonNumber);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const req = mode === 'day' ? api.getKanjiDayDetail(num) : api.getKanjiLessonDetail(num);
    req
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load kanji group.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, num]);

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-500)' }}>Loading kanji group...</div>;
  }

  if (error || !data) {
    return (
      <div className="kanji-page">
        <Link to="/kanji" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}>
          <ArrowLeft size={15} /> Back to Kanji Studio
        </Link>
        <div className="hw-feedback-box retry">{error || 'Not found.'}</div>
      </div>
    );
  }

  return (
    <div className="kanji-page">
      <div className="kanji-study-topbar">
        <Link to="/kanji" className="btn btn-secondary btn-sm">
          <ArrowLeft size={15} /> Back to Kanji Studio
        </Link>
        <div style={{ display: 'flex', gap: 8 }}>
          {mode === 'lesson' && data.prevLesson && (
            <Link to={`/kanji/lesson/${data.prevLesson}`} className="btn btn-secondary btn-sm">
              <ArrowLeft size={14} /> Lesson {data.prevLesson}
            </Link>
          )}
          {mode === 'lesson' && data.nextLesson && (
            <Link to={`/kanji/lesson/${data.nextLesson}`} className="btn btn-secondary btn-sm">
              Lesson {data.nextLesson} <ArrowRight size={14} />
            </Link>
          )}
          {mode === 'day' && data.prevDay && (
            <Link to={`/kanji/day/${data.prevDay}`} className="btn btn-secondary btn-sm">
              <ArrowLeft size={14} /> Day {data.prevDay}
            </Link>
          )}
          {mode === 'day' && data.nextDay && (
            <Link to={`/kanji/day/${data.nextDay}`} className="btn btn-secondary btn-sm">
              Day {data.nextDay} <ArrowRight size={14} />
            </Link>
          )}
        </div>
      </div>

      {/* Header */}
      <section className="kanji-hero">
        <div>
          <span className="kanji-hero-badge">
            {mode === 'day' ? `30-Day Schedule · Day ${data.day}` : `Lesson ${data.lesson} of 20`}
          </span>
          <h1>
            {mode === 'day' ? (
              `Day ${data.day} Kanji Group`
            ) : (
              <>
                {data.lessonTitleEn}{' '}
                <span lang="ja" style={{ color: 'var(--rose-500)', fontFamily: 'var(--font-jp)' }}>
                  {data.lessonTitleJa}
                </span>
              </>
            )}
          </h1>
          <p>
            Progress: <strong>{data.stats.completed} / {data.stats.total}</strong> kanji completed ({data.stats.percent}%).
            Tap any kanji to begin its guided sequence with Hana-sensei!
          </p>
        </div>
        {mode === 'day' && (
          <Link to={`/kanji/group-test/${data.day}`} className="btn btn-primary">
            Take Cumulative Group {data.day} Test →
          </Link>
        )}
      </section>

      {mode === 'lesson' ? (
        <>
          <section className="kanji-group-section">
            <div className="kanji-group-header">
              <h2>{data.partA.label}</h2>
              <span className="k-badge in_progress">
                {data.partA.stats.completed} / {data.partA.stats.total} done
              </span>
            </div>
            <div className="kanji-item-list">
              {data.partA.items.map((item) => (
                <KanjiItemCard key={item._id} item={item} />
              ))}
            </div>
          </section>

          <section className="kanji-group-section">
            <div className="kanji-group-header">
              <h2>{data.partB.label}</h2>
              <span className="k-badge in_progress">
                {data.partB.stats.completed} / {data.partB.stats.total} done
              </span>
            </div>
            <div className="kanji-item-list">
              {data.partB.items.map((item) => (
                <KanjiItemCard key={item._id} item={item} />
              ))}
            </div>
          </section>
        </>
      ) : (
        <section className="kanji-group-section">
          <div className="kanji-group-header">
            <h2>Today’s {data.items.length} Kanji</h2>
            <span className="k-badge in_progress">
              {data.stats.completed} / {data.stats.total} done
            </span>
          </div>
          <div className="kanji-item-list">
            {data.items.map((item) => (
              <KanjiItemCard key={item._id} item={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
